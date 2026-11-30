import type {D1Binding} from './types.ts';
import {JournalError} from './interop-journal.ts';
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
export function createSimulatedPaymentAdapter(db:D1Binding,authorize:Authorization,now=Date.now,refundPolicy?:RefundPolicy):PaymentAdapter&{settleVerifiedSimulation(paymentId:string):Promise<PaymentState>}{
 const idPattern=/^JT-[a-f0-9]{32}$/;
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
   const paymentId='PAY-'+orderId;await db.prepare("INSERT INTO jt_simulated_payments(order_id,payment_id,amount,expires_ms,state) VALUES(?,?,?,?,'unpaid') ON CONFLICT(order_id) DO NOTHING").bind(orderId,paymentId,amount,expires).run();
   const row=await read(paymentId);if(row.amount!==amount||row.expires_ms!==expires)throw new JournalError('PAYMENT_INTENT_CONFLICT',409);
   return {paymentId,method:'QRIS_SIMULATED',instructions:{label:'Simulasi akademik; jangan transfer uang'},expiresAt:new Date(expires).toISOString()};
  },
  async status(paymentId){await permitted(order(paymentId),'status');return refundState(await read(paymentId))},
  async settleVerifiedSimulation(paymentId){await permitted(order(paymentId),'settle');const row=await read(paymentId);if(state(row)!=='unpaid')return refundState(row);await db.prepare("UPDATE jt_simulated_payments SET state='paid' WHERE payment_id=? AND state='unpaid' AND expires_ms>?").bind(paymentId,now()).run();return state(await read(paymentId))},
  async refund(paymentId,amount,reason){
   const id=order(paymentId);if(!refundPolicy)throw new JournalError('REFUND_POLICY_REQUIRED',409);
   await permitted(id,'refund');if(!Number.isSafeInteger(amount)||amount<=0||typeof reason!=='string'||!reason.trim()||reason.length>160)throw new JournalError('INVALID_REFUND',400);
   const approval=await refundPolicy(id,amount,reason);if(!approval||!(/^[A-Za-z0-9_-]{16,100}$/).test(approval.refundKey))throw new JournalError('REFUND_NOT_AUTHORIZED',403);
   const row=await read(paymentId);if(row.state!=='paid')throw new JournalError('REFUND_NOT_PAYABLE',409);
   // Single SQLite statement enforces remaining amount even for concurrent different keys.
   await db.prepare("INSERT INTO jt_simulated_refunds(payment_id,refund_key,amount,reason,created_at) SELECT payment_id,?,?,?,? FROM jt_simulated_payments WHERE payment_id=? AND state='paid' AND amount-COALESCE((SELECT SUM(amount) FROM jt_simulated_refunds WHERE payment_id=?),0)>=? ON CONFLICT(payment_id,refund_key) DO NOTHING").bind(approval.refundKey,amount,reason,new Date(now()).toISOString(),paymentId,paymentId,amount).run();
   const recorded=await db.prepare('SELECT amount,reason FROM jt_simulated_refunds WHERE payment_id=? AND refund_key=?').bind(paymentId,approval.refundKey).first<{amount:number;reason:string}>();
   if(!recorded||recorded.amount!==amount||recorded.reason!==reason)throw new JournalError('REFUND_CONFLICT_OR_EXCEEDS_BALANCE',409);
   const result=await refundState(row);if(result!=='refunded'&&result!=='partially_refunded')throw new JournalError('REFUND_NOT_VERIFIED',409);
   return {state:result};
  }
 });
}
