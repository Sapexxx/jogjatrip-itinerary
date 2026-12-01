/** Internal production executor candidate. Public routing uses only the fail-closed facade.
 * Never authorize live execution from configuration or a browser-supplied approval.
 * The release facade below remains closed while productionReleaseReady is false.
 * An injected transport and release policy allow isolated local regression tests.
 */
import type {WorkerEnv,ProviderKind} from './types.ts';
import {productionPrerequisitesConfigured,productionReleaseReady} from './contract03-release-gate.ts';
import {createInteropClient} from './interop.ts';
import {providerAudit} from './interop-log.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import {createSimulatedCheckoutBridge} from './simulated-checkout-bridge.ts';
import {createSimulatedPaymentAdapter} from './payment-adapter.ts';
import {projectCheckout} from './interop-gateway.ts';
import {approvedGross} from './contract03-selection.ts';
import {createLineCancellation,readLineCancellations} from './contract03-line-cancellation.ts';
import {createHoldSaga} from './interop-saga.ts';
import {maintainCheckout} from './contract03-maintenance.ts';
import {observePendingConfirms,readConfirmObservations} from './contract03-confirm-observer.ts';
import {readFailureRefunds} from './contract03-failure-refunds.ts';
import {prepareSimulatedPackage} from './interop-package-preparation.ts';
import {createInteropPlanPreparation} from './interop-plan-preparation.ts';
import {createMaterialSelectionPolicy} from './interop-selection.ts';
import {readJSON,sha256} from './core.ts';
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
type PreparedInput=Parameters<ReturnType<typeof createInteropPlanPreparation>['prepare']>[2];
const productionOrigin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const origins={hotel:'https://jogjastay-hotel-service.jogjawisata.workers.dev',wisata:'https://jogjawisata-service.vercel.app',transport:'https://jogjatrans-service.jogjawisata.workers.dev'} as const;
const kinds=Object.keys(origins) as ProviderKind[];
export function productionCheckoutAvailable(env:WorkerEnv,origin:string){return productionReleaseReady(env,origin)&&productionPrerequisitesConfigured(env,origin)&&env.BOOKING_ENABLED==='true'&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'}
const noStore={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const keyOk=(v:string)=>/^[A-Za-z0-9_-]{16,100}$/.test(v);
const tokenOk=(v:string)=>/^[a-f0-9]{64}$/.test(v);
const orderOk=(v:string)=>/^JT-[a-f0-9]{32}$/.test(v);
function require(v:unknown,code:string,status=409){if(!v)throw new JournalError(code,status)}
/** Server-internal candidate. Release policy is a trusted code dependency, never request data.
 * Do not mount this factory itself in any public route. */
export function createProductionExecutorCandidate(inputEnv:WorkerEnv,fetcher:Fetcher,reviewedRelease:(env:WorkerEnv,origin:string)=>boolean,clock=Date.now){
 const env={...inputEnv};
 const journal=createInteropJournal(env.DB,{now:clock});
 function enabled(){return reviewedRelease(env,productionOrigin)===true&&productionPrerequisitesConfigured(env,productionOrigin)&&env.BOOKING_ENABLED==='true'&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'}
 function authorize(req:Request){
  require(enabled(),'PRODUCTION_RELEASE_NOT_AUTHORIZED',503);
  require(new URL(req.url).origin===productionOrigin&&req.method==='POST'&&req.headers.get('Origin')===productionOrigin,'INVALID_CHECKOUT_ORIGIN',403);
  const key=req.headers.get('X-Checkout-Key')||'',token=req.headers.get('X-Interop-Token')||'';
  require(keyOk(key)&&tokenOk(token),'INVALID_CHECKOUT_CREDENTIALS',403);
  return {key,token};
 }
 const clients=()=>Object.fromEntries(kinds.map(provider=>{const c=createInteropClient({provider,baseUrl:origins[provider],token:(provider==='hotel'?env.HOTEL_PARTNER_TOKEN:provider==='wisata'?env.WISATA_NEW_PARTNER_TOKEN:env.TRANSPORT_PARTNER_TOKEN)!,fetcher,audit:providerAudit(env,provider)});return [provider,{...c,async capabilities(){const cap=await c.capabilities();require(cap.contract==='0.3.0','PROVIDER_CONTRACT03_NOT_READY');return cap}}]})) as Record<ProviderKind,ReturnType<typeof createInteropClient>>;
 const policy=()=>({...createMaterialSelectionPolicy(env,fetcher),requireContract03:true});
 async function recordFor(req:Request,id:string,allowRecover=false){
  const auth=authorize(req);
  require(orderOk(id)||allowRecover&&id==='recover','NOT_FOUND',404);
  const record=await journal.lookupCheckoutByKey(auth.key,auth.token);
  require(id==='recover'||id===record.orderId,'NOT_FOUND',404);
  const intent=record.intent,gross=record.offers.reduce((n,o)=>n+o.totalPrice,0);
  require(intent.executionScope==='production'&&intent.contractVersion==='0.3.0'&&intent.paymentMode==='simulated'&&intent.consent===true&&Number.isSafeInteger(gross)&&gross>=0&&(intent.serviceFee??0)===0&&(intent.source.kind==='package'||intent.source.kind==='plan')&&(intent.source.kind!=='package'||!!intent.packagePricing&&intent.packagePricing.gross===gross&&intent.packagePricing.discount===0&&intent.packagePricing.payable===gross),'PRODUCTION_INTENT_INVALID');
  return {...auth,record};
 }
 async function operatorRecord(req:Request,id:string,method:'GET'|'POST'){
  require(enabled()&&env.INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED==='true','RECOVERY_NOT_AUTHORIZED',403);
  const u=new URL(req.url),secret=env.PRODUCTION_RECOVERY_OPERATOR_TOKEN;
  require(u.origin===productionOrigin&&!u.search&&req.method===method&&!req.headers.has('Origin'),'INVALID_OPERATOR_REQUEST',403);
  const distinct=typeof secret==='string'&&/^[\x21-\x7e]{32,256}$/.test(secret)&&!Object.entries(env).some(([k,v])=>k!=='PRODUCTION_RECOVERY_OPERATOR_TOKEN'&&/TOKEN$/.test(k)&&v===secret);
  const bearer=req.headers.get('Authorization')||'';
  require(distinct&&/^Bearer [\x21-\x7e]{32,256}$/.test(bearer),'OPERATOR_AUTH_REQUIRED',403);
  const [a,b]=await Promise.all([sha256(secret!),sha256(bearer.slice(7))]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  require(diff===0,'OPERATOR_AUTH_REQUIRED',403);
  const token=req.headers.get('X-Interop-Token')||'';
  require(orderOk(id)&&tokenOk(token),'NOT_FOUND',404);
  const record=await journal.loadCheckout(id,token);
  require(record.intent.executionScope==='production'&&record.intent.contractVersion==='0.3.0'&&record.intent.paymentMode==='simulated','NOT_FOUND',404);
  return {record,token};
 }
 async function emptyBody(req:Request){const raw=await req.text();require(!raw.trim()||raw.trim()==='{}','INVALID_ACTION_BODY',400)}
 return Object.freeze({
  // Separate staff credential plus the checkout owner's token. Read-only, no provider call.
  async inspectForOperator(req:Request,id:string){
   const {record}=await operatorRecord(req,id,'GET');
   const lock=await env.DB.prepare('SELECT fence,expires_ms,purpose FROM jt_order_locks WHERE order_id=?').bind(id).first<{fence:number;expires_ms:number|null;purpose:string|null}>();
   return Response.json({orderId:id,lock,observations:await readConfirmObservations(env.DB,id,record.offers.length)},{headers:noStore});
  },
  /** Keep reconciliation server-internal: operator authentication is necessary, not proof of quiescence. */
  async reconcileForOperator(req:Request,id:string,fence:number,verifyQuiescence:(id:string,fence:number)=>Promise<boolean>){
   const {token}=await operatorRecord(req,id,'POST');
   require(Number.isSafeInteger(fence)&&fence>0,'INVALID_RECOVERY_INPUT',400);
   const lock=await env.DB.prepare('SELECT fence,expires_ms FROM jt_order_locks WHERE order_id=?').bind(id).first<{fence:number;expires_ms:number|null}>();
   require(lock?.fence===fence&&typeof lock.expires_ms==='number'&&lock.expires_ms<=clock(),'RECOVERY_NOT_AVAILABLE',409);
   require(await verifyQuiescence(id,fence)===true,'QUIESCENCE_REQUIRED',409);
   return createHoldSaga(journal,clients(),{now:clock,authorizeRecovery:order=>enabled()&&order===id}).reconcile(id,token,fence,true);
  },
  async observe(){
   if(!enabled()||env.INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED!=='true')return;
   return observePendingConfirms(env.DB,clients(),clock,'production');
  },
  async maintain(){
   if(!enabled()||env.INTEROP_CONTRACT03_MAINTENANCE_ENABLED!=='true'||env.INTEROP_CONTRACT03_CANCEL_ENABLED!=='true')return;
   return maintainCheckout(env.DB,clients(),clock,env.INTEROP_LOG_ENABLED==='true','production');
  },
  async preparePackage(req:Request,id:string){
   const auth=authorize(req);require(/^[a-z0-9][a-z0-9-]{0,127}$/.test(id),'NOT_FOUND',404);
   const body=await readJSON(req);require(body?.key===auth.key&&body?.accessToken===auth.token,'INVALID_CHECKOUT_CREDENTIALS',403);
   const r=await prepareSimulatedPackage(env,id,body,fetcher,policy(),undefined,{executionScope:'production'});
   return Response.json(r,{status:r.created?201:200,headers:noStore});
  },
  async preparePlan(req:Request,id:string){
   const auth=authorize(req);const body=await readJSON(req) as PreparedInput;
   require(body?.key===auth.key&&body?.accessToken===auth.token&&body.paymentMode==='simulated'&&Array.isArray(body.approvedItems),'INVALID_CHECKOUT_INPUT',400);
   const r=await createInteropPlanPreparation(env,fetcher,policy(),{allowSimulatedPaymentPreparation:true,executionScope:'production'}).prepare(id,req,body);
   return Response.json(r,{status:r.created?201:200,headers:noStore});
  },
  async action(req:Request,id:string,action:string){
   require(['hold','payment','confirm','pay-and-confirm','fail-payment','status'].includes(action),'NOT_FOUND',404);
   const auth=await recordFor(req,id,action==='status');await emptyBody(req);const record=auth.record;
   if(action==='status'){
    const view=await journal.readJournal(record.orderId,auth.token);
    const snapshot=projectCheckout(view,await readLineCancellations(env.DB,record.orderId,record.offers.length),await readFailureRefunds(env.DB,record.orderId,record.offers.length));
    const ledger=createSimulatedPaymentAdapter(env.DB,(order,op)=>order===record.orderId&&op==='status',clock,()=>null);
    let ledgerState:string='not_created';try{ledgerState=await ledger.status('PAY-'+record.orderId)}catch(e){if(!(e instanceof JournalError&&e.code==='PAYMENT_NOT_FOUND'))throw e}
    const gross=record.offers.reduce((n,o)=>n+o.totalPrice,0),payable=view.selection?.accepted?approvedGross(view):gross;
    return Response.json({...snapshot,ledgerState,pricing:{gross:payable,discount:0,serviceFee:0,payable},source:record.intent.source,observations:await readConfirmObservations(env.DB,record.orderId,record.offers.length)},{headers:noStore});
   }
   const peers=clients();
   // Never fall back to an older contract, even after a prior journal reservation.
   if(action==='hold'){
    const selected=[...new Set(record.offers.map(o=>o.provider))];
    const caps=await Promise.all(selected.map(k=>peers[k].capabilities()));
    require(caps.every(c=>c.contract==='0.3.0'&&c.holds&&c.durableStorage&&c.holdTtlMinutes===15&&c.paymentSupported===true&&c.paymentMode==='simulated'),'PROVIDER_CONTRACT03_NOT_READY');
   }
   const bridge=createSimulatedCheckoutBridge(env.DB,peers,{enabled:true,authorize:order=>enabled()&&order===record.orderId,auditEnabled:env.INTEROP_LOG_ENABLED==='true',now:clock});
   // One explicit payment action: amount remains server-owned. Existing paid or
   // uncertain states must be inspected, never charged or confirmed blindly.
   if(action==='pay-and-confirm'){
    const view=await journal.readJournal(record.orderId,auth.token);
    const row=await env.DB.prepare('SELECT state FROM jt_simulated_payments WHERE order_id=?').bind(record.orderId).first<{state:string}>();
    require(!row||row.state==='unpaid','PAYMENT_ALREADY_PROCESSED');
    require(!view.operations.some(o=>o.operation!=='HOLD'||o.state==='UNKNOWN'||o.state==='IN_FLIGHT'),'PAYMENT_RECONCILIATION_REQUIRED');
    await bridge.createPayment(record.orderId,auth.token);
    return Response.json(await bridge.confirm(record.orderId,auth.token),{headers:noStore});
   }
   const result=await(action==='hold'?bridge.hold(record.orderId,auth.token):action==='payment'?bridge.createPayment(record.orderId,auth.token):action==='confirm'?bridge.confirm(record.orderId,auth.token):bridge.failPayment(record.orderId,auth.token));
   return Response.json(result,{headers:noStore});
  },
  async acceptSelection(req:Request,id:string){
   const auth=await recordFor(req,id),body=await readJSON(req);
   require(body&&Object.keys(body).length===3&&body.consent===true&&Array.isArray(body.excluded)&&Number.isSafeInteger(body.payable),'SELECTION_CONSENT_REQUIRED',400);
   return Response.json(await journal.acceptSelection(id,auth.token,body.excluded,body.payable),{headers:noStore});
  },
  async cancelLine(req:Request,id:string){
   const auth=await recordFor(req,id);require(env.INTEROP_CONTRACT03_CANCEL_ENABLED==='true','CANCEL_NOT_AUTHORIZED',403);
   const body=await readJSON(req);require(body&&Object.keys(body).length===2&&body.consent===true&&Number.isInteger(body.index)&&body.index>=0&&body.index<auth.record.offers.length,'INVALID_CANCEL_SELECTION',400);
   const result=await createLineCancellation(env.DB,clients(),(order,index)=>enabled()&&order===id&&index===body.index,clock,env.INTEROP_LOG_ENABLED==='true').cancel(id,auth.token,body.index);
   return Response.json(result,{status:result.state==='PENDING'||result.state==='VERIFIED'?202:200,headers:noStore});
  }
 });
}
/** Only facade eligible for production route wiring; external I6 gate still closed. */
export function createProductionCheckoutExecutor(env:WorkerEnv,fetcher:Fetcher=(url,init)=>fetch(url,init)){
 return createProductionExecutorCandidate(env,fetcher,productionReleaseReady);
}
