/** Read-only provider preflight + durable package preparation; no remote mutations.
 * This function is called only behind the staging operator policy.
 */
import type {WorkerEnv,ServiceItem} from './types.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import {createProviderAdapter} from './interop-adapter.ts';
import type {AdapterPolicy,PreparedOffer} from './interop-adapter.ts';
import {createMaterialSelectionPolicy} from './interop-selection.ts';
import {quoteCustomPackage,validateCustomSelection} from './custom-package.ts';
import {getVerifiedCurated} from './curated-catalog.ts';
import {quotePackageWithSwap} from './package-swap.ts';
import {validTime} from './core.ts';
import {assertApprovedPrices,sameApprovedPrices,validApprovedPrices} from './contract03-pricing.ts';
import {checkout03Enabled,validLineLimits,singleServiceEnabled} from './contract03-checkout.ts';
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
const require=(v:unknown,code:string,status=409)=>{if(!v)throw new JournalError(code,status)};
function material(it:any){
 if(it?.type==='hotel')return [it.type,it.hotelId,it.roomId,it.checkIn,it.checkOut,it.guests,it.plannedStartTime,it.plannedEndTime];
 if(it?.type==='wisata')return [it.type,it.destinationId,it.visitDate,it.quantity,it.tier,it.plannedStartTime,it.plannedEndTime];
 if(it?.type==='transport')return [it.type,it.vehicleId,it.startDate,it.endDate,it.withDriver,it.plannedStartTime,it.plannedEndTime];
 throw new JournalError('UNSUPPORTED_PACKAGE_COMPONENT',409);
}
export function validatePackageApproval(q:any,input:any,strictPricing=false,multi=false,single=false){
 const primary=q?.primaryKind,optionB=primary!==undefined;
 require(!optionB||single&&multi&&q.packageId==='custom'&&['hotel','wisata','transport'].includes(primary)&&q.items?.[0]?.item?.type===primary&&q.items[0].required===true&&q.items.slice(1).every((x:any)=>x.required===false&&typeof x.addOnId==='string'&&x.addOnId),'INVALID_SINGLE_SERVICE_SELECTION');
 require(q?.available===true&&Array.isArray(q.items)&&q.items.length>=(optionB?1:2)&&q.items.length<=(multi?9:3),'PACKAGE_NOT_PAYABLE');
 require(q.items.every(r=>r.available===true&&r.item&&Number.isSafeInteger(r.amount)&&r.amount>=0&&r.item.plannedStartTime&&validTime(r.item.plannedStartTime,r.item.plannedEndTime)),'PACKAGE_COMPONENT_NOT_VERIFIED');
 if(multi)require(validLineLimits(q.items.map(r=>r.item))&&(optionB||new Set(q.items.map(r=>r.item.type)).size>=2),'INVALID_LINE_LIMITS');
 else require(new Set(q.items.map(r=>r.item.type)).size===q.items.length,'DUPLICATE_PROVIDER');
 const items:ServiceItem[]=q.items.map(r=>r.item),gross=q.items.reduce((n,r)=>n+r.amount,0),discount=q.pricing?.bundleDiscount,payable=q.pricing?.total;
 require(Number.isSafeInteger(gross)&&discount===0&&payable===gross,'PACKAGE_PRICE_MISMATCH');
 require(Array.isArray(input.approvedItems)&&JSON.stringify(input.approvedItems.map(material))===JSON.stringify(items.map(material)),'PACKAGE_APPROVAL_CHANGED');
 if(strictPricing){
  require(discount===0&&input.approvedDiscount===0&&validApprovedPrices(input.approvedPrices,items.length)&&input.approvedPrices.reduce((s:number,p:number)=>s+p,0)===input.approvedTotal,'INVALID_LINE_PRICE_APPROVAL',400);
  assertApprovedPrices(input.approvedPrices,q.items.map(r=>r.amount));
 }
 require(input.approvedTotal===payable&&input.approvedDiscount===discount,'PACKAGE_APPROVAL_CHANGED');
 return {items,gross,discount,payable};
}
export async function prepareSimulatedPackage(env:WorkerEnv,id:string,input:any,fetcher:Fetcher,policy:AdapterPolicy=createMaterialSelectionPolicy(env,fetcher),quoteFor=async()=>{
 if(id==='custom')return quoteCustomPackage(env,{items:input.selection?.items,...(input.selection?.primaryKind!==undefined?{primaryKind:input.selection.primaryKind}:{})});
 const pack=await getVerifiedCurated(env,id,input.selection?.guests);
 return quotePackageWithSwap(env,pack,input.selection);
},options:{executionScope?:'production'}={}){
 require(input&&Object.keys(input).every(k=>['key','accessToken','consent','approvedTotal','approvedDiscount','approvedItems','approvedPrices','customer','selection'].includes(k))&&input.consent===true&&/^[A-Za-z0-9_-]{16,100}$/.test(input.key)&&/^[a-f0-9]{64}$/.test(input.accessToken)&&input.customer,'INVALID_PACKAGE_APPROVAL',400);
 const strictPricing=env.INTEROP_CONTRACT03_PRICING_ENABLED==='true',multi=checkout03Enabled(env),single=singleServiceEnabled(env);
 const primary=input.selection?.primaryKind;
 if(id==='custom'&&primary!==undefined)validateCustomSelection(input.selection,multi,single);
 else require(primary===undefined,'INVALID_SINGLE_SERVICE_SELECTION');
 const journal=createInteropJournal(env.DB);
 let prior;
 try{prior=await journal.lookupCheckoutByKey(input.key,input.accessToken)}catch(e){if(!(e instanceof JournalError&&e.status===404))throw e}
 if(prior){
  require(prior.intent.executionScope===options.executionScope&&(prior.intent.contractVersion==='0.3.0')===multi&&prior.intent.source.kind==='package'&&prior.intent.source.id===id&&prior.intent.paymentMode==='simulated'&&prior.intent.packagePricing?.payable===input.approvedTotal&&prior.intent.packagePricing?.discount===input.approvedDiscount&&Array.isArray(input.approvedItems)&&JSON.stringify(input.approvedItems.map(material))===JSON.stringify(prior.intent.items.map(i=>material(i.item)))&&(!strictPricing||sameApprovedPrices(input.approvedPrices,prior.intent.items.map(i=>i.expectedTotal)))&&(id!=='custom'||prior.intent.items.every((x,i)=>!!x.optionalAddon===(primary!==undefined&&i>0)))&&['name','phone','email'].every(k=>prior.intent.customer[k]===input.customer[k]),'IDEMPOTENCY_CONFLICT');
  require((await journal.readJournal(prior.orderId,input.accessToken)).operations.length===0,'CHECKOUT_ALREADY_STARTED');
  return {orderId:prior.orderId,created:false,state:'NOT_STARTED',bookingPerformed:false};
 }
 const q=await quoteFor();
 require((q&&'primaryKind' in q?q.primaryKind:undefined)===primary,'INVALID_SINGLE_SERVICE_SELECTION');
 const approval=validatePackageApproval(q,input,strictPricing,multi,single);
 const preflight=await createProviderAdapter(env,fetcher,policy).prepareCheckout({items:approval.items,requestedMode:'CONTRACT_0_2'});
 require(preflight.preflightComplete&&preflight.decision.mode==='CONTRACT_0_2'&&preflight.decision.capabilities.every(c=>c.capabilities?.paymentSupported===true&&c.capabilities.paymentMode==='simulated'&&c.capabilities.holdTtlMinutes===15),'PREFLIGHT_NOT_VERIFIED');
 for(const c of preflight.decision.capabilities)for(const field of c.capabilities?.requiredCustomerFields??['name','phone'])require(typeof input.customer[field]==='string'&&input.customer[field].trim(),'REQUIRED_CUSTOMER_FIELD_MISSING',400);
 const offers:PreparedOffer[]=preflight.offers.map((o,i)=>{if(!o.ok||(!strictPricing&&o.offer.totalPrice!==q.items[i].amount))throw new JournalError('PRICE_CHANGED',409);return o.offer});
 if(strictPricing)assertApprovedPrices(input.approvedPrices,offers.map(o=>o.totalPrice));
 const {gross,discount,payable}=approval;
 const saved=await journal.reserveCheckout(input.key,input.accessToken,{source:{kind:'package',id},customer:input.customer,consent:true,paymentMode:'simulated',...(options.executionScope?{executionScope:options.executionScope}:{}),...(multi?{contractVersion:'0.3.0' as const}:{}),packagePricing:{gross,discount,payable},items:approval.items.map((item,i)=>({item,expectedTotal:offers[i].totalPrice,...(multi&&q.items[i].required===false&&typeof q.items[i].addOnId==='string'&&q.items[i].addOnId?{optionalAddon:true as const}:{})}))},offers);
 return {orderId:saved.checkout.orderId,created:saved.created,state:'NOT_STARTED',bookingPerformed:false};
}
