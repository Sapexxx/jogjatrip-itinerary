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
type Operation='create'|'status'|'settle';
type Authorization=(orderId:string,operation:Operation)=>boolean|Promise<boolean>;
// Server-owned simulation ledger foundation. Never expose settle directly to a browser.
// Refunds require the separate Phase 4 partial-failure policy.
export function createSimulatedPaymentAdapter(db:D1Binding,authorize:Authorization,now=Date.now):PaymentAdapter&{settleVerifiedSimulation(paymentId:string):Promise<PaymentState>}{
 const idPattern=/^JT-[a-f0-9]{32}$/;
 const order=(paymentId:string)=>{const id=paymentId.startsWith('PAY-')?paymentId.slice(4):'';if(!idPattern.test(id))throw new JournalError('PAYMENT_NOT_FOUND',404);return id};
 async function permitted(id:string,op:Operation){if(!idPattern.test(id)||await authorize(id,op)!==true)throw new JournalError('PAYMENT_NOT_AUTHORIZED',403)}
 async function read(id:string){const row=await db.prepare('SELECT order_id,payment_id,amount,expires_ms,state FROM jt_simulated_payments WHERE payment_id=?').bind(id).first<Row>();if(!row)throw new JournalError('PAYMENT_NOT_FOUND',404);return row}
 const state=(row:Row):PaymentState=>row.state==='paid'?'paid':row.expires_ms<=now()?'expired':'unpaid';
 return Object.freeze({
  mode:'simulated' as const,
  async create(orderId,amount,expiresAt){await permitted(orderId,'create');const expires=Date.parse(expiresAt);if(!Number.isSafeInteger(amount)||amount<0||!Number.isFinite(expires)||expires<=now())throw new JournalError('INVALID_PAYMENT_INTENT',400);
   const paymentId='PAY-'+orderId;await db.prepare("INSERT INTO jt_simulated_payments(order_id,payment_id,amount,expires_ms,state) VALUES(?,?,?,?,'unpaid') ON CONFLICT(order_id) DO NOTHING").bind(orderId,paymentId,amount,expires).run();
   const row=await read(paymentId);if(row.amount!==amount||row.expires_ms!==expires)throw new JournalError('PAYMENT_INTENT_CONFLICT',409);
   return {paymentId,method:'QRIS_SIMULATED',instructions:{label:'Simulasi akademik; jangan transfer uang'},expiresAt:new Date(expires).toISOString()};
  },
  async status(paymentId){await permitted(order(paymentId),'status');return state(await read(paymentId))},
  async settleVerifiedSimulation(paymentId){await permitted(order(paymentId),'settle');const row=await read(paymentId);if(state(row)!=='unpaid')return state(row);await db.prepare("UPDATE jt_simulated_payments SET state='paid' WHERE payment_id=? AND state='unpaid' AND expires_ms>?").bind(paymentId,now()).run();return state(await read(paymentId))},
  async refund(_paymentId,_amount,_reason){throw new JournalError('REFUND_POLICY_NOT_IMPLEMENTED',409)}
 });
}
