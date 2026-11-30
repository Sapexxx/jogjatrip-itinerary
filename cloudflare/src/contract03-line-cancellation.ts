import type {D1Binding,ProviderKind} from './types.ts';
import type {CancelResponse,HoldSnapshot,PaymentReceipt} from './interop.ts';
import {InteropError,createInteropClient} from './interop.ts';
import {createInteropJournal,checkoutLineRef,JournalError} from './interop-journal.ts';
import {operationKey} from './contract03-checkout.ts';
import {approvedGross} from './contract03-selection.ts';
import {verifiedRefundAmount} from './contract03-cancel-proof.ts';
import type {CancelEvidence} from './contract03-cancel-proof.ts';
import {createSimulatedPaymentAdapter} from './payment-adapter.ts';
type Client=Pick<ReturnType<typeof createInteropClient>,'capabilities'|'cancel'|'getHold'>;
type Row={item_index:number;cancel_key:string;evidence_json:string;state:'PENDING'|'VERIFIED'|'DONE'|'REJECTED';response_json:string|null;refund_amount:number|null};
export type LineCancellation={index:number;state:Row['state'];refundAmount:number|null;paymentState?:CancelResponse['paymentState']};
const assert=(x:unknown,code:string)=>{if(!x)throw new JournalError(code,409)};
const publicRow=(r:Row):LineCancellation=>({index:r.item_index,state:r.state,refundAmount:r.state==='DONE'?r.refund_amount:null,...(r.state==='DONE'&&r.response_json?{paymentState:JSON.parse(r.response_json).paymentState}:{})});
export async function readLineCancellations(db:D1Binding,id:string,count:number){
 const rows:LineCancellation[]=[];
 for(let i=0;i<count;i++){const r=await db.prepare('SELECT * FROM jt_line_cancellations WHERE order_id=? AND item_index=?').bind(id,i).first<Row>();if(r)rows.push(publicRow(r))}
 return rows;
}
export function createLineCancellation(db:D1Binding,clients:Partial<Record<ProviderKind,Client>>,authorize:(id:string,index:number)=>boolean|Promise<boolean>,now=Date.now,auditEnabled=false){
 const journal=createInteropJournal(db);
 const read=(id:string,index:number)=>db.prepare('SELECT * FROM jt_line_cancellations WHERE order_id=? AND item_index=?').bind(id,index).first<Row>();
 const at=()=>new Date(now()).toISOString();
 return Object.freeze({
  async cancel(id:string,token:string,index:number){
   if(!Number.isInteger(index)||index<0||index>8||await authorize(id,index)!==true)throw new JournalError('CANCEL_NOT_AUTHORIZED',403);
   const view=await journal.readJournal(id,token),c=view.checkout,o=c.offers[index];
   assert(c.intent.contractVersion==='0.3.0'&&c.intent.paymentMode==='simulated'&&o,'CANCEL_SCOPE_INVALID');
   assert(!view.operations.some(x=>x.state==='UNKNOWN'||x.state==='IN_FLIGHT'),'UNRESOLVED_CHECKOUT');
   const confirmation=view.operations.find(x=>x.itemIndex===index&&x.operation==='CONFIRM'&&x.state==='SUCCEEDED');
   const r=confirmation?.result;
   assert(confirmation?.holdId&&r&&'payment' in r&&r.payment?.reference==='PAY-'+c.externalRef&&r.paymentState==='paid','PAID_CONFIRM_REQUIRED');
   const payment=await db.prepare('SELECT amount,state FROM jt_simulated_payments WHERE order_id=?').bind(id).first<{amount:number;state:string}>();
   const gross=approvedGross(view);
   assert(Number.isSafeInteger(gross)&&payment?.state==='paid'&&payment.amount===gross,'LEDGER_NOT_VERIFIED');
   const evidence:CancelEvidence={holdId:confirmation!.holdId!,offerId:o.offerId,externalRef:checkoutLineRef(c,index),totalPrice:o.totalPrice,currency:'IDR',payment:(r as {payment:PaymentReceipt}).payment};
   const client=clients[o.provider];if(!client)throw new JournalError('PROVIDER_NOT_CONFIGURED',503);
   const key=operationKey(c.externalRef,index,'CANCEL');
   let row=await read(id,index);
   if(row?.state==='DONE'||row?.state==='REJECTED')return publicRow(row);
   let created=false;
   if(!row){
    const cap=await client.capabilities();if(cap.cancelSupported===false)throw new JournalError('CANCEL_UNSUPPORTED',409);assert(cap.cancelSupported===true&&cap.paymentSupported===true&&cap.paymentMode==='simulated'&&cap.durableStorage===true,'CANCEL_CAPABILITY_NOT_READY');
    const prior=await client.getHold(evidence.holdId);
    assert(prior.holdId===evidence.holdId&&prior.offerId===evidence.offerId&&prior.externalRef===evidence.externalRef&&prior.currency==='IDR'&&prior.totalPrice===evidence.totalPrice&&prior.reservationState==='reserved'&&prior.paymentState==='paid'&&prior.payment?.reference===evidence.payment.reference&&prior.payment?.paidAt===evidence.payment.paidAt,'CANCEL_PRECONDITION_FAILED');
    const insert=await db.prepare("INSERT INTO jt_line_cancellations(order_id,item_index,cancel_key,evidence_json,state,updated_at) VALUES(?,?,?,?,'PENDING',?) ON CONFLICT(order_id,item_index) DO NOTHING").bind(id,index,key,JSON.stringify(evidence),at()).run();
    created=insert.meta?.changes===1;
    row=await read(id,index);
   }
   if(!row||row.cancel_key!==key||row.evidence_json!==JSON.stringify(evidence))throw new JournalError('CANCEL_JOURNAL_CONFLICT',409);
   if(row.state==='DONE'||row.state==='REJECTED')return publicRow(row);
   // Only the successful first insert can send CANCEL. Re-entry is GET-only.
   if(created){
    try{
     const response=await client.cancel(evidence.holdId,key,evidence.payment.reference);
     await db.prepare("UPDATE jt_line_cancellations SET response_json=?,updated_at=? WHERE order_id=? AND item_index=? AND state='PENDING' AND response_json IS NULL").bind(JSON.stringify(response),at(),id,index).run();
    }catch(e){
     if(e instanceof InteropError&&e.code==='CANCEL_NOT_ALLOWED'&&!e.outcomeUnknown)
      await db.prepare("UPDATE jt_line_cancellations SET state='REJECTED',updated_at=? WHERE order_id=? AND item_index=? AND state='PENDING' AND response_json IS NULL").bind(at(),id,index).run();
     return publicRow((await read(id,index))!);
    }
   }
   row=(await read(id,index))!;
   if(row.state==='PENDING'){
    try{
     const snapshot=await client.getHold(evidence.holdId);
     // A lost response can be reconciled by authoritative GET only. Never repeat POST.
     if(snapshot.reservationState!=='cancelled'||snapshot.refundAmount===undefined)return publicRow(row);
     const response:CancelResponse=row.response_json?JSON.parse(row.response_json):{reservationState:'cancelled',paymentState:snapshot.paymentState as CancelResponse['paymentState'],refundAmount:snapshot.refundAmount};
     const amount=verifiedRefundAmount(evidence,response,snapshot);
     await db.prepare("UPDATE jt_line_cancellations SET state='VERIFIED',response_json=?,refund_amount=?,updated_at=? WHERE order_id=? AND item_index=? AND state='PENDING' AND (response_json IS NULL OR response_json=?)").bind(JSON.stringify(response),amount,at(),id,index,JSON.stringify(response)).run();
    }catch{return publicRow((await read(id,index))!)}
   }
   row=(await read(id,index))!;
   if(row.state==='VERIFIED'){
    const amount=row.refund_amount!;
    if(amount>0){
     // Stable key + atomic balance guard in existing payment adapter. Safe after lost D1 acknowledgement.
     const ledger=createSimulatedPaymentAdapter(db,(owner,op)=>owner===id&&op==='refund',now,async(owner,requested,reason)=>owner===id&&requested===amount&&reason==='provider_cancel'?{refundKey:key}:null,auditEnabled);
     await ledger.refund('PAY-'+id,amount,'provider_cancel');
    }
    await db.prepare("UPDATE jt_line_cancellations SET state='DONE',updated_at=? WHERE order_id=? AND item_index=? AND state='VERIFIED'").bind(at(),id,index).run();
   }
   return publicRow((await read(id,index))!);
  }
 });
}
