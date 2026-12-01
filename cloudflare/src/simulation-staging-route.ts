/** Operator-only staging routes. Default off; never configure against production.
 * Pinned staging provider origins are the same as the event-feed staging contract.
 * External owner approval, isolated D1 and I6 evidence remain deployment prerequisites.
 */
import type {WorkerEnv,ProviderKind} from './types.ts';
import {createInteropClient} from './interop.ts';
import {providerAudit} from './interop-log.ts';
import {createSimulatedCheckoutBridge} from './simulated-checkout-bridge.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import {projectCheckout} from './interop-gateway.ts';
import {createSimulatedPaymentAdapter} from './payment-adapter.ts';
import {sha256,fail,readJSON} from './core.ts';
import {prepareSimulatedPackage} from './interop-package-preparation.ts';
import {wisataToken} from './provider-credentials.ts';
import {checkout03Enabled} from './contract03-checkout.ts';
import {approvedGross} from './contract03-selection.ts';
import {createLineCancellation,readLineCancellations} from './contract03-line-cancellation.ts';
import {createFailureRefundService,readFailureRefunds} from './contract03-failure-refunds.ts';
import {observePendingConfirms,readConfirmObservations} from './contract03-confirm-observer.ts';
import {createHoldSaga} from './interop-saga.ts';
import {maintainCheckout} from './contract03-maintenance.ts';
const staging={hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev'} as const;
type Config=WorkerEnv&{INTEROP_SIMULATION_EXECUTION_ENABLED?:string;INTEROP_SIMULATION_CUSTOMER_ENABLED?:string;INTEROP_STAGING_APPROVED?:string;INTEROP_STAGING_WORKER_ORIGIN?:string;INTEROP_SIMULATION_OPERATOR_TOKEN?:string;PAYMENT_MODE?:string};
const tokenOk=(v:unknown):v is string=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
function origin(v:string|undefined){try{const u=new URL(v||'');return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:''}catch{return ''}}
export function simulationStagingEnabled(env:Config,workerOrigin:string){
 const configured=origin(env.INTEROP_STAGING_WORKER_ORIGIN);
 return env.INTEROP_SIMULATION_EXECUTION_ENABLED==='true'&&env.INTEROP_STAGING_APPROVED==='true'&&env.PAYMENT_MODE==='simulated'&&env.BOOKING_ENABLED==='false'&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'&&
  !!configured&&configured===workerOrigin&&configured!=='https://jogjatrip-itinerary.azzahraghania110.workers.dev'&&
  origin(env.HOTEL_API_URL)===staging.hotel&&origin(env.WISATA_API_URL)===staging.wisata&&origin(env.TRANSPORT_API_URL)===staging.transport;
}
function stageCredentials(env:Config){
 const credentials={hotel:env.HOTEL_PARTNER_TOKEN,wisata:wisataToken(env),transport:env.TRANSPORT_PARTNER_TOKEN};
 const secrets=Object.values(credentials),operator=env.INTEROP_SIMULATION_OPERATOR_TOKEN;
 if(!tokenOk(operator)||secrets.includes(operator)||[env.WISATA_NEW_PARTNER_TOKEN,env.BOOKING_EVENT_OPERATOR_TOKEN,env.BOOKING_EVENT_HOTEL_TOKEN,env.BOOKING_EVENT_WISATA_TOKEN,env.BOOKING_EVENT_TRANSPORT_TOKEN].includes(operator))fail(403,'Operator tidak diotorisasi');
 if(!secrets.every(tokenOk)||new Set(secrets).size!==3)fail(503,'Kredensial staging belum lengkap');
 return credentials;
}
export function simulationCustomerEnabled(env:Config,workerOrigin:string){
 return env.INTEROP_SIMULATION_CUSTOMER_ENABLED==='true'&&simulationStagingEnabled(env,workerOrigin);
}
async function requireOperator(req:Request,env:Config){
 const workerOrigin=new URL(req.url).origin;
 if(!simulationStagingEnabled(env,workerOrigin)||req.method!=='POST')fail(404,'Endpoint tidak tersedia');
 if(req.headers.has('Origin')&&req.headers.get('Origin')!==workerOrigin)fail(403,'Origin tidak valid');
 const expected=env.INTEROP_SIMULATION_OPERATOR_TOKEN,actual=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!tokenOk(expected)||!tokenOk(actual))fail(403,'Operator tidak diotorisasi');
 const [a,b]=await Promise.all([sha256(expected),sha256(actual)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 if(diff!==0)fail(403,'Operator tidak diotorisasi');
 return stageCredentials(env);
}
export async function handlePackagePreparationStaging(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 await requireOperator(req,env);
 if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))fail(404,'Paket tidak ditemukan');
 const result=await prepareSimulatedPackage(env,id,await readJSON(req),fetcher);
 return Response.json(result,{status:result.created?201:200,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export async function handleSimulationStaging(req:Request,env:Config,orderId:string,action:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(!['hold','payment','confirm','fail-payment'].includes(action))fail(404,'Endpoint tidak tersedia');
 const credentials=await requireOperator(req,env);
 const token=req.headers.get('X-Interop-Token')||'';
 if(!/^JT-[a-f0-9]{32}$/.test(orderId)||!/^[a-f0-9]{64}$/.test(token))fail(404,'Checkout tidak ditemukan');
 // No price, payment state, consent override or provider URL is accepted in the request body.
 const raw=await req.text();if(raw.trim()&&raw.trim()!=='{}')fail(400,'Body simulasi harus kosong');
 return runStagingAction(env,credentials,orderId,token,action,fetcher);
}
function stagingClients(env:Config,credentials:ReturnType<typeof stageCredentials>,fetcher:(url:string,init:RequestInit)=>Promise<Response>){return Object.fromEntries((Object.keys(staging) as ProviderKind[]).map(provider=>[provider,createInteropClient({provider,baseUrl:staging[provider],token:credentials[provider]!,fetcher,audit:providerAudit(env,provider)})]));}
async function runStagingAction(env:Config,credentials:ReturnType<typeof stageCredentials>,orderId:string,token:string,action:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>){
 const record=await createInteropJournal(env.DB).loadCheckout(orderId,token);
 if(record.intent.executionScope==='production')fail(404,'Checkout tidak ditemukan');
 const clients=stagingClients(env,credentials,fetcher);
 const bridge=createSimulatedCheckoutBridge(env.DB,clients,{enabled:true,authorize:id=>id===orderId,auditEnabled:env.INTEROP_LOG_ENABLED==='true'});
 const result=await (action==='hold'?bridge.hold(orderId,token):action==='payment'?bridge.createPayment(orderId,token):action==='fail-payment'?bridge.failPayment(orderId,token):bridge.confirm(orderId,token));
 return Response.json(result,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}

const keyOk=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(v);
const hashOk=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const noStore={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
async function ticketSignature(env:Config,workerOrigin:string,payload:string){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.INTEROP_SIMULATION_OPERATOR_TOKEN!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('JT_STAGE_APPROVAL_V1|'+workerOrigin+'|'+payload));
 return Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,'0')).join('');
}
function constantEqual(a:string,b:string){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
/** Explicit operator authorization for a single checkout key and secret fingerprint.
 * No shared operator credential is ever given to the browser.
 */
export async function issueSimulationApproval(req:Request,env:Config,now=Date.now){
 await requireOperator(req,env);
 const workerOrigin=new URL(req.url).origin;
 if(!simulationCustomerEnabled(env,workerOrigin))fail(404,'Endpoint tidak tersedia');
 const body=await readJSON(req);
 if(!body||Object.keys(body).length!==2||!keyOk(body.key)||!hashOk(body.tokenHash))fail(400,'Referensi persetujuan tidak valid');
 const expires=now()+30*60000,payload=['v1',body.key,body.tokenHash,String(expires)].join('.');
 return Response.json({approval:payload+'.'+await ticketSignature(env,workerOrigin,payload),expiresAt:new Date(expires).toISOString()},{headers:noStore});
}
async function requireCustomer(req:Request,env:Config,now=Date.now){
 const workerOrigin=new URL(req.url).origin;
 if(!simulationCustomerEnabled(env,workerOrigin)||req.method!=='POST')fail(404,'Endpoint tidak tersedia');
 if(req.headers.get('Origin')!==workerOrigin)fail(403,'Origin tidak valid');
 const credentials=stageCredentials(env);
 const token=req.headers.get('X-Interop-Token')||'',key=req.headers.get('X-Checkout-Key')||'',approval=req.headers.get('X-Simulation-Approval')||'';
 const parts=approval.split('.');
 if(!hashOk(token)||!keyOk(key)||parts.length!==5||parts[0]!=='v1'||parts[1]!==key||!hashOk(parts[2])||!/^\d{13}$/.test(parts[3])||!hashOk(parts[4]))fail(403,'Persetujuan staging tidak valid');
 const expiry=Number(parts[3]);
 if(expiry<=now()||expiry>now()+30*60000||!constantEqual(parts[2],await sha256(token)))fail(403,'Persetujuan staging tidak valid atau kedaluwarsa');
 if(!constantEqual(parts[4],await ticketSignature(env,workerOrigin,parts.slice(0,4).join('.'))))fail(403,'Persetujuan staging tidak valid');
 return {credentials,token,key};
}
export async function handleCustomerPackagePreparation(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 const auth=await requireCustomer(req,env);
 if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))fail(404,'Paket tidak ditemukan');
 const body=await readJSON(req);
 if(!body||body.key!==auth.key||body.accessToken!==auth.token)fail(403,'Referensi checkout tidak sesuai persetujuan');
 const result=await prepareSimulatedPackage(env,id,body,fetcher);
 return Response.json(result,{status:result.created?201:200,headers:noStore});
}
export async function handleCustomerSimulation(req:Request,env:Config,orderId:string,action:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 const auth=await requireCustomer(req,env);
 if(!['hold','payment','confirm','status','fail-payment'].includes(action))fail(404,'Endpoint tidak tersedia');
 const raw=await req.text();if(raw.trim()&&raw.trim()!=='{}')fail(400,'Body simulasi harus kosong');
 const journal=createInteropJournal(env.DB),record=await journal.lookupCheckoutByKey(auth.key,auth.token);
 if(record.intent.executionScope==='production'||orderId!=='recover'&&record.orderId!==orderId||orderId==='recover'&&action!=='status'||record.intent.paymentMode!=='simulated')fail(404,'Checkout tidak ditemukan');
 if(action==='status'){
  const view=await journal.readJournal(record.orderId,auth.token),snapshot=projectCheckout(view,record.intent.contractVersion==='0.3.0'?await readLineCancellations(env.DB,record.orderId,record.offers.length):[],record.intent.contractVersion==='0.3.0'?await readFailureRefunds(env.DB,record.orderId,record.offers.length):[]);
  const ledger=createSimulatedPaymentAdapter(env.DB,id=>id===record.orderId,Date.now,record.intent.contractVersion==='0.3.0'?()=>null:undefined);
  let ledgerState='not_created';
  try{ledgerState=await ledger.status('PAY-'+record.orderId)}catch(e){if(!(e instanceof JournalError&&e.code==='PAYMENT_NOT_FOUND'))throw e}
  const gross=record.offers.reduce((n,o)=>n+o.totalPrice,0);
  const serviceFee=record.intent.serviceFee??0;
  const pricing=view.selection?.accepted?{gross:approvedGross(view),discount:0,serviceFee:0,payable:approvedGross(view)}:record.intent.packagePricing??{gross,discount:0,serviceFee,payable:gross+serviceFee};
  return Response.json({...snapshot,ledgerState,pricing,source:record.intent.source},{headers:noStore});
 }
 return runStagingAction(env,auth.credentials,record.orderId,auth.token,action,fetcher);
}

export function cancellationStagingEnabled(env:Config,workerOrigin:string){return env.INTEROP_CONTRACT03_CANCEL_ENABLED==='true'&&checkout03Enabled(env)&&simulationStagingEnabled(env,workerOrigin)}
export async function handleLineCancellation(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(!cancellationStagingEnabled(env,new URL(req.url).origin))fail(404,'Endpoint tidak tersedia');
 const auth=await requireCustomer(req,env);
 const record=await createInteropJournal(env.DB).lookupCheckoutByKey(auth.key,auth.token);
 if(record.intent.executionScope==='production'||record.orderId!==id)fail(404,'Checkout tidak ditemukan');
 const body=await readJSON(req);
 if(!body||Object.keys(body).length!==2||body.consent!==true||!Number.isInteger(body.index)||body.index<0||body.index>=record.offers.length)fail(400,'Pilih satu layanan dan setujui pembatalan');
 try{const result=await createLineCancellation(env.DB,stagingClients(env,auth.credentials,fetcher),(order,index)=>order===id&&index===body.index,Date.now,env.INTEROP_LOG_ENABLED==='true').cancel(id,auth.token,body.index);
 return Response.json(result,{status:result.state==='PENDING'||result.state==='VERIFIED'?202:200,headers:noStore});}catch(e){if(e instanceof JournalError&&e.code==='CANCEL_UNSUPPORTED')return Response.json({error:'CANCEL_UNSUPPORTED'},{status:409,headers:noStore});throw e}
}
// Operator-only GET reconciliation through the existing fenced saga. No retry of CONFIRM.
export async function handleConfirmReconciliation(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(!cancellationStagingEnabled(env,new URL(req.url).origin))fail(404,'Endpoint tidak tersedia');
 const credentials=await requireOperator(req,env),token=req.headers.get('X-Interop-Token')||'';
 const input=await readJSON(req);
 if(!input||Object.keys(input).length!==2||input.quiescenceConfirmed!==true||!Number.isSafeInteger(input.expectedFence)||input.expectedFence<1)fail(400,'Bukti quiescence dan fence operator diperlukan');
 const journal=createInteropJournal(env.DB),checkout=await journal.loadCheckout(id,token);
 if(checkout.intent.executionScope==='production'||checkout.intent.contractVersion!=='0.3.0')fail(409,'Checkout bukan staging 0.3');
 const saga=createHoldSaga(journal,stagingClients(env,credentials,fetcher),{authorizeRecovery:order=>order===id});
 return Response.json(await saga.reconcile(id,token,input.expectedFence,true),{headers:noStore});
}

/** Operator-only refund for a terminal unfulfilled paid line, never for an ambiguous GET. */
export async function handleUnfulfilledRefund(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(!cancellationStagingEnabled(env,new URL(req.url).origin))fail(404,'Endpoint tidak tersedia');
 const credentials=await requireOperator(req,env),token=req.headers.get('X-Interop-Token')||'';
 const body=await readJSON(req);
 if(!body||Object.keys(body).length!==1||!Number.isInteger(body.index)||body.index<0||body.index>8)fail(400,'Pilih indeks layanan');
 const checkout=await createInteropJournal(env.DB).loadCheckout(id,token);
 if(checkout.intent.executionScope==='production')fail(404,'Checkout tidak ditemukan');
 const result=await createFailureRefundService(env.DB,stagingClients(env,credentials,fetcher),(order,index)=>order===id&&index===body.index,Date.now,false,env.INTEROP_LOG_ENABLED==='true').refund(id,token,body.index);
 return Response.json(result,{headers:noStore});
}

/** Cron polls only known, expired-lock CONFIRM records. No new POST or financial mutation. */
export async function observeConfirmStaging(env:Config,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(env.INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED!=='true'||!cancellationStagingEnabled(env,env.INTEROP_STAGING_WORKER_ORIGIN||''))return;
 return observePendingConfirms(env.DB,stagingClients(env,stageCredentials(env),fetcher));
}
/** Operator can inspect current fence and sanitized observations, not credentials. */
export async function handleConfirmObservations(req:Request,env:Config,id:string){
 if(!cancellationStagingEnabled(env,new URL(req.url).origin))fail(404,'Endpoint tidak tersedia');
 await requireOperator(req,env);
 const token=req.headers.get('X-Interop-Token')||'',checkout=await createInteropJournal(env.DB).loadCheckout(id,token);
 if(checkout.intent.executionScope==='production'||checkout.intent.contractVersion!=='0.3.0')fail(409,'Checkout bukan staging 0.3');
 const lock=await env.DB.prepare('SELECT fence,expires_ms,purpose FROM jt_order_locks WHERE order_id=?').bind(id).first<{fence:number;expires_ms:number|null;purpose:string|null}>();
 return Response.json({orderId:id,lock,observations:await readConfirmObservations(env.DB,id,checkout.offers.length)},{headers:noStore});
}

/** Exact customer acceptance of the server-proposed reduced selection, never a new checkout. */
export async function handleSelectionConsent(req:Request,env:Config,id:string){
 if(!checkout03Enabled(env))fail(404,'Endpoint tidak tersedia');
 const auth=await requireCustomer(req,env);
 const journal=createInteropJournal(env.DB),record=await journal.lookupCheckoutByKey(auth.key,auth.token);
 if(record.intent.executionScope==='production'||record.orderId!==id)fail(404,'Checkout tidak ditemukan');
 const body=await readJSON(req);
 if(!body||Object.keys(body).length!==3||body.consent!==true||!Array.isArray(body.excluded)||!Number.isSafeInteger(body.payable))fail(400,'Persetujuan total dan baris yang dilepas diperlukan');
 return Response.json(await journal.acceptSelection(id,auth.token,body.excluded,body.payable),{headers:noStore});
}

/** Only the configured, approved staging Worker may run maintenance. */
export async function maintainCheckoutStaging(env:Config,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(env.INTEROP_CONTRACT03_MAINTENANCE_ENABLED!=='true'||!cancellationStagingEnabled(env,env.INTEROP_STAGING_WORKER_ORIGIN||''))return;
 return maintainCheckout(env.DB,stagingClients(env,stageCredentials(env),fetcher),Date.now,env.INTEROP_LOG_ENABLED==='true');
}
