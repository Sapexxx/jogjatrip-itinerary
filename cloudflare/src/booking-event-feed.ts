/** Provider-owned outbox feed, matching the three source-pinned provider branches.
 * GET only to providers; no inventory or reservation mutations. Operator route
 * and schedule are off by default; credentials distinct from booking credentials.
 */
import type {WorkerEnv,ProviderKind,ServiceItem} from './types.ts';
import {sha256} from './core.ts';
const kinds=['hotel','transport','wisata'] as const;
const origins={staging:{hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app'},production:{hotel:'https://jogjastay-hotel-service.jogjawisata.workers.dev',transport:'https://jogjatrans-service.jogjawisata.workers.dev',wisata:'https://jogjawisata-service.vercel.app'}} as const;
type Scope=keyof typeof origins;
type Fetcher=(url:string,init:RequestInit)=>Promise<Response>;
type Event={eventId:string;sequence:number;provider:ProviderKind;type:'booking.created'|'booking.changed';resourceId:string;quantity:number;visitDate:string;endDate?:string;previousDate?:string;status:string;previousStatus?:string;paymentState?:string;occurredAt:string};
const states=new Set(['recorded','contacted','confirmed','checked_in','checked_out','cancelled','unpaid','paid','refunded','pending','PENDING','PAID','CANCELLED','EXPIRED','REFUNDED','RESCHEDULE_PENDING','PENDING_RESCHEDULE','RESCHEDULED']);
const tokenOk=(v:unknown):v is string=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
function validDate(v:unknown):v is string{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
function reject():never{throw Error('INVALID_EVENT_PAGE')}
export function eventScope(env:WorkerEnv):Scope|null{return env.BOOKING_EVENT_ENABLED==='true'&&(env.BOOKING_EVENT_SCOPE==='staging'||env.BOOKING_EVENT_SCOPE==='production')?env.BOOKING_EVENT_SCOPE:null;}
export function cleanEventPage(page:unknown,provider:ProviderKind,after:number){
 if(!kinds.includes(provider)||!Number.isSafeInteger(after)||after<0||!page||typeof page!=='object'||Array.isArray(page))reject();
 const p=page as Record<string,any>;if(!Array.isArray(p.events)||p.events.length>50||typeof p.hasMore!=='boolean'||p.hasMore&&!p.events.length)reject();
 let cursor=after;const events:Event[]=[];
 for(const e of p.events){
  if(!e||typeof e!=='object'||Array.isArray(e)||!Number.isSafeInteger(e.sequence)||e.sequence<=cursor||e.provider!==provider||e.eventId!==provider+':'+e.sequence||!['booking.created','booking.changed'].includes(e.type)||typeof e.resourceId!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(e.resourceId)||!Number.isSafeInteger(e.quantity)||e.quantity<1||e.quantity>10000||!validDate(e.visitDate)||!states.has(e.status))reject();
  const clean:Event={eventId:e.eventId,sequence:e.sequence,provider,type:e.type,resourceId:e.resourceId,quantity:e.quantity,visitDate:e.visitDate,status:e.status,occurredAt:e.occurredAt};
  for(const k of ['endDate','previousDate'] as const){if(e[k]!=null){if(!validDate(e[k]))reject();clean[k]=e[k];}}
  if(clean.endDate&&clean.endDate<clean.visitDate)reject();
  for(const k of ['previousStatus','paymentState'] as const){if(e[k]!=null){if(!states.has(e[k]))reject();clean[k]=e[k];}}
  if(typeof e.occurredAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(e.occurredAt)||!Number.isFinite(Date.parse(e.occurredAt))||new Date(e.occurredAt).toISOString()!==e.occurredAt)reject();
  events.push(clean);cursor=e.sequence;
 }
 if(p.nextCursor!==cursor)reject();
 return {events,nextCursor:cursor,hasMore:p.hasMore as boolean};
}
const tokenFor=(e:WorkerEnv,k:ProviderKind)=>k==='hotel'?e.BOOKING_EVENT_HOTEL_TOKEN:k==='transport'?e.BOOKING_EVENT_TRANSPORT_TOKEN:e.BOOKING_EVENT_WISATA_TOKEN;
function configuredToken(env:WorkerEnv,k:ProviderKind){
 const t=tokenFor(env,k);if(!tokenOk(t))return undefined;
 if([env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN,env.BOOKING_EVENT_OPERATOR_TOKEN,...kinds.filter(x=>x!==k).map(x=>tokenFor(env,x))].includes(t))return undefined;
 return t;
}
export async function eventOperatorAuthorized(env:WorkerEnv,request:Request){
 const expected=env.BOOKING_EVENT_OPERATOR_TOKEN,actual=request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
 if(!tokenOk(expected)||!tokenOk(actual)||[env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN,...kinds.map(k=>tokenFor(env,k))].includes(expected))return false;
 const [a,b]=await Promise.all([sha256(expected),sha256(actual)]);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
}
async function readPage(url:string,token:string,fetcher:Fetcher){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
 try{
  const r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'manual',signal:ctrl.signal});
  if(r.status!==200||!r.body||Number(r.headers.get('content-length')||0)>128000)reject();
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let text='',size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128000)reject();text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}
  finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 }finally{clearTimeout(timer);ctrl.abort();}
}
async function cursor(env:WorkerEnv,scope:Scope,k:ProviderKind){return (await env.DB.prepare('SELECT COALESCE(MAX(sequence),0) AS cursor,COUNT(*) AS count FROM jt_booking_event_feed WHERE scope=? AND provider=?').bind(scope,k).first<{cursor:number;count:number}>())??{cursor:0,count:0};}
async function mark(env:WorkerEnv,scope:Scope,k:ProviderKind,status:'ok'|'disabled'|'unavailable',stamp:string,more=false){
 await env.DB.prepare("INSERT INTO jt_booking_event_sync(scope,provider,last_attempt_at,last_success_at,status,has_more) VALUES(?,?,?,?,?,?) ON CONFLICT(scope,provider) DO UPDATE SET last_attempt_at=excluded.last_attempt_at,last_success_at=CASE WHEN excluded.status='ok' THEN excluded.last_success_at ELSE jt_booking_event_sync.last_success_at END,status=excluded.status,has_more=excluded.has_more WHERE excluded.last_attempt_at>=jt_booking_event_sync.last_attempt_at").bind(scope,k,stamp,status==='ok'?stamp:null,status,more?1:0).run();
}
export async function syncProviderEvents(env:WorkerEnv,provider:ProviderKind,fetcher:Fetcher=fetch){
 const scope=eventScope(env);if(!scope||!kinds.includes(provider))return {status:'disabled' as const};
 const stamp=new Date().toISOString(),token=configuredToken(env,provider);
 if(!token||!env.DB.batch){await mark(env,scope,provider,'disabled',stamp);return {status:'disabled' as const};}
 try{
  const after=(await cursor(env,scope,provider)).cursor;
  const url=origins[scope][provider]+'/api/v1/interop/booking-events?limit=50&after='+after;
  const page=cleanEventPage(await readPage(url,token,fetcher),provider,after);
  if(page.events.length)await env.DB.batch(page.events.map(e=>env.DB.prepare('INSERT INTO jt_booking_event_feed(scope,provider,sequence,resource_id,event_type,visit_date,end_date,payload,received_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(scope,provider,sequence) DO NOTHING').bind(scope,provider,e.sequence,e.resourceId,e.type,e.visitDate,e.endDate??e.visitDate,JSON.stringify(e),stamp)));
  await mark(env,scope,provider,'ok',stamp,page.hasMore);
  return {status:'ok' as const,received:page.events.length,nextCursor:(await cursor(env,scope,provider)).cursor,hasMore:page.hasMore};
 }catch{await mark(env,scope,provider,'unavailable',stamp);return {status:'unavailable' as const};}
}
export async function syncBookingEvents(env:WorkerEnv,fetcher:Fetcher=fetch){const peers=await Promise.all(kinds.map(async k=>{try{return [k,await syncProviderEvents(env,k,fetcher)] as const;}catch{return [k,{status:'unavailable'}] as const;}}));return {peers:Object.fromEntries(peers)};}
export async function eventMonitor(env:WorkerEnv){
 const scope=eventScope(env);if(!scope)return {enabled:false,scope:null,peers:{}};
 const peers=await Promise.all(kinds.map(async k=>{const c=await cursor(env,scope,k),row=await env.DB.prepare('SELECT last_attempt_at,last_success_at,status,has_more FROM jt_booking_event_sync WHERE scope=? AND provider=?').bind(scope,k).first<{last_attempt_at:string;last_success_at:string|null;status:string;has_more:number}>();return [k,{configured:!!configuredToken(env,k),cursor:c.cursor,receivedTotal:c.count,status:row?.status??'not_checked',lastAttempt:row?.last_attempt_at??null,lastSuccess:row?.last_success_at??null,hasMore:row?.has_more===1}] as const;}));
 return {enabled:true,scope,peers:Object.fromEntries(peers)};
}
/** Only a hash of relevant cursors; never expose another customer's event.
 * Changed events lack previous resource/end date, so conservatively invalidate
 * every selected item of that provider. Created events use resource+date match.
 */
export async function planEventFingerprint(env:WorkerEnv,activities:readonly {sourceItem?:ServiceItem;orderId?:string}[]){
 const scope=eventScope(env);if(!scope)return null;
 const items=activities.filter(a=>a.sourceItem&&!a.orderId).map(a=>a.sourceItem!);
 const marks=await Promise.all(items.map(async i=>{
  const [resource,start,end]=i.type==='hotel'?[i.roomId,i.checkIn,i.checkOut]:i.type==='transport'?[i.vehicleId,i.startDate,i.endDate]:[String(i.destinationId),i.visitDate,i.visitDate];
  const row=await env.DB.prepare("SELECT COALESCE(MAX(sequence),0) AS cursor FROM jt_booking_event_feed WHERE scope=? AND provider=? AND (event_type='booking.changed' OR (resource_id=? AND visit_date<=? AND end_date>=?))").bind(scope,i.type,resource,end,start).first<{cursor:number}>();
  return [i.type,resource,start,end,row?.cursor??0];
 }));
 return sha256(JSON.stringify([scope,marks]));
}
