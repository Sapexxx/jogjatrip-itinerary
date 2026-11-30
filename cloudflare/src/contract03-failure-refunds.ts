import type {D1Binding,ProviderKind} from './types.ts';
import type {createInteropClient} from './interop.ts';
import {createInteropJournal,checkoutLineRef,JournalError} from './interop-journal.ts';
import {createSimulatedPaymentAdapter} from './payment-adapter.ts';
import {terminalUnfulfilled} from './contract03-terminal-proof.ts';
import type {TerminalHoldEvidence} from './contract03-terminal-proof.ts';
import {activeIndexes,approvedGross} from './contract03-selection.ts';
type Client=Pick<ReturnType<typeof createInteropClient>,'getHold'>;
type Row={item_index:number;refund_key:string;evidence_json:string;refund_amount:number;state:'VERIFIED'|'DONE'};
export type FailureRefund={index:number;state:Row['state'];refundAmount:number|null;reservationState:'expired'|'cancelled';providerPaymentState:'unpaid'|'expired'|'not_applicable'};
const assert=(v:unknown,code:string)=>{if(!v)throw new JournalError(code,409)};
function project(r:Row):FailureRefund{
 const evidence:TerminalHoldEvidence=JSON.parse(r.evidence_json);
 return {index:r.item_index,state:r.state,refundAmount:r.state==='DONE'?r.refund_amount:null,reservationState:evidence.reservationState,providerPaymentState:evidence.paymentState};
}
export async function readFailureRefunds(db:D1Binding,id:string,count:number){
 const rows:FailureRefund[]=[];
 for(let i=0;i<count;i++){const r=await db.prepare('SELECT * FROM jt_line_failure_refunds WHERE order_id=? AND item_index=?').bind(id,i).first<Row>();if(r)rows.push(project(r))}
 return rows;
}
export function createFailureRefundService(db:D1Binding,clients:Partial<Record<ProviderKind,Client>>,authorize:(id:string,index:number)=>boolean|Promise<boolean>,now=Date.now,maintenance=false,auditEnabled=false){
 const journal=createInteropJournal(db,{now,authorizeMaintenance:maintenance?(id=>authorize(id,-1)):undefined});
 const read=(id:string,i:number)=>db.prepare('SELECT * FROM jt_line_failure_refunds WHERE order_id=? AND item_index=?').bind(id,i).first<Row>();
 return Object.freeze({
  async refund(id:string,token:string|null,index:number){
   if(!Number.isInteger(index)||index<0||index>8||await authorize(id,index)!==true)throw new JournalError('REFUND_NOT_AUTHORIZED',403);
   const proof=token===null&&maintenance?await journal.claimMaintenance(id):await journal.claimLock(id,token??'');
   try{
    const v=await journal.readLockedCheckout(proof),c=v.checkout,o=c.offers[index];
    assert(c.intent.contractVersion==='0.3.0'&&c.intent.paymentMode==='simulated'&&o&&activeIndexes(v).includes(index),'REFUND_SCOPE_INVALID');
    assert(v.operations.some(op=>op.operation==='CONFIRM')&&!v.operations.some(op=>op.state==='IN_FLIGHT'||op.state==='UNKNOWN'),'CONFIRM_RECONCILIATION_REQUIRED');
    assert(!v.operations.some(op=>op.itemIndex===index&&op.operation==='CONFIRM'&&op.state==='SUCCEEDED'),'CONFIRMED_LINE_REQUIRES_CANCEL');
    const hold=v.operations.find(op=>op.itemIndex===index&&op.operation==='HOLD'&&op.state==='SUCCEEDED');
    assert(hold?.holdId,'HOLD_PROOF_REQUIRED');
    const payment=await db.prepare('SELECT amount,state FROM jt_simulated_payments WHERE order_id=?').bind(id).first<{amount:number;state:string}>();
    const gross=approvedGross(v);assert(Number.isSafeInteger(gross)&&payment?.state==='paid'&&payment.amount===gross,'LEDGER_NOT_VERIFIED');
    const key=checkoutLineRef(c,index)+'-UNFULFILLED',expected={holdId:hold!.holdId!,offerId:o.offerId,externalRef:checkoutLineRef(c,index),totalPrice:o.totalPrice};
    let row=await read(id,index);
    if(row?.state==='DONE')return project(row);
    if(!row){
     const client=clients[o.provider];if(!client)throw new JournalError('PROVIDER_NOT_CONFIGURED',503);
     const evidence=terminalUnfulfilled(expected,await client.getHold(expected.holdId));
     assert(evidence,'TERMINAL_PROOF_REQUIRED');
     await journal.renewLock(proof);
     await db.prepare("INSERT INTO jt_line_failure_refunds(order_id,item_index,refund_key,evidence_json,refund_amount,state,updated_at) VALUES(?,?,?,?,?,'VERIFIED',?) ON CONFLICT(order_id,item_index) DO NOTHING").bind(id,index,key,JSON.stringify(evidence),o.totalPrice,new Date(now()).toISOString()).run();
     row=await read(id,index);
    }
    assert(row&&row.refund_key===key&&row.refund_amount===o.totalPrice,'REFUND_JOURNAL_CONFLICT');
    if(row!.state==='VERIFIED'){
     if(o.totalPrice>0){
      const ledger=createSimulatedPaymentAdapter(db,(owner,op)=>owner===id&&op==='refund',now,(owner,amount,reason)=>owner===id&&amount===o.totalPrice&&reason==='terminal_unfulfilled'?{refundKey:key}:null,auditEnabled);
      await ledger.refund('PAY-'+id,o.totalPrice,'terminal_unfulfilled');
     }
     await db.prepare("UPDATE jt_line_failure_refunds SET state='DONE',updated_at=? WHERE order_id=? AND item_index=? AND state='VERIFIED'").bind(new Date(now()).toISOString(),id,index).run();
    }
    return project((await read(id,index))!);
   }finally{await journal.releaseLock(proof)}
  }
 });
}
