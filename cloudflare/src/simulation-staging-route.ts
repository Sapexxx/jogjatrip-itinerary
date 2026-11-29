/** Operator-only staging routes. Default off; never configure against production.
 * Pinned staging provider origins are the same as the event-feed staging contract.
 * External owner approval, isolated D1 and I6 evidence remain deployment prerequisites.
 */
import type {WorkerEnv,ProviderKind} from './types.ts';
import {createInteropClient} from './interop.ts';
import {createSimulatedCheckoutBridge} from './simulated-checkout-bridge.ts';
import {sha256,fail,readJSON} from './core.ts';
import {prepareSimulatedPackage} from './interop-package-preparation.ts';
import {wisataToken} from './provider-credentials.ts';
const staging={hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev'} as const;
type Config=WorkerEnv&{INTEROP_SIMULATION_EXECUTION_ENABLED?:string;INTEROP_STAGING_APPROVED?:string;INTEROP_STAGING_WORKER_ORIGIN?:string;INTEROP_SIMULATION_OPERATOR_TOKEN?:string;PAYMENT_MODE?:string};
const tokenOk=(v:unknown):v is string=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
function origin(v:string|undefined){try{const u=new URL(v||'');return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:''}catch{return ''}}
export function simulationStagingEnabled(env:Config,workerOrigin:string){
 const configured=origin(env.INTEROP_STAGING_WORKER_ORIGIN);
 return env.INTEROP_SIMULATION_EXECUTION_ENABLED==='true'&&env.INTEROP_STAGING_APPROVED==='true'&&env.PAYMENT_MODE==='simulated'&&env.BOOKING_ENABLED==='false'&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'&&
  !!configured&&configured===workerOrigin&&configured!=='https://jogjatrip-itinerary.azzahraghania110.workers.dev'&&
  origin(env.HOTEL_API_URL)===staging.hotel&&origin(env.WISATA_API_URL)===staging.wisata&&origin(env.TRANSPORT_API_URL)===staging.transport;
}
async function requireOperator(req:Request,env:Config){
 const workerOrigin=new URL(req.url).origin;
 if(!simulationStagingEnabled(env,workerOrigin)||req.method!=='POST')fail(404,'Endpoint tidak tersedia');
 if(req.headers.has('Origin')&&req.headers.get('Origin')!==workerOrigin)fail(403,'Origin tidak valid');
 const expected=env.INTEROP_SIMULATION_OPERATOR_TOKEN,actual=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 const credentials={hotel:env.HOTEL_PARTNER_TOKEN,wisata:wisataToken(env),transport:env.TRANSPORT_PARTNER_TOKEN};
 const secrets=Object.values(credentials);
 if(!tokenOk(expected)||!tokenOk(actual)||secrets.includes(expected)||[env.WISATA_NEW_PARTNER_TOKEN,env.BOOKING_EVENT_OPERATOR_TOKEN,env.BOOKING_EVENT_HOTEL_TOKEN,env.BOOKING_EVENT_WISATA_TOKEN,env.BOOKING_EVENT_TRANSPORT_TOKEN].includes(expected))fail(403,'Operator tidak diotorisasi');
 const [a,b]=await Promise.all([sha256(expected),sha256(actual)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 if(diff!==0)fail(403,'Operator tidak diotorisasi');
 if(!secrets.every(tokenOk)||new Set(secrets).size!==3)fail(503,'Kredensial staging belum lengkap');
 return credentials;
}
export async function handlePackagePreparationStaging(req:Request,env:Config,id:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 await requireOperator(req,env);
 if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id))fail(404,'Paket tidak ditemukan');
 const result=await prepareSimulatedPackage(env,id,await readJSON(req),fetcher);
 return Response.json(result,{status:result.created?201:200,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
export async function handleSimulationStaging(req:Request,env:Config,orderId:string,action:string,fetcher:(url:string,init:RequestInit)=>Promise<Response>=(url,init)=>fetch(url,init)){
 if(!['hold','payment','confirm'].includes(action))fail(404,'Endpoint tidak tersedia');
 const credentials=await requireOperator(req,env);
 const token=req.headers.get('X-Interop-Token')||'';
 if(!/^JT-[a-f0-9]{32}$/.test(orderId)||!/^[a-f0-9]{64}$/.test(token))fail(404,'Checkout tidak ditemukan');
 // No price, payment state, consent override or provider URL is accepted in the request body.
 const raw=await req.text();if(raw.trim()&&raw.trim()!=='{}')fail(400,'Body simulasi harus kosong');
 const clients=Object.fromEntries((Object.keys(staging) as ProviderKind[]).map(provider=>[provider,createInteropClient({provider,baseUrl:staging[provider],token:credentials[provider]!,fetcher})]));
 const bridge=createSimulatedCheckoutBridge(env.DB,clients,{enabled:true,authorize:id=>id===orderId});
 const result=await (action==='hold'?bridge.hold(orderId,token):action==='payment'?bridge.createPayment(orderId,token):bridge.confirm(orderId,token));
 return Response.json(result,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
