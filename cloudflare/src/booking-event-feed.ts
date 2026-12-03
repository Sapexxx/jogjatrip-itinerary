/** Provider-owned outbox feed, matching the three source-pinned provider branches.
 * GET only to providers; no inventory or reservation mutations. Operator route
 * and schedule are off by default; credentials distinct from booking credentials.
 */
import type {WorkerEnv,ProviderKind,ServiceItem} from './types.ts';
import {sha256} from './core.ts';
import {bestEffortLog,traceContext} from './interop-log.ts';
const kinds=['hotel','transport','wisata'] as const;
const origins={staging:{hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app'},production:{hotel:'https://jogjastay-hotel-service.jogjawisata.workers.dev',transport:'https://jogjatrans-service.jogjawisata.workers.dev',wisata:'https://jogjawisata-service.vercel.app'}} as const;
type Scope=keyof typeof origins;
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
type Event={schemaVersion:'1';eventId:string;sequence:number;provider:ProviderKind;type:'booking.created'|'booking.changed';resourceId:string;quantity:number;visitDate:string;endDate?:string;previousDate?:string;status:string;previousStatus?:string;paymentState?:string;occurredAt:string};
const reservationStates=new Set(['awaiting_payment','reserved','released','expired','cancelled']);
const paymentStates=new Set(['unpaid','paid','failed','refunded','partially_refunded','not_applicable']);
const eventFields=new Set(['schemaVersion','eventId','sequence','provider','type','resourceId','quantity','visitDate','endDate','previousDate','status','previousStatus','paymentState','occurredAt']);
const tokenOk=(v:unknown):v is string=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
function validDate(v:unknown):v is string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
function reject():never{throw Error('INVALID_EVENT_PAGE')}
export function eventScope(env:WorkerEnv):Scope|null{return env.BOOKING_EVENT_ENABLED==='true'&&(env.BOOKING_EVENT_SCOPE==='staging'||env.BOOKING_EVENT_SCOPE==='production')?env.BOOKING_EVENT_SCOPE:null;}
export function cleanEventPage(page:unknown,provider:ProviderKind,after:number){
 if(!kinds.includes(provider)||!Number.isSafeInteger(after)||after<0||!page||typeof page!=='object'||Array.isArray(page))reject();
 const p=page as Record<string,any>;if(Object.keys(p).some(k=>!['events','nextCursor','hasMore'].includes(k))||!Array.isArray(p.events)||p.events.length>50||typeof p.hasMore!=='boolean'||p.hasMore&&!p.events.length)reject();
 let cursor=after;const events:Event[]=[];
 for(const e of p.events){
  if(!e||typeof e!=='object'||Array.isArray(e)||e.schemaVersion!=='1'||Object.keys(e).some(k=>!eventFields.has(k))||!Number.isSafeInteger(e.sequence)||e.sequence<=cursor||e.provider!==provider||e.eventId!==provider+':'+e.sequence||!['booking.created','booking.changed'].includes(e.type)||typeof e.resourceId!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(e.resourceId)||!Number.isSafeInteger(e.quantity)||e.quantity<1||!validDate(e.visitDate)||!reservationStates.has(e.status))reject();
  const clean:Event={schemaVersion:'1',eventId:e.eventId,sequence:e.sequence,provider,type:e.type,resourceId:e.resourceId,quantity:e.quantity,visitDate:e.visitDate,status:e.status,occurredAt:e.occurredAt};
  for(const k of ['endDate','previousDate'] as const){if(e[k]!=null){if(!validDate(e[k]))reject();clean[k]=e[k];}}
  if(clean.endDate&&clean.endDate<clean.visitDate)reject();
  for(const k of ['previousStatus','paymentState'] as const){if(e[k]!=null){if(!(k==='paymentState'?paymentStates:reservationStates).has(e[k]))reject();clean[k]=e[k];}}
  if(typeof e.occurredAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.occurredAt)||!Number.isFinite(Date.parse(e.occurredAt))||new Date(e.occurredAt).toISOString()!==e.occurredAt)reject();
  events.push(clean);cursor=e.sequence;
 }
 if(p.nextCursor!==cursor)reject();
 return {events,nextCursor:cursor,hasMore:p.hasMore as boolean};
}
function configuredOrigin(env:WorkerEnv,scope:Scope,k:ProviderKind){
 const raw=k==='hotel'?env.HOTEL_API_URL:k==='transport'?env.TRANSPORT_API_URL:env.WISATA_API_URL;
 if(!raw)return undefined;
 try{const u=new URL(raw);if(u.origin===origins[scope][k]&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password)return u.origin;}catch{}
 return undefined;
}
const tokenFor=(e:WorkerEnv,k:ProviderKind)=>k==='hotel'?e.BOOKING_EVENT_HOTEL_TOKEN:k==='transport'?e.BOOKING_EVENT_TRANSPORT_TOKEN:e.BOOKING_EVENT_WISATA_TOKEN;
const logTokens=(env:WorkerEnv)=>[env.INTEROP_LOG_READ_TOKEN,env.INTEROP_LOG_HOTEL_TOKEN,env.INTEROP_LOG_TRANSPORT_TOKEN,env.INTEROP_LOG_WISATA_TOKEN];
function configuredToken(env:WorkerEnv,k:ProviderKind){
 const t=tokenFor(env,k);if(!tokenOk(t))return undefined;
 if([env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN,env.BOOKING_EVENT_OPERATOR_TOKEN,...logTokens(env),...kinds.filter(x=>x!==k).map(x=>tokenFor(env,x))].includes(t))return undefined;
 return t;
}
export async function eventOperatorAuthorized(env:WorkerEnv,request:Request){
 const expected=env.BOOKING_EVENT_OPERATOR_TOKEN,actual=request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!tokenOk(expected)||!tokenOk(actual)||[env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN,...logTokens(env),...kinds.map(k=>tokenFor(env,k))].includes(expected))return false;
 const [a,b]=await Promise.all([sha256(expected),sha256(actual)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
async function readPage(url:string,token:string,fetcher:Fetcher,traceparent?:string){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
 try{
  const r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(traceparent?{traceparent}:{})},redirect:'manual',signal:ctrl.signal});
  if(r.status!==200||!r.body||Number(r.headers.get('content-length')||0)>128000)reject();
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128000)reject();text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}
  finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 }finally{clearTimeout(timer);ctrl.abort();}
}
async function cursor(env:WorkerEnv,scope:Scope,k:ProviderKind){return (await env.DB.prepare('SELECT COALESCE(MAX(sequence),0) AS cursor,COUNT(*) AS count FROM jt_booking_event_feed WHERE scope=? AND provider=?').bind(scope,k).first<{cursor:number;count:number}>())??{cursor:0,count:0};}
type SyncRow={failure_count:number;next_attempt_at:string|null};
async function syncRow(env:WorkerEnv,scope:Scope,k:ProviderKind){return env.DB.prepare('SELECT failure_count,next_attempt_at FROM jt_booking_event_sync WHERE scope=? AND provider=?').bind(scope,k).first<SyncRow>();}
async function mark(env:WorkerEnv,scope:Scope,k:ProviderKind,status:'ok'|'disabled'|'unavailable',stamp:string,more=false,previousFailures=0){
 const failures=status==='unavailable'?Math.min(4,previousFailures+1):0;
 const retryAt=failures?new Date(Date.parse(stamp)+Math.min(15,2**failures)*60000).toISOString():null;
 await env.DB.prepare("INSERT INTO jt_booking_event_sync(scope,provider,last_attempt_at,last_success_at,status,has_more,failure_count,next_attempt_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(scope,provider) DO UPDATE SET last_attempt_at=excluded.last_attempt_at,last_success_at=CASE WHEN excluded.status='ok' THEN excluded.last_success_at ELSE jt_booking_event_sync.last_success_at END,status=excluded.status,has_more=excluded.has_more,failure_count=excluded.failure_count,next_attempt_at=excluded.next_attempt_at WHERE excluded.last_attempt_at>=jt_booking_event_sync.last_attempt_at").bind(scope,k,stamp,status==='ok'?stamp:null,status,more?1:0,failures,retryAt).run();
 return retryAt;
}
export async function syncProviderEvents(env:WorkerEnv,provider:ProviderKind,fetcher:Fetcher=fetch,now:()=>number=Date.now){
 const scope=eventScope(env);if(!scope||!kinds.includes(provider))return {status:'disabled' as const};
 const stamp=new Date(now()).toISOString(),token=configuredToken(env,provider),origin=configuredOrigin(env,scope,provider);
 if(!token||!origin||!env.DB.batch){await mark(env,scope,provider,'disabled',stamp);return {status:'disabled' as const};}
 const prior=await syncRow(env,scope,provider),trace=traceContext(null),started=now();
 if(prior?.next_attempt_at&&prior.next_attempt_at>stamp)return {status:'unavailable' as const,retryAt:prior.next_attempt_at,backoff:true};
 try{
  const after=(await cursor(env,scope,provider)).cursor;
  const url=origin+'/api/v1/interop/booking-events?limit=50&after='+after;
  const page=cleanEventPage(await readPage(url,token,fetcher,env.INTEROP_LOG_ENABLED==='true'?trace.traceparent:undefined),provider,after);
  const stored=page.events.length?await env.DB.batch(page.events.map(e=>env.DB.prepare('INSERT INTO jt_booking_event_feed(scope,provider,sequence,resource_id,event_type,visit_date,end_date,payload,received_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(scope,provider,sequence) DO NOTHING').bind(scope,provider,e.sequence,e.resourceId,e.type,e.visitDate,e.endDate??e.visitDate,JSON.stringify(e),stamp))):[];
  await mark(env,scope,provider,'ok',stamp,page.hasMore);
  if(env.INTEROP_LOG_ENABLED==='true'){
   await bestEffortLog(env,{trace_id:trace.traceId,source:'itinerary',target:provider,direction:'outbound',operation:'BOOKING_EVENTS',contract_version:'0.3.0',http_status:200,business_status:'ok',latency_ms:Math.max(0,now()-started),retry_count:prior?.failure_count??0});
   for(let n=0;n<page.events.length;n++){const e=page.events[n],meta=(stored[n] as {meta?:{changes?:number}}|undefined)?.meta;await bestEffortLog(env,{trace_id:trace.traceId,event_id:e.eventId,source:provider,target:'itinerary',direction:'inbound',operation:'EVENT_PROCESS',contract_version:'0.3.0',after_json:{reservationState:e.status,paymentState:e.paymentState,quantity:e.quantity},receiver_action:meta?.changes===1?'stored':meta?.changes===0?'duplicate_ignored':null});}
  }
  return {status:'ok' as const,received:page.events.length,nextCursor:(await cursor(env,scope,provider)).cursor,hasMore:page.hasMore};
 }catch{const retryAt=await mark(env,scope,provider,'unavailable',stamp,false,prior?.failure_count??0);await bestEffortLog(env,{trace_id:trace.traceId,source:'itinerary',target:provider,direction:'outbound',operation:'BOOKING_EVENTS',contract_version:'0.3.0',business_status:'unavailable',latency_ms:Math.max(0,now()-started),retry_count:prior?.failure_count??0,error_code:'INVALID_EVENT_PAGE',receiver_action:'retry_scheduled'});return {status:'unavailable' as const,retryAt};}
}
export async function syncBookingEvents(env:WorkerEnv,fetcher:Fetcher=fetch){const peers=await Promise.all(kinds.map(async k=>{try{return [k,await syncProviderEvents(env,k,fetcher)] as const;}catch{return [k,{status:'unavailable'}] as const;}}));return {peers:Object.fromEntries(peers)};}
/** Keep unrelated Cron tasks intact; booking polling requires explicit scheduled mode. */
export async function syncScheduledBookingEvents(env:WorkerEnv,fetcher:Fetcher=fetch){
 if(!eventScope(env)||env.BOOKING_EVENT_POLL_MODE!=='scheduled')return null;
 return syncBookingEvents(env,fetcher);
}
export async function eventMonitor(env:WorkerEnv){
 const scope=eventScope(env);if(!scope)return {enabled:false,scope:null,peers:{}};
 const peers=await Promise.all(kinds.map(async k=>{const c=await cursor(env,scope,k),row=await env.DB.prepare('SELECT last_attempt_at,last_success_at,status,has_more,failure_count,next_attempt_at FROM jt_booking_event_sync WHERE scope=? AND provider=?').bind(scope,k).first<{last_attempt_at:string;last_success_at:string|null;status:string;has_more:number;failure_count:number;next_attempt_at:string|null}>();return [k,{configured:!!configuredToken(env,k)&&!!configuredOrigin(env,scope,k),cursor:c.cursor,receivedTotal:c.count,status:row?.status??'not_checked',lastAttempt:row?.last_attempt_at??null,lastSuccess:row?.last_success_at??null,hasMore:row?.has_more===1,failureCount:row?.failure_count??0,retryAt:row?.next_attempt_at??null}] as const;}));
 return {enabled:true,scope,peers:Object.fromEntries(peers)};
}
/** Only a hash of relevant cursors; never expose another customer's event.
 * Changed events lack previous resource/end date, so conservatively invalidate
 * every selected item of that provider. Created events use resource+date match.
 */
export async function planEventHint(env:WorkerEnv,activities:readonly {sourceItem?:ServiceItem;orderId?:string}[],savedAt?:string){
 const scope=eventScope(env);if(!scope)return {fingerprint:null,needsRecheck:false};
 const items=activities.filter(a=>a.sourceItem&&!a.orderId).map(a=>a.sourceItem!);
 const marks=await Promise.all(items.map(async i=>{
  const [resource,start,end]=i.type==='hotel'?[i.roomId,i.checkIn,i.checkOut]:i.type==='transport'?[i.vehicleId,i.startDate,i.endDate]:[String(i.destinationId),i.visitDate,i.visitDate];
  const row=await env.DB.prepare("SELECT COALESCE(MAX(sequence),0) AS cursor,MAX(received_at) AS latest FROM jt_booking_event_feed WHERE scope=? AND provider=? AND (event_type='booking.changed' OR (resource_id=? AND visit_date<=? AND end_date>=?))").bind(scope,i.type,resource,end,start).first<{cursor:number;latest:string|null}>();
  return {identity:[i.type,resource,start,end,row?.cursor??0],latest:row?.latest??null};
 }));
 const latest=marks.map(m=>m.latest).filter((x):x is string=>x!==null).sort().at(-1);
 const saved=Date.parse(savedAt??'');
 return {fingerprint:await sha256(JSON.stringify([scope,marks.map(m=>m.identity)])),needsRecheck:!!latest&&(!Number.isFinite(saved)||Date.parse(latest)>saved)};
}
export async function planEventFingerprint(env:WorkerEnv,activities:readonly {sourceItem?:ServiceItem;orderId?:string}[]){return (await planEventHint(env,activities)).fingerprint;}
