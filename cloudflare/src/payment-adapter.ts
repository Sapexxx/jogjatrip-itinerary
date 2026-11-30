import type {D1Binding} from './types.ts';
import {JournalError} from './interop-journal.ts';
import {bestEffortLog,traceContext} from './interop-log.ts';
export type PaymentState='unpaid'|'paid'|'expired'|'refunded'|'partially_refunded';
export interface PaymentAdapter {
 mode:'simulated'|'gateway';
 create(orderId:string,amount:number,expiresAt:string):Promise<{paymentId:string;method:string;instructions:unknown;expiresAt:string}>;
 status(paymentId:string):Promise<PaymentState>;
 refund(paymentId:string,amount:number,reason:string):Promise<{state:'refunded'|'partially_refunded'}>;
}
type Row={order_id:string;payment_id:string;amount:number;expires_ms:number;state:'unpaid'|'paid'};
type Operation='create'|'status'|'settle'|'refund';
/** Explicit trusted server policy supplies a stable resolution key; never accept browser amounts. */
type RefundPolicy=(orderId:string,amount:number,reason:string)=>Promise<{refundKey:string}|null>|{refundKey:string}|null;
type Authorization=(orderId:string,operation:Operation)=>boolean|Promise<boolean>;
// Server-owned simulation ledger foundation. Never expose settle directly to a browser.
// Refunds are default-denied unless a trusted server resolution policy is injected.
// Provider recovery/financial policy remains disabled outside approved staging.
export function createSimulatedPaymentAdapter(db:D1Binding,authorize:Authorization,now=Date.now,refundPolicy?:RefundPolicy,auditEnabled=false):PaymentAdapter&{settleVerifiedSimulation(paymentId:string):Promise<PaymentState>}{
 const idPattern=/^JT-[a-f0-9]{32}$/;
 async function audit(id:string,operation:'PAYMENT'|'REFUND',before:unknown,after:unknown,requestId?:string){if(!auditEnabled)return;try{const v=await db.prepare("SELECT json_extract(intent_json,'$.contractVersion') AS version FROM jt_checkout_requests WHERE order_id=?").bind(id).first<{version:string}>();if(v?.version!=='0.3.0')return;const correlationId='TRP-'+id.slice(3);await bestEffortLog({DB:db,INTEROP_LOG_ENABLED:'true'},{correlation_id:correlationId,trace_id:traceContext(correlationId).traceId,source:'itinerary',target:'itinerary',direction:'inbound',operation,contract_version:'0.3.0',request_id:requestId,before_json:before,after_json:after,business_status:'SUCCEEDED'})}catch{}}
 const order=(paymentId:string)=>{const id=paymentId.startsWith('PAY-')?paymentId.slice(4):'';if(!idPattern.test(id))throw new JournalError('PAYMENT_NOT_FOUND',404);return id};
 async function permitted(id:string,op:Operation){if(!idPattern.test(id)||await authorize(id,op)!==true)throw new JournalError('PAYMENT_NOT_AUTHORIZED',403)}
 async function read(id:string){const row=await db.prepare('SELECT order_id,payment_id,amount,expires_ms,state FROM jt_simulated_payments WHERE payment_id=?').bind(id).first<Row>();if(!row)throw new JournalError('PAYMENT_NOT_FOUND',404);return row}
 const state=(row:Row):PaymentState=>row.state==='paid'?'paid':row.expires_ms<=now()?'expired':'unpaid';
 async function refundState(row:Row):Promise<PaymentState>{
  if(row.state!=='paid'||!refundPolicy)return state(row);
  const sum=await db.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM jt_simulated_refunds WHERE payment_id=?').bind(row.payment_id).first<{total:number}>();
  const total=sum?.total??0;if(!Number.isSafeInteger(total)||total<0||total>row.amount)throw new JournalError('INVALID_REFUND_LEDGER',409);
  return total===0?'paid':total===row.amount?'refunded':'partially_refunded';
 }
 return Object.freeze({
  mode:'simulated' as const,
  async create(orderId,amount,expiresAt){await permitted(orderId,'create');const expires=Date.parse(expiresAt);if(!Number.isSafeInteger(amount)||amount<0||!Number.isFinite(expires)||expires<=now())throw new JournalError('INVALID_PAYMENT_INTENT',400);
   const paymentId='PAY-'+orderId;const inserted=await db.prepare("INSERT INTO jt_simulated_payments(order_id,payment_id,amount,expires_ms,state) VALUES(?,?,?,?,'unpaid') ON CONFLICT(order_id) DO NOTHING").bind(orderId,paymentId,amount,expires).run();
   const row=await read(paymentId);if(row.amount!==amount||row.expires_ms!==expires)throw new JournalError('PAYMENT_INTENT_CONFLICT',409);
   if(inserted.meta?.changes===1)await audit(orderId,'PAYMENT',null,{paymentState:'unpaid',totalPrice:amount});
   return {paymentId,method:'QRIS_SIMULATED',instructions:{label:'Simulasi akademik; jangan transfer uang'},expiresAt:new Date(expires).toISOString()};
  },
  async status(paymentId){await permitted(order(paymentId),'status');return refundState(await read(paymentId))},
  async settleVerifiedSimulation(paymentId){await permitted(order(paymentId),'settle');const row=await read(paymentId);if(state(row)!=='unpaid')return refundState(row);const settled=await db.prepare("UPDATE jt_simulated_payments SET state='paid' WHERE payment_id=? AND state='unpaid' AND expires_ms>?").bind(paymentId,now()).run();const result=state(await read(paymentId));if(settled.meta?.changes===1&&result==='paid')await audit(order(paymentId),'PAYMENT',{paymentState:'unpaid'},{paymentState:'paid',totalPrice:row.amount});return result},
  async refund(paymentId,amount,reason){
   const id=order(paymentId);if(!refundPolicy)throw new JournalError('REFUND_POLICY_REQUIRED',409);
   await permitted(id,'refund');if(!Number.isSafeInteger(amount)||amount<=0||typeof reason!=='string'||!reason.trim()||reason.length>160)throw new JournalError('INVALID_REFUND',400);
   const approval=await refundPolicy(id,amount,reason);if(!approval||!(/^[A-Za-z0-9_-]{16,100}$/).test(approval.refundKey))throw new JournalError('REFUND_NOT_AUTHORIZED',403);
   const row=await read(paymentId);if(row.state!=='paid')throw new JournalError('REFUND_NOT_PAYABLE',409);
   // Single SQLite statement enforces remaining amount even for concurrent different keys.
   const before=await refundState(row);const posted=await db.prepare("INSERT INTO jt_simulated_refunds(payment_id,refund_key,amount,reason,created_at) SELECT payment_id,?,?,?,? FROM jt_simulated_payments WHERE payment_id=? AND state='paid' AND amount-COALESCE((SELECT SUM(amount) FROM jt_simulated_refunds WHERE payment_id=?),0)>=? ON CONFLICT(payment_id,refund_key) DO NOTHING").bind(approval.refundKey,amount,reason,new Date(now()).toISOString(),paymentId,paymentId,amount).run();
   const recorded=await db.prepare('SELECT amount,reason FROM jt_simulated_refunds WHERE payment_id=? AND refund_key=?').bind(paymentId,approval.refundKey).first<{amount:number;reason:string}>();
   if(!recorded||recorded.amount!==amount||recorded.reason!==reason)throw new JournalError('REFUND_CONFLICT_OR_EXCEEDS_BALANCE',409);
   const result=await refundState(row);if(result!=='refunded'&&result!=='partially_refunded')throw new JournalError('REFUND_NOT_VERIFIED',409);
   if(posted.meta?.changes===1)await audit(id,'REFUND',{paymentState:before},{paymentState:result,refundAmount:amount},approval.refundKey);
   return {state:result};
  }
 });
}
