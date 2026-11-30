/** Internal Phase 3 simulated payment coordinator. No HTTP route or real payment.
 * Inject only approved isolated staging/mock clients and server-owned policy.
 * Current Contract 0.2 supports one item per provider. Discounts are simulated
 * platform subsidies: provider CONFIRM amounts remain the immutable gross offers.
 */
import type {D1Binding} from './types.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import {createHoldSaga} from './interop-saga.ts';
import {createSimulatedPaymentAdapter} from './payment-adapter.ts';
import {projectCheckout} from './interop-gateway.ts';
import {activeIndexes,approvedGross} from './contract03-selection.ts';

type Journal=ReturnType<typeof createInteropJournal>;
type View=Awaited<ReturnType<Journal['readJournal']>>;
type Clients=Parameters<typeof createHoldSaga>[1];
type Policy=(orderId:string,operation:'hold'|'payment'|'settle')=>boolean|Promise<boolean>;
export function createSimulatedCheckoutBridge(db:D1Binding,clients:Clients,options:{enabled:boolean;authorize:Policy;now?:()=>number;minTtlMs?:number;auditEnabled?:boolean}){
 const now=options.now??Date.now,minimum=options.minTtlMs??120000;
 const journal=createInteropJournal(db,{now});
 const allowed=async(id:string,op:'hold'|'payment'|'settle')=>options.enabled===true&&await options.authorize(id,op)===true;
 const ledger=createSimulatedPaymentAdapter(db,(id,op)=>allowed(id,op==='settle'?'settle':'payment'),now,undefined,options.auditEnabled===true);
 function eligible(view:View){
  if(view.checkout.intent.paymentMode!=='simulated'||!view.checkout.offers.length||view.checkout.intent.source.kind==='package'&&!view.checkout.intent.packagePricing)
   throw new JournalError('SIMULATION_SCOPE_UNSUPPORTED',409);
 }
 function paymentTerms(view:View){
  eligible(view);
  const status=projectCheckout(view),expiry=Date.parse(status.holdExpiresAt??''),active=activeIndexes(view);
  if(view.selection&&!view.selection.accepted)throw new JournalError('SELECTION_CONSENT_REQUIRED',409);
  if(status.status!=='AWAITING_CONFIRMATION'||!Number.isFinite(expiry)||expiry<=now()+minimum||
   active.some(i=>!view.operations.some(o=>o.itemIndex===i&&o.operation==='HOLD'&&o.state==='SUCCEEDED'&&o.result&&'totalPrice' in o.result&&o.result.totalPrice===view.checkout.offers[i]?.totalPrice))||view.operations.some(o=>o.operation!=='HOLD'||o.state==='UNKNOWN'||o.state==='IN_FLIGHT'))
   throw new JournalError('HOLD_NOT_PAYABLE',409);
  const gross=view.checkout.offers.reduce((n,o)=>n+o.totalPrice,0),pricing=view.checkout.intent.packagePricing;
  if(!Number.isSafeInteger(gross)||gross<0||pricing&&(pricing.gross!==gross||!Number.isSafeInteger(pricing.discount)||pricing.discount<0||pricing.discount>gross||pricing.payable!==gross-pricing.discount))throw new JournalError('INVALID_PAYMENT_INTENT',409);
  const fee=view.checkout.intent.serviceFee??0,amount=view.selection?.accepted?approvedGross(view):pricing?pricing.payable:gross+fee;
  if(!Number.isSafeInteger(fee)||fee<0||!Number.isSafeInteger(amount))throw new JournalError('INVALID_PAYMENT_INTENT',409);
  return {amount,expiresAt:new Date(expiry).toISOString()};
 }
 const saga=createHoldSaga(journal,clients,{now,minTtlMs:minimum,
  authorizeHold:id=>allowed(id,'hold'),authorizeConfirm:id=>allowed(id,'settle'),authorizeAbort:id=>allowed(id,'payment'),
  verifyUnpaid:async id=>{const row=await db.prepare('SELECT state FROM jt_simulated_payments WHERE order_id=?').bind(id).first<{state:string}>();return !row||row.state==='unpaid';},
  verifySimulatedPayment:async view=>{
   // Called under saga lock after TTL/price checks; browser cannot submit amount or paid status.
   const terms=paymentTerms(view),id=view.checkout.orderId;
   const paymentId='PAY-'+id;
   if(await ledger.status(paymentId)==='expired')return false;
   // Revalidate the immutable payment amount and expiry against the journal before settlement.
   await ledger.create(id,terms.amount,terms.expiresAt);
   return await ledger.settleVerifiedSimulation(paymentId)==='paid';
  }});
 async function check(id:string,token:string,op:'hold'|'payment'|'settle'){
  if(!await allowed(id,op))throw new JournalError('SIMULATION_NOT_AUTHORIZED',403);
  const view=await journal.readJournal(id,token);eligible(view);return view;
 }
 return Object.freeze({
  async hold(id:string,token:string){await check(id,token,'hold');return saga.hold(id,token)},
  async createPayment(id:string,token:string){const view=await check(id,token,'payment'),terms=paymentTerms(view);return ledger.create(id,terms.amount,terms.expiresAt)},
  async failPayment(id:string,token:string){await check(id,token,'payment');return saga.abortUnpaid(id,token)},
  async confirm(id:string,token:string){const v=await check(id,token,'settle');const r=await saga.confirm(id,token);
   if(v.checkout.intent.contractVersion==='0.3.0'&&r.status==='BLOCKED'&&['HOLD_MISSING_PRICE_CHANGED_OR_TTL_UNSAFE','PAYMENT_NOT_VERIFIED'].includes(r.reason))return saga.abortUnpaid(id,token);
   return r;}
 });
}
