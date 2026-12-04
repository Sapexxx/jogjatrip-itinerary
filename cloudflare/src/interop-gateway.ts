/** I4/I5 trusted read model for Contract 0.2 checkout journals.
 * No provider calls, no PII disclosure, no reservation writes.
 * Never derive a confirmation from browser state or the existence of a HOLD.
 */
import {createInteropJournal,checkoutLineRef} from './interop-journal.ts';
import type {JournalRecord,CheckoutRecord} from './interop-journal.ts';
import {JournalError} from './interop-journal.ts';
import type {D1Binding} from './types.ts';
import {contractState} from './core.ts';
import {readLineCancellations} from './contract03-line-cancellation.ts';
import type {LineCancellation} from './contract03-line-cancellation.ts';
import {readFailureRefunds} from './contract03-failure-refunds.ts';
import type {FailureRefund} from './contract03-failure-refunds.ts';
import {activeIndexes,approvedGross} from './contract03-selection.ts';
import {refundPolicyNotice} from './contract03-refund-policy.ts';
import type {SelectionView,SelectionProposal} from './contract03-selection.ts';

export type ReadStatus='NOT_STARTED'|'IN_FLIGHT'|'UNKNOWN'|'AWAITING_CONFIRMATION'|'CONFIRMED'|'COMPENSATED'|'PARTIAL'|'BLOCKED';
export interface PublicItemStatus {
 index:number;provider:string;excludedFromPayment?:true;refundPolicy?:ReturnType<typeof refundPolicyNotice>;lineId?:string;cancellationState?:'none'|'requested'|'done'|'rejected';refundState?:'none'|'pending'|'done';refundAmount?:number;providerPaymentState?:'unpaid'|'expired'|'not_applicable';paymentVerified:boolean;voucher?:{code:string};reservationState:ReturnType<typeof contractState>['reservationState'];paymentState:ReturnType<typeof contractState>['paymentState'];state:'NOT_STARTED'|'IN_FLIGHT'|'UNKNOWN'|'HELD'|'CONFIRMED'|'RELEASED'|'REJECTED'|'CANCELLED';
}
export interface PublicCheckoutStatus {
 orderId:string;selection?:SelectionProposal&{accepted:boolean};correlationId?:string;orderStatus?:'draft'|'awaiting_payment'|'paid'|'partially_fulfilled'|'cancelled'|'pending_confirmation';status:ReadStatus;totalItems:number;items:PublicItemStatus[];
 paymentVerified:boolean;paymentMode:'simulated'|'reservation_only';bookingsAtomic:false;verifiedBy:'D1_JOURNAL';holdExpiresAt?:string;
}
type View=SelectionView;
export function projectCheckout(view:View,cancellations:LineCancellation[]=[],failures:FailureRefund[]=[]):PublicCheckoutStatus {
 const {checkout,operations}=view,items:PublicItemStatus[]=checkout.offers.map((offer,index)=>{
  const ops=operations.filter(o=>o.itemIndex===index);
  const current=(step:string)=>ops.find(o=>o.operation===step);
  const hold=current('HOLD'),confirm=current('CONFIRM'),release=current('RELEASE');
  let state:PublicItemStatus['state']='NOT_STARTED';
  if([hold,confirm,release].some(o=>o?.state==='UNKNOWN'))state='UNKNOWN';
  else if([hold,confirm,release].some(o=>o?.state==='IN_FLIGHT'))state='IN_FLIGHT';
  else if(confirm?.state==='SUCCEEDED')state='CONFIRMED';
  else if(release?.state==='SUCCEEDED')state='RELEASED';
  else if([hold,confirm,release].some(o=>o?.state==='REJECTED'))state='REJECTED';
  else if(hold?.state==='SUCCEEDED')state='HELD';
  // The public read model reports only recorded provider truth. A release
  // has no financial status in its response, and unresolved mutations invalidate it.
  const latest=state==='CONFIRMED'?confirm?.result:state==='HELD'?hold?.result:state==='RELEASED'?release?.result:undefined;
  const recorded=contractState(latest&&'reservationState' in latest?latest.reservationState:undefined,latest&&'paymentState' in latest?latest.paymentState:undefined);
  const receipt=latest&&'payment' in latest?latest.payment:undefined;
  const verified=checkout.intent.paymentMode==='simulated'&&state==='CONFIRMED'&&recorded.paymentState==='paid'&&receipt?.method==='simulated'&&receipt.reference==='PAY-'+checkout.externalRef&&typeof receipt.paidAt==='string'&&Number.isFinite(Date.parse(receipt.paidAt));
  const voucher=verified&&latest&&'voucher' in latest&&latest.voucher?.code?{code:latest.voucher.code}:undefined;
  const failure=failures.find(x=>x.index===index);
  if(checkout.intent.contractVersion==='0.3.0'&&failure){
   const done=failure.state==='DONE';
   return {index,provider:offer.provider,lineId:checkoutLineRef(checkout,index),state:done?'REJECTED':'UNKNOWN',...contractState(failure.reservationState,done&&failure.refundAmount!>0?'refunded':undefined),providerPaymentState:failure.providerPaymentState,paymentVerified:false,refundState:done?(failure.refundAmount!>0?'done':'none'):'pending',...(done?{refundAmount:failure.refundAmount!}:{})};
  }
  const cancellation=cancellations.find(x=>x.index===index);
  if(checkout.intent.contractVersion==='0.3.0'&&cancellation&&cancellation.state!=='REJECTED'){
   const done=cancellation.state==='DONE';
   return {index,provider:offer.provider,lineId:checkoutLineRef(checkout,index),state:done?'CANCELLED':'UNKNOWN',...contractState(done?'cancelled':undefined,done?cancellation.paymentState:undefined),paymentVerified:false,cancellationState:done?'done':'requested',refundState:done?(cancellation.refundAmount!>0?'done':'none'):'pending',...(done?{refundAmount:cancellation.refundAmount!}:{})};
  }
  return {index,provider:offer.provider,state,...(cancellation?.state==='REJECTED'?{cancellationState:'rejected' as const,refundState:'none' as const}:{}),...(checkout.intent.contractVersion==='0.3.0'?{lineId:checkoutLineRef(checkout,index)}:{}),...recorded,paymentVerified:verified,...(voucher?{voucher}:{})};
 });
 if(checkout.intent.contractVersion==='0.3.0')for(const item of items)item.refundPolicy=refundPolicyNotice(item.provider);
 const active=activeIndexes(view),effective=items.filter(i=>active.includes(i.index));
 if(checkout.intent.contractVersion==='0.3.0'&&view.selection?.accepted)for(const item of items)if(view.selection.excluded.includes(item.index))item.excludedFromPayment=true;
 const count=(s:PublicItemStatus['state'])=>effective.filter(i=>i.state===s).length;
 let status:ReadStatus='BLOCKED';
 if(count('UNKNOWN')>0)status='UNKNOWN';
 else if(count('IN_FLIGHT')>0)status='IN_FLIGHT';
 else if(count('CANCELLED')===effective.length||failures.length>0&&effective.every(i=>i.state==='CANCELLED'||i.state==='REJECTED'&&failures.some(f=>f.index===i.index&&f.state==='DONE')))status='COMPENSATED';
 else if(count('CANCELLED')>0)status='PARTIAL';
 else if(count('CONFIRMED')===effective.length)status='CONFIRMED';
 else if(checkout.intent.paymentMode==='simulated'&&operations.some(o=>o.operation==='CONFIRM'&&o.state==='REJECTED'))status='PARTIAL';
 else if(view.selection&&!view.selection.accepted&&!operations.some(o=>o.operation==='RELEASE'||o.operation==='CONFIRM'))status='BLOCKED';
 else if(checkout.intent.paymentMode==='simulated'&&!operations.some(o=>o.operation==='CONFIRM')&&operations.some(o=>o.operation==='HOLD'&&o.state==='REJECTED'||o.operation==='RELEASE'&&o.state==='SUCCEEDED')&&operations.filter(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED').every(h=>operations.some(r=>r.itemIndex===h.itemIndex&&r.operation==='RELEASE'&&r.state==='SUCCEEDED')))status='COMPENSATED';
 else if(count('RELEASED')>0&&count('RELEASED')+count('REJECTED')===effective.length)status='COMPENSATED';
 else if(count('CONFIRMED')>0)status='PARTIAL';
 else if(count('HELD')===effective.length)status='AWAITING_CONFIRMATION';
 else if(count('NOT_STARTED')===effective.length)status='NOT_STARTED';
 else if(count('HELD')>0&&count('REJECTED')===0&&count('RELEASED')===0)status='IN_FLIGHT';
 else if(count('RELEASED')>0)status='PARTIAL';
 const expiries=status==='AWAITING_CONFIRMATION'?operations.filter(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED').map(o=>o.result&&'expiresAt' in o.result?Date.parse(o.result.expiresAt):NaN):[];
 const holdExpiresAt=expiries.length===effective.length&&expiries.length>0&&expiries.every(Number.isFinite)?new Date(Math.min(...expiries)).toISOString():undefined;
 const canonical=checkout.intent.contractVersion==='0.3.0'?{correlationId:checkout.externalRef,orderStatus:((status==='CONFIRMED'&&effective.every(i=>i.paymentVerified))?'paid':status==='PARTIAL'?'partially_fulfilled':status==='UNKNOWN'||status==='IN_FLIGHT'?'pending_confirmation':status==='COMPENSATED'?'cancelled':status==='AWAITING_CONFIRMATION'?'awaiting_payment':'draft') as NonNullable<PublicCheckoutStatus['orderStatus']>}:{};
 return {orderId:checkout.orderId,...canonical,...(view.selection&&!operations.some(o=>o.operation==='RELEASE')?{selection:view.selection}:{}),status,totalItems:items.length,items,...(holdExpiresAt?{holdExpiresAt}:{}),paymentVerified:status==='CONFIRMED'&&effective.length>0&&effective.every(i=>i.paymentVerified),paymentMode:checkout.intent.paymentMode==='simulated'?'simulated':'reservation_only',bookingsAtomic:false,verifiedBy:'D1_JOURNAL'};
}
export async function projectStoredCheckout(db:D1Binding,view:SelectionView){
 const {checkout}=view;
 return projectCheckout(view,checkout.intent.contractVersion==='0.3.0'?await readLineCancellations(db,checkout.orderId,checkout.offers.length):[],checkout.intent.contractVersion==='0.3.0'?await readFailureRefunds(db,checkout.orderId,checkout.offers.length):[]);
}
/** Owner-authenticated read only. Never infer paid from a quote. */
export async function readFinancialSummary(db:D1Binding,orderId:string,payable:number,items:(PublicItemStatus&{amount:number})[]){
 const unverified={verified:false as const,state:'unverified' as const};
 let row:{amount:number;state:string;expires_ms:number;refunded:number}|null;
 try{
  row=await db.prepare("SELECT amount,state,expires_ms,COALESCE((SELECT SUM(r.amount) FROM jt_simulated_refunds r WHERE r.payment_id=p.payment_id),0) AS refunded FROM jt_simulated_payments p WHERE p.order_id=?").bind(orderId).first<{amount:number;state:string;expires_ms:number;refunded:number}>();
 }catch{return unverified} // Legacy fixtures/missing migration or storage failure: preserve order detail, never infer zero.
 const safe=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 const lineRefunds=items.filter(x=>!x.excludedFromPayment&&(x.cancellationState==='done'||x.refundState==='done'||x.refundAmount!==undefined));
 const paidEvidence=items.some(x=>!x.excludedFromPayment&&(x.paymentVerified===true||['paid','refunded','partially_refunded'].includes(x.paymentState)));
 if(!row)return lineRefunds.length||paidEvidence?unverified:{verified:true as const,state:'not_created',paid:0,refunded:0,netPaid:0};
 if(!safe(row.amount)||row.amount!==payable||!safe(row.refunded)||row.refunded>row.amount||!['unpaid','paid'].includes(row.state)||!safe(row.expires_ms))return unverified;
 if(row.state!=='paid')return row.refunded||lineRefunds.length||paidEvidence?unverified:{verified:true as const,state:row.expires_ms<=Date.now()?'expired':'unpaid',paid:0,refunded:0,netPaid:0};
 if(lineRefunds.some(x=>!safe(x.amount)||!safe(x.refundAmount)||x.refundAmount>x.amount))return unverified;
 const total=lineRefunds.reduce((sum,x)=>sum+x.refundAmount!,0);
 if(!safe(total)||total!==row.refunded)return unverified;
 return {verified:true as const,state:total===0?'paid':total===row.amount?'refunded':'partially_refunded',paid:row.amount,refunded:total,netPaid:row.amount-total};
}
export function createInteropReadGateway(db:D1Binding){
 const journal=createInteropJournal(db);
 return Object.freeze({
  async details(orderId:string,token:string){
   if(!/^JT-[a-f0-9]{32}$/.test(orderId)||!/^[a-f0-9]{64}$/.test(token))throw new JournalError('NOT_FOUND',404);
   const view=await journal.readJournal(orderId,token),intent=view.checkout.intent;
   const snapshot=projectCheckout(view,intent.contractVersion==='0.3.0'?await readLineCancellations(db,orderId,view.checkout.offers.length):[],view.checkout.intent.contractVersion==='0.3.0'?await readFailureRefunds(db,orderId,view.checkout.offers.length):[]);
   const gross=view.checkout.offers.reduce((n,o)=>n+o.totalPrice,0),pricing=view.selection?.accepted?{gross:approvedGross(view),discount:0,payable:approvedGross(view)}:intent.packagePricing??{gross,discount:0,payable:gross+(intent.serviceFee??0)};
   const items=snapshot.items.map((x,i)=>({...x,amount:view.checkout.offers[i].totalPrice,...(x.excludedFromPayment?{payableAmount:0}:{}),period:view.checkout.offers[i].period}));
   const financial=intent.contractVersion==='0.3.0'&&intent.paymentMode==='simulated'?await readFinancialSummary(db,orderId,pricing.payable,items):undefined;
   return {...snapshot,pricing,...(financial?{financial}:{}),createdAt:view.checkout.createdAt,items,log:view.operations.map(o=>({index:o.itemIndex,provider:o.provider,operation:o.operation,state:o.state,at:o.updatedAt}))};
  },
  async lookup(orderId:string,token:string){
   if(!/^JT-[a-f0-9]{32}$/.test(orderId)||!/^([a-f0-9]{64})$/.test(token))
    throw new JournalError('NOT_FOUND',404);
   const view=await journal.readJournal(orderId,token);
   return projectCheckout(view,view.checkout.intent.contractVersion==='0.3.0'?await readLineCancellations(db,orderId,view.checkout.offers.length):[],view.checkout.intent.contractVersion==='0.3.0'?await readFailureRefunds(db,orderId,view.checkout.offers.length):[]);
  }
 });
}
