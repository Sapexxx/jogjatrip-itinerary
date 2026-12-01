/** I5 trusted PLAN-only checkout preparation. No provider mutations or payments.
 * Only server-owned saved plan selection may be snapshotted. Provider identity and
 * material options require injected authoritative verifier; default Worker has none
 * and MUST fail closed. Claim the legacy plan mutex before capability/offer preflight.
 */
import {authorizedPlan,claimPlan,releasePlan} from './db.ts';
import {bookable,simulationServiceFee} from './plans.ts';
import {assertApprovedPrices,sameApprovedPrices,validApprovedPrices} from './contract03-pricing.ts';
import {checkout03Enabled,validLineLimits} from './contract03-checkout.ts';
import {createProviderAdapter} from './interop-adapter.ts';
import type {AdapterPolicy,PreparedOffer} from './interop-adapter.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import type {CheckoutIntent} from './interop-journal.ts';
import {sha256} from './core.ts';
import {projectCheckout} from './interop-gateway.ts';
import type {WorkerEnv,ServiceItem} from './types.ts';

export class PreparationError extends Error {
 readonly status:number;readonly code:string;
 constructor(code:string,status=409){super(code);this.name='PreparationError';this.code=code;this.status=status}
}
type PreparedInput={approvedPrices?:number[];approvedItems?:ServiceItem[];key:string;accessToken:string;consent:true;approvedTotal:number;customer:{name:string;phone:string;email?:string};paymentMode?:'simulated'};
// Compare only contract material fields, not browser display metadata.
function material(item:ServiceItem){
 if(item?.type==='hotel')return [item.type,item.hotelId,item.roomId,item.checkIn,item.checkOut,item.guests];
 if(item?.type==='wisata')return [item.type,item.destinationId,item.visitDate,item.quantity,item.tier];
 if(item?.type==='transport')return [item.type,item.vehicleId,item.startDate,item.endDate,item.withDriver];
 throw new PreparationError('APPROVED_SELECTION_MISMATCH',409);
}
function matchSelection(approved:ServiceItem[]|undefined,actual:ServiceItem[]){
 if(approved!==undefined&&(!Array.isArray(approved)||JSON.stringify(approved.map(material))!==JSON.stringify(actual.map(material))))
  throw new PreparationError('APPROVED_SELECTION_MISMATCH',409);
}
const keyPattern=/^[A-Za-z0-9_-]{16,100}$/;
const tokenPattern=/^[a-f0-9]{64}$/;
export const preparationLockFor=async(key:string)=>'I5_'+await sha256(key);
export function createInteropPlanPreparation(
 env:WorkerEnv,
 fetcher:(url:string,init:RequestInit)=>Promise<Response>,
 trustedPolicy:AdapterPolicy={},
 options:{allowSimulatedPaymentPreparation?:boolean;executionScope?:'production'}={}
){
 const journal=createInteropJournal(env.DB);
 return Object.freeze({
  async recover(planId:string,request:Request,key:string,token:string){
   if(env.INTEROP_HOLDS!=='true')throw new PreparationError('FEATURE_DISABLED',404);
   await authorizedPlan(env,planId,request);
   const prior=await journal.lookupCheckoutByKey(key,token);
   if(prior.intent.executionScope!==options.executionScope||prior.intent.source.kind!=='plan'||prior.intent.source.id!==planId)throw new JournalError('NOT_FOUND',404);
   return projectCheckout(await journal.readJournal(prior.orderId,token));
  },
  async prepare(planId:string,request:Request,input:PreparedInput){
   if(env.INTEROP_HOLDS!=='true')throw new PreparationError('FEATURE_DISABLED',404);
   // Owner authentication precedes any lookup, provider request or mutation.
   const owner=await authorizedPlan(env,planId,request);
   if(!input||typeof input.key!=='string'||typeof input.accessToken!=='string'||!keyPattern.test(input.key)||!tokenPattern.test(input.accessToken)||
      input.consent!==true||!Number.isSafeInteger(input.approvedTotal)||input.approvedTotal<0||!input.customer||typeof input.customer!=='object')
    throw new PreparationError('INVALID_CHECKOUT_INPUT',400);
   const strictPricing=env.INTEROP_CONTRACT03_PRICING_ENABLED==='true',multi=checkout03Enabled(env);
   if(multi&&input.paymentMode!=='simulated')throw new PreparationError('PAYMENT_MODE_NOT_ALLOWED',409);
   if(input.paymentMode!==undefined&&(input.paymentMode!=='simulated'||options.allowSimulatedPaymentPreparation!==true))throw new PreparationError('PAYMENT_MODE_NOT_ALLOWED',409);
   // Original key/token lets the owner recover an ID after a lost HTTP response,
   // without repeating preflight or creating a second logical order.
   let prior;
   try{prior=await journal.lookupCheckoutByKey(input.key,input.accessToken)}
   catch(e){if(!(e instanceof JournalError&&e.status===404))throw e}
   if(prior){
    // A successful replay must not silently accept changed customer/consent.
    // Recovery uses the original credential pair, but may not rewrite the
    // durable checkout or disclose its data to a changed request.
    matchSelection(input.approvedItems,prior.intent.items.map(i=>i.item));
    const original=prior.intent.customer;
    if(prior.intent.executionScope!==options.executionScope||prior.intent.source.kind!=='plan'||prior.intent.source.id!==planId)
     throw new PreparationError('SOURCE_CONFLICT',409);
    if((prior.intent.contractVersion==='0.3.0')!==multi||prior.intent.paymentMode!==input.paymentMode||original.name!==input.customer.name||original.phone!==input.customer.phone||
       (original.email??undefined)!==(input.customer.email??undefined)||
       prior.intent.items.reduce((sum,i)=>sum+i.expectedTotal,0)+(prior.intent.serviceFee??0)!==input.approvedTotal||
       (strictPricing&&!sameApprovedPrices(input.approvedPrices,prior.intent.items.map(i=>i.expectedTotal))))
     throw new PreparationError('IDEMPOTENCY_CONFLICT',409);
    if((await journal.readJournal(prior.orderId,input.accessToken)).operations.length)throw new PreparationError('CHECKOUT_ALREADY_STARTED',409);
    return {orderId:prior.orderId,created:false,state:'NOT_STARTED' as const,bookingPerformed:false};
   }
   if(owner.orderLock)throw new PreparationError('PLAN_LOCKED',409);
   // Neither display metadata nor client-supplied "verified" flags may authorize
   // material hotel room, ticket tier or rental option selections.
   if(typeof trustedPolicy.verifySelection!=='function')
    throw new PreparationError('TRUSTED_SELECTION_VERIFIER_REQUIRED',503);
   if(typeof fetcher!=='function')throw new PreparationError('FETCHER_NOT_CONFIGURED',503);
   const lock=await preparationLockFor(input.key);
   await claimPlan(env,planId,lock);
   let persisted=false,writeAttempted=false;
   try{
    // Reload after SQL claim. The UI might have edited the plan between auth and lock.
    const plan=await authorizedPlan(env,planId,request);
    if(plan.orderLock!==lock)throw new PreparationError('PLAN_LOCK_CONFLICT',409);
    const selected=bookable(plan);
    if(selected.length>(multi?9:3))throw new PreparationError('TOO_MANY_PROVIDERS',409);
    const items:ServiceItem[]=selected.map((idx:number)=>plan.activities[idx].sourceItem as ServiceItem);
    matchSelection(input.approvedItems,items);
    if(strictPricing&&(!input.approvedItems||!validApprovedPrices(input.approvedPrices,items.length)||input.approvedPrices.reduce((s,p)=>s+p,0)!==input.approvedTotal))throw new PreparationError('INVALID_LINE_PRICE_APPROVAL',400);
    if(multi&&!validLineLimits(items))throw new PreparationError('INVALID_LINE_LIMITS',409);
    if(!multi&&new Set(items.map(item=>item.type)).size!==items.length)
     throw new PreparationError('DUPLICATE_PROVIDER',409);
    const adapter=createProviderAdapter(env,fetcher,trustedPolicy);
    const preflight=await adapter.prepareCheckout({items,requestedMode:'CONTRACT_0_2'});
    if(preflight.decision.mode!=='CONTRACT_0_2'||!preflight.preflightComplete)
     throw new PreparationError('PREFLIGHT_NOT_VERIFIED',409);
    if(input.paymentMode==='simulated'&&!preflight.decision.capabilities.every(c=>c.capabilities?.paymentSupported===true&&c.capabilities.paymentMode==='simulated'&&c.capabilities.holdTtlMinutes===15))throw new PreparationError('PAYMENT_CAPABILITY_NOT_READY',409);
    // Required customer data comes from the provider capability contract, not a browser claim.
    for(const cap of preflight.decision.capabilities){
     for(const field of cap.capabilities?.requiredCustomerFields??['name','phone']){
      const value=input.customer[field as keyof PreparedInput['customer']];
      if(typeof value!=='string'||!value.trim())throw new PreparationError('REQUIRED_CUSTOMER_FIELD_MISSING',400);
     }
    }
    const offers:PreparedOffer[]=preflight.offers.map(o=>{
     if(!o.ok)throw new PreparationError('PREFLIGHT_NOT_VERIFIED',409);
     return o.offer;
    });
    // Explicit customer price acceptance is mandatory. Browser quote is not
    // an authority; exact fresh provider total must match the accepted amount.
    if(strictPricing)assertApprovedPrices(input.approvedPrices,offers.map(o=>o.totalPrice));
    const fee=simulationServiceFee(env,items.length);
    if(fee&&input.paymentMode!=='simulated')throw new PreparationError('PAYMENT_MODE_NOT_ALLOWED',409);
    const actualTotal=offers.reduce((sum,offer)=>sum+offer.totalPrice,0)+fee;
    if(!Number.isSafeInteger(actualTotal)||actualTotal!==input.approvedTotal)
     throw new PreparationError('PRICE_CHANGED',409);
    const intent:CheckoutIntent={
     source:{kind:'plan',id:planId},customer:input.customer,consent:true,...(options.executionScope?{executionScope:options.executionScope}:{}),...(multi?{contractVersion:'0.3.0' as const}:{}),...(input.paymentMode==='simulated'?{paymentMode:'simulated' as const}:{}),
     ...(fee?{serviceFee:fee}:{}),items:items.map((item,i)=>({item,expectedTotal:offers[i].totalPrice,...(multi?{activityId:plan.activities[selected[i]].id}:{})}))
    };
    // A lost D1 acknowledgement cannot prove the INSERT did not commit.
    writeAttempted=true;
    const saved=await journal.reserveCheckout(input.key,input.accessToken,intent,offers);
    persisted=true; // Keep source locked against edits and legacy double booking.
    return {orderId:saved.checkout.orderId,created:saved.created,state:'NOT_STARTED' as const,bookingPerformed:false};
   }finally{
    if(!persisted&&!writeAttempted)await releasePlan(env,planId,lock);
   }
  }
 });
}
