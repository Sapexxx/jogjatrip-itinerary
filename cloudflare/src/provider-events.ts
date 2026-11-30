/** Candidate notification inbox, NOT an HTTP route or approved shared contract.
 * The receiver is selected by trusted server configuration; event contents
 * never trigger booking, cancellation, payment or inventory mutation.
 */
import type {D1Binding,ProviderKind} from './types.ts';
export type ProviderEvent={version:'candidate-1';eventId:string;provider:ProviderKind;resourceId:string;bookingReference:string;startDate:string;endDate:string;state:'reserved'|'cancelled'|'expired'|'rescheduled'|'refunded'|'paid';occurredAt:string};
const fields=['version','eventId','provider','resourceId','bookingReference','startDate','endDate','state','occurredAt'].sort().join(',');
const validId=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
function validDate(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v;}
const utf8=new TextEncoder();
function hex(b:ArrayBuffer){return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');}
export async function verifyProviderEvent(raw:string,signature:string,provider:ProviderKind,secret:string,now=Date.now()):Promise<ProviderEvent>{
 if(!['hotel','transport','wisata'].includes(provider)||typeof raw!=='string'||utf8.encode(raw).length>4096||!/^sha256=[a-f0-9]{64}$/.test(signature)||typeof secret!=='string'||secret.length<32)throw Error('EVENT_REJECTED');
 const key=await crypto.subtle.importKey('raw',utf8.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const sig=Uint8Array.from(signature.slice(7).match(/../g)!,x=>parseInt(x,16));
 if(!await crypto.subtle.verify('HMAC',key,sig,utf8.encode(raw)))throw Error('EVENT_REJECTED');
 const e=JSON.parse(raw);
 if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).sort().join(',')!==fields||e.version!=='candidate-1'||e.provider!==provider||!validId(e.eventId)||!validId(e.resourceId)||!validId(e.bookingReference)||!validDate(e.startDate)||!validDate(e.endDate)||e.endDate<e.startDate||!['reserved','cancelled','expired','rescheduled','refunded','paid'].includes(e.state)||typeof e.occurredAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(e.occurredAt)||!validDate(e.occurredAt.slice(0,10)))throw Error('EVENT_REJECTED');
 const at=Date.parse(e.occurredAt);if(!Number.isFinite(at)||at>now+60000||at<now-7*86400000)throw Error('EVENT_EXPIRED');
 return e as ProviderEvent;
}
/** Deduplicate exact bytes, reject conflicting reuse of provider/event ID.
 * No booking reference, customer data, token or raw body is stored.
 * An accepted event is only a refresh hint; the owner API remains authoritative.
 */
export async function acceptProviderEvent(db:D1Binding,raw:string,signature:string,provider:ProviderKind,secret:string,now=Date.now()){
 const e=await verifyProviderEvent(raw,signature,provider,secret,now);
 const hash=hex(await crypto.subtle.digest('SHA-256',utf8.encode(raw)));
 const r=await db.prepare('INSERT INTO jt_provider_event_inbox(provider,event_id,body_hash,resource_id,occurred_at,received_at) VALUES(?,?,?,?,?,?) ON CONFLICT(provider,event_id) DO NOTHING').bind(e.provider,e.eventId,hash,e.resourceId,e.occurredAt,new Date(now).toISOString()).run();
 const saved=await db.prepare('SELECT body_hash FROM jt_provider_event_inbox WHERE provider=? AND event_id=?').bind(e.provider,e.eventId).first<{body_hash:string}>();
 if(saved?.body_hash!==hash)throw Error('EVENT_ID_CONFLICT');
 return {accepted:true,duplicate:r.meta?.changes!==1,provider:e.provider,resourceId:e.resourceId,refreshRequired:true} as const;
}
