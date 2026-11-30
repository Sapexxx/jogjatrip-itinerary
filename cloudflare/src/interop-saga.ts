/** I4 — isolated, conservative hold-based saga for Contract 0.2.
 * No HTTP routes, secrets, real providers or production wiring.
 * Journal writes precede remote mutations. No blind retries, payment inference or
 * cross-provider atomicity claims. UNKNOWN requires explicit reconciliation.
 */
import {InteropError,createInteropClient} from './interop.ts';
import type {HoldCreated} from './interop.ts';
import {createInteropJournal,checkoutLineRef} from './interop-journal.ts';
import type {ProviderKind} from './types.ts';
import {terminalUnfulfilled} from './contract03-terminal-proof.ts';
import {activeIndexes} from './contract03-selection.ts';

type Journal=ReturnType<typeof createInteropJournal>;
type Client=Pick<ReturnType<typeof createInteropClient>,'hold'|'confirm'|'release'|'getHold'>&Partial<Pick<ReturnType<typeof createInteropClient>,'capabilities'|'confirmSimulated'>>;
type Clients=Partial<Record<ProviderKind,Client>>;
type Step='HOLD'|'CONFIRM'|'RELEASE';
export type SagaStatus='AWAITING_CONFIRMATION'|'CONFIRMED'|'COMPENSATED'|'PARTIAL'|'UNKNOWN'|'BLOCKED';
export interface SagaResult {
 orderId:string;status:SagaStatus;reason:string;completed:number;total:number;
}
/** Client I1 classifies documented HTTP-status/code pairs; never reclassify
 * unknown remote mutations or idempotency conflicts in the saga. */
function verifiedReject(e:unknown):e is InteropError {
 return e instanceof InteropError&&!e.outcomeUnknown&&e.code!=='ALREADY_CONFIRMED';
}

function codeOf(e:unknown){return e instanceof InteropError?e.code:'UPSTREAM_HTTP_ERROR'}
function httpOf(e:unknown){return e instanceof InteropError?e.status:502}
export function createHoldSaga(journal:Journal,clients:Clients,options:{now?:()=>number;minTtlMs?:number;authorizeRecovery?:(orderId:string)=>boolean|Promise<boolean>;authorizeHold?:(orderId:string)=>boolean|Promise<boolean>;authorizeConfirm?:(orderId:string)=>boolean|Promise<boolean>;authorizeAbort?:(orderId:string)=>boolean|Promise<boolean>;verifyUnpaid?:(orderId:string)=>boolean|Promise<boolean>;verifySimulatedPayment?:(view:Awaited<ReturnType<Journal['readJournal']>>)=>boolean|Promise<boolean>}={}){
 const now=options.now??Date.now,minimum=options.minTtlMs??120000;
 if(!Number.isSafeInteger(minimum)||minimum<0||minimum>900000)throw Error('Invalid minimum hold TTL');
 const client=(provider:ProviderKind):Client=>{
  const c=clients[provider];if(!c)throw Error('Missing trusted provider client '+provider);
  return c;
 };
 async function paymentReady(providers:ProviderKind[]){try{for(const p of new Set(providers)){const c=client(p);if(!c.capabilities||!c.confirmSimulated)return false;const cap=await c.capabilities();if((cap.contract!=='0.2.0'&&cap.contract!=='0.3.0')||cap.holdTtlMinutes!==15||cap.paymentSupported!==true||cap.paymentMode!=='simulated'||cap.durableStorage!==true||cap.holds!==true)return false;}return true;}catch{return false;}}
 const result=(orderId:string,status:SagaStatus,reason:string,completed:number,total:number):SagaResult=>({orderId,status,reason,completed,total});
 const expiryOk=(hold:HoldCreated)=>Number.isFinite(Date.parse(hold.expiresAt))&&Date.parse(hold.expiresAt)>now()+minimum;
 async function releaseSaved(proof:Awaited<ReturnType<Journal['claimLock']>>,holds:{index:number;provider:ProviderKind;holdId:string}[],continueOnUnknown=false,terminalRead=false){
  let complete=true;
  for(const h of [...holds].reverse()){
   const started=await journal.beginOperation(proof,h.index,'RELEASE');
   // A previously persisted operation never authorizes a second POST.
   if(!started.created){if(continueOnUnknown){if(started.operation.state!=='SUCCEEDED')complete=false;continue;}return false;}
   try{
    if(terminalRead){
     try{const snapshot=await client(h.provider).getHold(h.holdId);
      if(snapshot.reservationState==='expired'||snapshot.reservationState==='cancelled'){
       await journal.recordTerminalRelease(proof,h.index,started.operation.revision,snapshot);continue;
      }
      const v=await journal.readLockedCheckout(proof),offer=v.checkout.offers[h.index],hold=v.operations.find(o=>o.itemIndex===h.index&&o.operation==='HOLD')?.result;
      if(!hold||!('totalPrice' in hold)||snapshot.holdId!==h.holdId||snapshot.offerId!==offer.offerId||snapshot.externalRef!==checkoutLineRef(v.checkout,h.index)||snapshot.totalPrice!==hold.totalPrice||snapshot.currency!=='IDR'||snapshot.reservationState!=='awaiting_payment'||snapshot.paymentState!=='unpaid'||snapshot.payment||snapshot.voucher)throw Error('HOLD_NOT_UNPAID');
      await journal.renewLock(proof);
     }catch(e){await journal.recordOutcome(proof,h.index,'RELEASE',started.operation.revision,{state:'UNKNOWN',code:codeOf(e),httpStatus:httpOf(e)});complete=false;continue;}
    }
    const released=await client(h.provider).release(h.holdId,started.operation.idempotencyKey);
    await journal.recordOutcome(proof,h.index,'RELEASE',started.operation.revision,{state:'SUCCEEDED',result:released});
   }catch(e){
    // Even a 409 can reflect an already-mutated state. Never blindly retry a RELEASE.
    await journal.recordOutcome(proof,h.index,'RELEASE',started.operation.revision,{state:'UNKNOWN',code:codeOf(e),httpStatus:httpOf(e)});
    complete=false;if(!continueOnUnknown)return false;
   }
  }
  return complete;
 }
 async function hold(orderId:string,token:string):Promise<SagaResult>{
  // Only trusted orchestration may open remote provider holds.
  if(!options.authorizeHold||await options.authorizeHold(orderId)!==true)
   throw Error('HOLD_POLICY_REQUIRED');
  const proof=await journal.claimLock(orderId,token);
  let total=0,done=0;
  try{
   const checkout=await journal.loadCheckout(orderId,token);
   total=checkout.offers.length;
   // Resolve all trusted clients before creating any intent or external mutation.
   checkout.offers.forEach(o=>client(o.provider));
   if(checkout.intent.paymentMode==='simulated'&&!await paymentReady(checkout.offers.map(o=>o.provider)))return result(orderId,'BLOCKED','PAYMENT_CAPABILITY_NOT_READY',0,total);
   const held:{index:number;provider:ProviderKind;holdId:string}[]=[];
   // Refuse stale offers before issuing any provider mutation.
   const fresh=(o:typeof checkout.offers[number])=>Math.min(Date.parse(o.generatedAt)+300000,o.expiresAt===undefined?Infinity:Date.parse(o.expiresAt))>now();
   if(!checkout.offers.every(fresh))return result(orderId,'BLOCKED','OFFER_EXPIRED',0,total);
   for(let i=0;i<total;i++){
    const o=checkout.offers[i];
    if(!fresh(o)){const compensated=await releaseSaved(proof,held);return result(orderId,compensated?'COMPENSATED':'UNKNOWN','OFFER_EXPIRED_DURING_HOLD',done,total)}
    const started=await journal.beginOperation(proof,i,'HOLD');
    if(!started.created)return result(orderId,'BLOCKED','OPERATION_ALREADY_EXISTS',done,total);
    const request=await journal.getOperationRequest(proof,i,'HOLD');
    if(!request.body)throw Error('Missing immutable hold body');
    let remote:HoldCreated;
    try{remote=await client(o.provider).hold(request.body,request.idempotencyKey)}
    catch(e){
     const definitive=verifiedReject(e);
     await journal.recordOutcome(proof,i,'HOLD',started.operation.revision,{state:definitive?'REJECTED':'UNKNOWN',code:codeOf(e),httpStatus:httpOf(e)});
     if(!definitive)return result(orderId,'UNKNOWN','HOLD_RESULT_UNCERTAIN',done,total);
     if(checkout.intent.contractVersion==='0.3.0'&&checkout.intent.items[i].optionalAddon===true&&e instanceof InteropError&&e.status===409&&e.code==='NOT_AVAILABLE')continue;
     const compensated=await releaseSaved(proof,held);
     return result(orderId,compensated?'COMPENSATED':'UNKNOWN',compensated?'HOLD_REJECTED_AND_COMPENSATED':'COMPENSATION_UNCERTAIN',done,total);
    }
    // Persist the provider truth before checking price/TTL, so compensation can
    // release a successful but unusable hold instead of hiding it.
    await journal.recordOutcome(proof,i,'HOLD',started.operation.revision,{state:'SUCCEEDED',result:remote});
    done++;held.push({index:i,provider:o.provider,holdId:remote.holdId});
    if(remote.totalPrice!==o.totalPrice||!expiryOk(remote)){
     const compensated=await releaseSaved(proof,held);
     return result(orderId,compensated?'COMPENSATED':'UNKNOWN',compensated?'PRICE_OR_TTL_UNACCEPTABLE':'COMPENSATION_UNCERTAIN',done,total);
    }
   }
   if(checkout.intent.contractVersion==='0.3.0'&&done!==total)return result(orderId,done?'BLOCKED':'COMPENSATED',done?'ADDON_CONSENT_REQUIRED':'NO_AVAILABLE_LINES',done,total);
   return result(orderId,'AWAITING_CONFIRMATION','ALL_HOLDS_RECORDED_NO_PAYMENT_ASSUMED',done,total);
  }finally{
   // UNKNOWN/IN_FLIGHT deliberately prevent unlock in I3. Do not mask original results.
   try{await journal.releaseLock(proof)}catch{}
  }
 }
 async function confirm(orderId:string,token:string):Promise<SagaResult>{
  // Confirmation requires explicit server policy, not a browser assertion or
  // an inference that a successful HOLD means customer payment.
  if(!options.authorizeConfirm||await options.authorizeConfirm(orderId)!==true)
   throw Error('CONFIRM_POLICY_REQUIRED');
  const proof=await journal.claimLock(orderId,token);
  let total=0,done=0;
  try{
   const view=await journal.readJournal(orderId,token);
   total=view.checkout.offers.length;
   view.checkout.offers.forEach(o=>client(o.provider));
   if(view.checkout.intent.paymentMode==='simulated'&&!await paymentReady(view.checkout.offers.map(o=>o.provider)))return result(orderId,'BLOCKED','PAYMENT_CAPABILITY_NOT_READY',0,total);
   const active=activeIndexes(view);
   if(view.selection&&!view.selection.accepted)return result(orderId,'BLOCKED','ADDON_CONSENT_REQUIRED',0,total);
   // Strict all-holds and no-compensation gate before the first CONFIRM.
   if(view.operations.some(o=>o.operation==='RELEASE'||o.state==='UNKNOWN'||o.state==='IN_FLIGHT'))
    return result(orderId,'BLOCKED','UNRESOLVED_OR_COMPENSATING',0,total);
   for(const i of active){
    const h=view.operations.find(o=>o.itemIndex===i&&o.operation==='HOLD');
    const offer=view.checkout.offers[i];
    if(h?.state!=='SUCCEEDED'||!h.holdId||!h.result||!('expiresAt' in h.result)||
       !('totalPrice' in h.result)||h.result.totalPrice!==offer.totalPrice||
       Date.parse(h.result.expiresAt)<=now()+minimum)
      return result(orderId,'BLOCKED','HOLD_MISSING_PRICE_CHANGED_OR_TTL_UNSAFE',0,total);
   }
   // A repeat or partially executed confirmation cannot authorize a new payment.
   if(view.operations.some(o=>o.operation==='CONFIRM'))return result(orderId,'BLOCKED','CONFIRM_ALREADY_EXISTS',0,total);
   // Optional trusted server ledger gate, under the same order lock and after all HOLD checks.
   if(view.checkout.intent.paymentMode==='simulated'&&options.verifySimulatedPayment&&await options.verifySimulatedPayment(view)!==true)
    return result(orderId,'BLOCKED','PAYMENT_NOT_VERIFIED',0,total);
   for(const i of active){
    const offer=view.checkout.offers[i],started=await journal.beginOperation(proof,i,'CONFIRM');
    if(!started.created)return result(orderId,'BLOCKED','CONFIRM_ALREADY_EXISTS',done,total);
    const request=await journal.getOperationRequest(proof,i,'CONFIRM');
    if(!request.holdId)throw Error('Missing hold ID');
    try{
     const c=client(offer.provider);
     const confirmed=request.confirmPayment?await c.confirmSimulated!(request.holdId,request.idempotencyKey,request.confirmPayment):await c.confirm(request.holdId,request.idempotencyKey);
     await journal.recordOutcome(proof,i,'CONFIRM',started.operation.revision,{state:'SUCCEEDED',result:confirmed});
     done++;
    }catch(e){
     const definitive=verifiedReject(e);
     await journal.recordOutcome(proof,i,'CONFIRM',started.operation.revision,{state:definitive?'REJECTED':'UNKNOWN',code:codeOf(e),httpStatus:httpOf(e)});
     return result(orderId,definitive?'PARTIAL':'UNKNOWN',definitive?'CONFIRM_REJECTED_MANUAL_REVIEW':'CONFIRM_UNCERTAIN_RECONCILE',done,total);
    }
   }
   return result(orderId,'CONFIRMED','ALL_PROVIDER_CONFIRMATIONS_RECORDED_PAYMENT_NOT_INFERRED',done,active.length);
  }finally{try{await journal.releaseLock(proof)}catch{}}
 }
 /** Explicit unpaid simulation abort. Same order lock excludes concurrent settlement. */
 async function abortUnpaid(orderId:string,token:string):Promise<SagaResult>{
  if(!options.authorizeAbort||await options.authorizeAbort(orderId)!==true||!options.verifyUnpaid)throw Error('ABORT_POLICY_REQUIRED');
  const proof=await journal.claimLock(orderId,token);
  try{
   return await abortLocked(proof,false);
  }finally{try{await journal.releaseLock(proof)}catch{}}
 }
 async function abortLocked(proof:Awaited<ReturnType<Journal['claimLock']>>,maintenance:boolean){
   const orderId=proof.orderId,v=await journal.readLockedCheckout(proof),total=v.checkout.offers.length;
   if(v.checkout.intent.contractVersion!=='0.3.0'||v.checkout.intent.paymentMode!=='simulated'||v.operations.some(o=>o.operation==='CONFIRM'||o.state==='UNKNOWN'||o.state==='IN_FLIGHT')||await options.verifyUnpaid!(orderId)!==true)return result(orderId,'BLOCKED','PAYMENT_OR_PROVIDER_STATE_UNCERTAIN',0,total);
   const holds=v.operations.filter(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED'&&o.holdId).map(o=>({index:o.itemIndex,provider:o.provider,holdId:o.holdId!}));
   if(!holds.length)return result(orderId,'BLOCKED','NO_RECORDED_HOLDS',0,total);
   if(maintenance&&!v.operations.some(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED'&&o.result&&'expiresAt' in o.result&&Date.parse(o.result.expiresAt)<=now()))return result(orderId,'BLOCKED','HOLD_NOT_EXPIRED',0,total);
   holds.forEach(h=>client(h.provider));
   const ok=await releaseSaved(proof,holds,true,maintenance);
   const after=await journal.readLockedCheckout(proof);
   const done=after.operations.filter(o=>o.operation==='RELEASE'&&o.state==='SUCCEEDED').length;
   return result(orderId,ok?'COMPENSATED':'UNKNOWN',ok?'UNPAID_HOLDS_RELEASED':'RELEASE_RECONCILIATION_REQUIRED',done,holds.length);
 }
 async function cleanupExpiredUnpaid(orderId:string){
  if(!options.authorizeAbort||await options.authorizeAbort(orderId)!==true||!options.verifyUnpaid)throw Error('ABORT_POLICY_REQUIRED');
  const proof=await journal.claimMaintenance(orderId);
  try{return await abortLocked(proof,true)}finally{try{await journal.releaseLock(proof)}catch{}}
 }
 /** Recovery is operator-only. Requires positive, externally established quiescence.
  * No replay of HOLD (no known hold ID), no remote mutation and no automatic takeover.
  */
 async function reconcile(orderId:string,token:string,expectedFence:number,quiescenceConfirmed:boolean):Promise<SagaResult>{
  // Caller-controlled booleans do not grant operator access. A trusted server
  // authorization callback must be injected before recovering a fenced lock.
  if(!options.authorizeRecovery||await options.authorizeRecovery(orderId)!==true)
   throw Error('OPERATOR_AUTH_REQUIRED');
  const proof=await journal.recoverExpiredLock(orderId,token,expectedFence,quiescenceConfirmed);
  let total=0,done=0;
  try{
   const view=await journal.readJournal(orderId,token);
   total=view.checkout.offers.length;
   const pending=view.operations.filter(o=>o.state==='IN_FLIGHT'||o.state==='UNKNOWN');
   if(!pending.length)return result(orderId,'BLOCKED','NO_UNRESOLVED_OPERATION',0,total);
   for(const op of pending){
    // No known hold id means the remote mutation cannot be safely queried.
    if(!op.holdId)return result(orderId,'UNKNOWN','HOLD_ID_UNKNOWN_MANUAL_PROVIDER_RECONCILIATION',done,total);
    const request=await journal.getOperationRequest(proof,op.itemIndex,op.operation);
    try{
     const snapshot=await client(op.provider).getHold(op.holdId);
     const offer=view.checkout.offers[op.itemIndex];
     if(snapshot.holdId!==op.holdId||snapshot.externalRef!==checkoutLineRef(view.checkout,op.itemIndex)||snapshot.offerId!==offer.offerId||snapshot.currency!=='IDR'||snapshot.totalPrice!==offer.totalPrice)continue;
     if(op.operation==='CONFIRM'&&snapshot.reservationState==='reserved'&&snapshot.voucher&&snapshot.paymentState!==undefined){
      if(request.confirmPayment&&(snapshot.paymentState!=='paid'||snapshot.payment?.reference!==request.confirmPayment.reference))continue;
      await journal.recordOutcome(proof,op.itemIndex,'CONFIRM',request.operation.revision,
       {state:'SUCCEEDED',result:{holdId:op.holdId,reservationState:'reserved',paymentState:snapshot.paymentState,voucher:snapshot.voucher,...(snapshot.payment?{payment:snapshot.payment}:{})}});
      done++;
     }else if(op.operation==='CONFIRM'&&view.checkout.intent.contractVersion==='0.3.0'&&terminalUnfulfilled({holdId:op.holdId,offerId:offer.offerId,externalRef:checkoutLineRef(view.checkout,op.itemIndex),totalPrice:offer.totalPrice},snapshot)){
      await journal.recordTerminalConfirmFailure(proof,op.itemIndex,request.operation.revision,snapshot);done++;
     }else if(op.operation==='RELEASE'&&view.checkout.intent.contractVersion==='0.3.0'&&terminalUnfulfilled({holdId:op.holdId,offerId:offer.offerId,externalRef:checkoutLineRef(view.checkout,op.itemIndex),totalPrice:offer.totalPrice},snapshot)){
      await journal.recordTerminalRelease(proof,op.itemIndex,request.operation.revision,snapshot);done++;
     }else if(op.operation==='RELEASE'&&view.checkout.intent.contractVersion!=='0.3.0'&&snapshot.reservationState==='cancelled'){
      await journal.recordOutcome(proof,op.itemIndex,'RELEASE',request.operation.revision,
       {state:'SUCCEEDED',result:{holdId:op.holdId,reservationState:'cancelled'}});
      done++;
     }
    }catch{
     // Preserve UNKNOWN; a failed GET is not proof of remote failure.
    }
   }
   if(done===pending.length&&view.checkout.intent.contractVersion==='0.3.0'){
    const final=await journal.readJournal(orderId,token);
    const allConfirmed=activeIndexes(final).every(index=>final.operations.some(o=>o.itemIndex===index&&o.operation==='CONFIRM'&&o.state==='SUCCEEDED'));
    return result(orderId,allConfirmed?'CONFIRMED':'PARTIAL',allConfirmed?'ALL_CONFIRMATIONS_VERIFIED':'RECONCILED_REQUIRES_LINE_RESOLUTION',done,total);
   }
   return result(orderId,done===pending.length?'PARTIAL':'UNKNOWN',done===pending.length?'RECONCILED_VERIFY_FINAL_ORDER':'RECONCILIATION_INCOMPLETE',done,total);
  }finally{try{await journal.releaseLock(proof)}catch{}}
 }
 return Object.freeze({hold,confirm,reconcile,abortUnpaid,cleanupExpiredUnpaid});
}
