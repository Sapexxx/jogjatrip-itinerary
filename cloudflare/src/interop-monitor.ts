/** Four-system read-only monitor. Peer staff credentials stay in this Worker. */
import type {WorkerEnv,ProviderKind} from './types.ts';
import {correlationPattern,cleanState,logCredential,logStaffAuthorized,logEnabled,readLogs} from './interop-log.ts';
import type {LogRow,LogPage} from './interop-log.ts';
import {eventMonitor,eventScope} from './booking-event-feed.ts';
const systems=['itinerary','hotel','transport','wisata'] as const;
type System=typeof systems[number];type Scope='staging'|'production';
const origins={staging:{itinerary:'https://jogjatrip-phase3-staging.azzahraghania110.workers.dev',hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app'},production:{itinerary:'https://jogjatrip-itinerary.azzahraghania110.workers.dev',hotel:'https://jogjastay-hotel-service.jogjawisata.workers.dev',transport:'https://jogjatrans-service.jogjawisata.workers.dev',wisata:'https://jogjawisata-service.vercel.app'}} as const;
const fields=['log_id','correlation_id','trace_id','event_id','transaction_id','request_id','source','target','direction','operation','contract_version','http_status','business_status','latency_ms','retry_count','error_code','before_json','after_json','receiver_action','created_at'];
const ops=['CAPABILITIES','OFFERS','HOLD','GET_HOLD','CONFIRM','RELEASE','CANCEL','BOOKING_EVENTS','EVENT_PROCESS','PAYMENT','REFUND','VOUCHER','LOG'];
const actions=['stored','duplicate_ignored','marked_recheck','no_match','rejected','retry_scheduled','none'];
const statuses=new Set(['draft','awaiting_payment','paid','partially_fulfilled','cancelled','pending_confirmation','reserved','released','expired','unpaid','failed','refunded','partially_refunded','not_applicable','allocated','reversed','none','requested','done','rejected','pending','current','lagging','SUCCEEDED','REJECTED','UNKNOWN','IN_FLIGHT','ok','unavailable','disabled','not_checked']);
const errors=new Set(['UPSTREAM_TIMEOUT','UPSTREAM_UNREACHABLE','UPSTREAM_HTTP_ERROR','INVALID_PROVIDER_RESPONSE','UNAUTHORIZED','NOT_AVAILABLE','HOLD_EXPIRED','HOLD_RELEASED','ALREADY_CONFIRMED','HOLD_NOT_ACTIVE','CANCEL_NOT_ALLOWED','IDEMPOTENCY_CONFLICT','INTEROP_NOT_CONFIGURED','INVALID_OFFER','INVALID_REQUEST','VALIDATION_ERROR','CONSENT_REQUIRED','INVALID_EVENT_PAGE','LOG_UNAVAILABLE']);
const safe=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(v);
const timestamp=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const nonnegative=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const nullable=(v:unknown,check:(x:unknown)=>boolean)=>v===null||check(v);
const fail=()=>{throw Error('INVALID_LOG_PAGE')};
export function parsePeerPage(input:unknown,correlationId:string,after:string|null,limit:number,recorder?:System):LogPage{
 if(!input||typeof input!=='object'||Array.isArray(input))fail();
 const p=input as Record<string,any>;if(Object.keys(p).length!==3||!Array.isArray(p.logs)||p.logs.length>limit||typeof p.hasMore!=='boolean'||p.hasMore&&!p.logs.length||!nullable(p.nextCursor,safe))fail();
 let last=after??'';const logs:LogRow[]=[];
 for(const r of p.logs){
  if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==fields.length||fields.some(k=>!Object.hasOwn(r,k))||!safe(r.log_id)||r.log_id<=last||r.correlation_id!==correlationId||!nullable(r.trace_id,x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)&&!/^0+$/.test(x))||!nullable(r.event_id,safe)||!nullable(r.transaction_id,safe)||!nullable(r.request_id,x=>typeof x==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(x))||!systems.includes(r.source)||!systems.includes(r.target)||!['outbound','inbound'].includes(r.direction)||!ops.includes(r.operation)||!['0.2.0','0.3.0'].includes(r.contract_version)||!nullable(r.http_status,x=>nonnegative(x)&&Number(x)>=100&&Number(x)<=599)||!nullable(r.business_status,x=>typeof x==='string'&&/^[A-Za-z0-9_]{1,60}$/.test(x))||!nullable(r.latency_ms,nonnegative)||!nonnegative(r.retry_count)||!nullable(r.error_code,x=>typeof x==='string'&&/^[A-Z0-9_]{1,60}$/.test(x))||!nullable(r.receiver_action,x=>typeof x==='string'&&actions.includes(x))||!timestamp(r.created_at))fail();
  if(recorder&&(r.direction==='outbound'?r.source:r.target)!==recorder)fail();
  for(const k of ['before_json','after_json']){if(r[k]!==null&&(typeof r[k]!=='object'||Array.isArray(r[k])||Object.keys(r[k]).some(key=>!Object.hasOwn(cleanState(r[k])??{},key))))fail()}
  // Never forward arbitrary provider messages, unknown business/error codes or arbitrary state objects.
  logs.push({...r,transaction_id:typeof r.transaction_id==='string'&&/^(?:HOLD|HLD|STY|TRN|WIS|HTL|RT|TR|BK|H|W|T|JT)[-_:][A-Za-z0-9_.:-]{1,80}$/.test(r.transaction_id)?r.transaction_id:null,event_id:typeof r.event_id==='string'&&/^(hotel|transport|wisata):[0-9]{1,16}$/.test(r.event_id)?r.event_id:null,request_id:typeof r.request_id==='string'&&r.request_id.startsWith(correlationId+'-L')&&/-L[1-9]-(HOLD|CONF|REL|CANC|UNFULFILLED)$/.test(r.request_id)&&r.request_id.replace(/-L[1-9]-(HOLD|CONF|REL|CANC|UNFULFILLED)$/,'')===correlationId?r.request_id:null,business_status:statuses.has(r.business_status)?r.business_status:null,error_code:r.error_code===null?null:errors.has(r.error_code)?r.error_code:'UPSTREAM_HTTP_ERROR',before_json:cleanState(r.before_json),after_json:cleanState(r.after_json)} as LogRow);last=r.log_id;
 }
 if(p.nextCursor!==(logs.at(-1)?.log_id??null))fail();
 return {logs,nextCursor:p.nextCursor,hasMore:p.hasMore};
}
export function monitorScope(env:WorkerEnv,origin:string):Scope|null{
 const scope=env.BOOKING_EVENT_SCOPE;
 return env.INTEROP_MONITOR_ENABLED==='true'&&logEnabled(env)&&(scope==='staging'||scope==='production')&&origins[scope].itinerary===origin?scope:null;
}
const peerToken=(e:WorkerEnv,k:ProviderKind)=>k==='hotel'?e.INTEROP_LOG_HOTEL_TOKEN:k==='transport'?e.INTEROP_LOG_TRANSPORT_TOKEN:e.INTEROP_LOG_WISATA_TOKEN;
const peerUrl=(e:WorkerEnv,k:ProviderKind)=>k==='hotel'?e.HOTEL_API_URL:k==='transport'?e.TRANSPORT_API_URL:e.WISATA_API_URL;
const peerKinds=['hotel','transport','wisata'] as const;
function configured(env:WorkerEnv,scope:Scope,k:ProviderKind){
 const t=peerToken(env,k);if(!logCredential(env,t,[env.INTEROP_LOG_READ_TOKEN,...peerKinds.filter(x=>x!==k).map(x=>peerToken(env,x))]))return null;
 try{const u=new URL(peerUrl(env,k)||'');if(u.origin!==origins[scope][k]||u.pathname!=='/'||u.search||u.hash||u.username||u.password)return null;return {origin:u.origin,token:t!}}catch{return null}
}
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
async function fetchPage(origin:string,token:string,q:URLSearchParams,fetcher:Fetcher){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),8000);
 try{
  const r=await fetcher(origin+'/api/v1/interop/log?'+q.toString(),{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'manual',signal:ctrl.signal,cache:'no-store'});
  if(r.status!==200||!r.body||Number(r.headers.get('content-length')||0)>1024000)throw Error('PEER_UNAVAILABLE');
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024000)throw Error('PEER_OVERSIZE');text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}
  finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
 }finally{clearTimeout(timeout);ctrl.abort()}
}
/** Correlation evidence coverage is not a business outcome or interoperability acceptance. */
type PeerEvidence={status:string;logs:LogRow[];hasMore:boolean};
export function summarizeMonitorEvidence(peers:Record<string,PeerEvidence>){
 const checked=systems.filter(k=>peers[k]?.status==='ok');
 const unavailable=systems.filter(k=>peers[k]?.status==='unavailable');
 const notConfigured=systems.filter(k=>peers[k]?.status==='not_configured');
 const notChecked=systems.filter(k=>!peers[k]);
 const pagesPending=checked.filter(k=>peers[k].hasMore===true);
 const noMatchingLogs=checked.filter(k=>peers[k].logs.length===0);
 const logs=checked.flatMap(k=>peers[k].logs);
 const traces=new Set(logs.map(x=>x.trace_id).filter((x):x is string=>typeof x==='string'));
 const coverage=unavailable.length||notConfigured.length||notChecked.length||pagesPending.length?'partial':logs.length?'all_pages_read':'no_matching_logs';
 return {coverage,systemsRead:checked.length,systemsWithLogs:checked.filter(k=>peers[k].logs.length>0).length,rowsRead:logs.length,
  noMatchingLogs,unavailable,notConfigured,notChecked,pagesPending,
  observedErrors:logs.filter(x=>x.error_code!==null||(x.http_status!==null&&x.http_status>=400)).length,
  traceContinuity:traces.size===0?'unobserved':traces.size===1?'one_trace':'multiple_traces',acceptanceVerified:false};
}
/** Derived local receipt health, not provider inventory or end-to-end proof. */
export function receiptSyncState(peer:{configured?:boolean;status?:string;lastSuccess?:string|null;hasMore?:boolean},now=Date.now()){
 if(!peer.configured)return 'not_configured';
 if(peer.status==='unavailable')return 'failed';
 if(peer.status!=='ok'||!peer.lastSuccess||!timestamp(peer.lastSuccess))return 'not_checked';
 const age=now-Date.parse(peer.lastSuccess);if(age<0)return 'not_checked';
 return peer.hasMore||age>5*60000?'lagging':'current';
}
async function eventHistory(env:WorkerEnv,scope:Scope){
 if(!eventScope(env))return {enabled:false,peers:{},events:[]};
 const m=await eventMonitor(env),events=[];
 for(const k of peerKinds){
  const stmt=env.DB.prepare('SELECT sequence,received_at,payload FROM jt_booking_event_feed WHERE scope=? AND provider=? ORDER BY sequence DESC LIMIT 20').bind(scope,k);
  if(!stmt.all)continue;
  for(const row of (await stmt.all<{sequence:number;received_at:string;payload:string}>()).results)try{const e=JSON.parse(row.payload);if(e.eventId!==k+':'+row.sequence||!timestamp(e.occurredAt)||!timestamp(row.received_at))continue;events.push({eventId:e.eventId,provider:k,occurredAt:e.occurredAt,receivedAt:row.received_at,...(cleanState({reservationState:e.status,paymentState:e.paymentState})??{})})}catch{}
 }
 return {...m,peers:Object.fromEntries(Object.entries(m.peers).map(([k,v])=>[k,{...v,syncState:receiptSyncState(v)}])),events:events.sort((a,b)=>b.receivedAt.localeCompare(a.receivedAt))};
}
export async function handleInteropMonitor(env:WorkerEnv,req:Request,fetcher:Fetcher=(u,i)=>fetch(u,i)){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'},u=new URL(req.url),scope=monitorScope(env,u.origin);
 if(!scope||req.method!=='GET')return new Response(null,{status:404,headers});
 if(!await logStaffAuthorized(env,req)||peerKinds.some(k=>peerToken(env,k)===env.INTEROP_LOG_READ_TOKEN))return new Response(null,{status:403,headers});
 const c=u.searchParams.get('correlationId'),system=u.searchParams.get('system')??'all',after=u.searchParams.get('after'),limit=100;
 if(!c||!correlationPattern.test(c)||!['all',...systems].includes(system)||after!==null&&(!safe(after)||system==='all')||[...u.searchParams.keys()].some(k=>!['correlationId','system','after'].includes(k))||[...new Set(u.searchParams.keys())].some(k=>u.searchParams.getAll(k).length!==1))return new Response(null,{status:400,headers});
 const selected=systems.filter(k=>system==='all'||k===system);
 const peers=Object.fromEntries(await Promise.all(selected.map(async k=>{
  try{
   if(k==='itinerary')return [k,{status:'ok',...parsePeerPage(await readLogs(env.DB,{correlationId:c,after,limit}),c,after,limit,k)}];
   const cfg=configured(env,scope,k);if(!cfg)return [k,{status:'not_configured',logs:[],nextCursor:null,hasMore:false}];
   const q=new URLSearchParams({correlationId:c,limit:String(limit)});if(after)q.set('after',after);
   return [k,{status:'ok',...parsePeerPage(await fetchPage(cfg.origin,cfg.token,q,fetcher),c,after,limit,k)}];
  }catch{return [k,{status:'unavailable',logs:[],nextCursor:null,hasMore:false}]}
 })));
 let sync:unknown=null;if(system==='all')try{sync=await eventHistory(env,scope)}catch{sync={enabled:false,peers:{},events:[],error:'SYNC_READ_UNAVAILABLE'}}
 return Response.json({scope,correlationId:c,peers,sync,...(system==='all'?{evidence:summarizeMonitorEvidence(peers as Record<string,PeerEvidence>)}:{})},{headers});
}
