/** Local audit log: structured allowlist only. No payload, auth header, or raw URL is persisted. */
import type {D1Binding,WorkerEnv,ProviderKind} from './types.ts';
import {sha256} from './core.ts';
export const correlationPattern=/^(STY|TRN|WIS|TRP)-[A-Za-z0-9-]{4,52}$/;
const tracePattern=/^[a-f0-9]{32}$/,safeId=/^[A-Za-z0-9_.:-]{1,100}$/;
const ops=['CAPABILITIES','OFFERS','HOLD','GET_HOLD','CONFIRM','RELEASE','CANCEL','BOOKING_EVENTS','EVENT_PROCESS','PAYMENT','REFUND','VOUCHER','LOG'] as const;
type Operation=typeof ops[number];type System=ProviderKind|'itinerary';
const systems=['hotel','transport','wisata','itinerary'];
const states={orderStatus:['draft','awaiting_payment','paid','partially_fulfilled','cancelled','pending_confirmation'],reservationState:['awaiting_payment','reserved','released','expired','cancelled'],paymentState:['unpaid','paid','failed','refunded','partially_refunded','not_applicable'],settlementState:['allocated','reversed'],cancellationState:['none','requested','done','rejected'],refundState:['none','pending','done'],syncState:['current','lagging','failed']};
const errorCodes=new Set(['UPSTREAM_TIMEOUT','UPSTREAM_UNREACHABLE','UPSTREAM_HTTP_ERROR','INVALID_PROVIDER_RESPONSE','UNAUTHORIZED','NOT_AVAILABLE','HOLD_EXPIRED','HOLD_RELEASED','ALREADY_CONFIRMED','HOLD_NOT_ACTIVE','CANCEL_NOT_ALLOWED','IDEMPOTENCY_CONFLICT','INTEROP_NOT_CONFIGURED','INVALID_OFFER','INVALID_REQUEST','VALIDATION_ERROR','CONSENT_REQUIRED','INVALID_EVENT_PAGE','LOG_UNAVAILABLE']);
const actions=['stored','duplicate_ignored','marked_recheck','no_match','rejected','retry_scheduled','none'];
const int=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?x:null;
const id=(x:unknown)=>typeof x==='string'&&safeId.test(x)?x:null;
const validTrace=(x:unknown)=>typeof x==='string'&&tracePattern.test(x)&&!/^0+$/.test(x)?x:null;
const correlation=(x:unknown)=>typeof x==='string'&&correlationPattern.test(x)?x:null;
const rand=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
const nonzeroRandom=(n:number)=>{let x=rand(n);while(/^0+$/.test(x))x=rand(n);return x};
export function traceContext(correlationId:string|null,incoming?:string){
 const parts=typeof incoming==='string'?/^00-([a-f0-9]{32})-([a-f0-9]{16})-([a-f0-9]{2})$/.exec(incoming):null;
 const valid=parts&&validTrace(parts[1])&&!/^0+$/.test(parts[2]);
 const traceId=valid?parts[1]:validTrace(correlationId?.slice(4))||nonzeroRandom(16);
 return {traceId,traceparent:'00-'+traceId+'-'+nonzeroRandom(8)+'-'+(valid?parts[3]:'01')};
}
export function cleanState(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Record<string,unknown>,out:Record<string,string|number>={};
 for(const [k,allowed] of Object.entries(states))if(typeof v[k]==='string'&&allowed.includes(v[k] as string))out[k]=v[k] as string;
 for(const k of ['quantity','totalPrice','refundAmount','remaining']){const n=int(v[k]);if(n!==null)out[k]=n}
 return Object.keys(out).length?out:null;
}
type Entry={correlation_id?:string|null;trace_id?:string|null;event_id?:string|null;transaction_id?:string|null;request_id?:string|null;source:System;target:System;direction:'outbound'|'inbound';operation:Operation;contract_version:'0.2.0'|'0.3.0';http_status?:number|null;business_status?:string|null;latency_ms?:number|null;retry_count?:number;error_code?:string|null;before_json?:unknown;after_json?:unknown;receiver_action?:string|null};
export type LogRow=Required<Omit<Entry,'before_json'|'after_json'>>&{log_id:string;before_json:ReturnType<typeof cleanState>;after_json:ReturnType<typeof cleanState>;created_at:string};
const fields=['log_id','correlation_id','trace_id','event_id','transaction_id','request_id','source','target','direction','operation','contract_version','http_status','business_status','latency_ms','retry_count','error_code','before_json','after_json','receiver_action','created_at'] as const;
export const logEnabled=(e:Pick<WorkerEnv,'INTEROP_LOG_ENABLED'>)=>e.INTEROP_LOG_ENABLED==='true';
function safeOpaque(x:unknown){return typeof x==='string'&&/^(?:HOLD|HLD|STY|TRN|WIS|HTL|RT|TR|BK|H|W|T|JT)[-_:][A-Za-z0-9_.:-]{1,80}$/.test(x)?x:null}
function safeRequest(x:unknown){return typeof x==='string'&&/^(STY|TRN|WIS|TRP)-[A-Za-z0-9-]{4,52}-L[1-9]-(HOLD|CONF|REL|CANC|UNFULFILLED)$/.test(x)?x:null}
const business=new Set([...Object.values(states).flat(),'SUCCEEDED','REJECTED','UNKNOWN','IN_FLIGHT','ok','unavailable','disabled','not_checked']);
export async function appendLog(db:D1Binding,e:Entry,now=Date.now){
 if(!systems.includes(e.source)||!systems.includes(e.target)||!ops.includes(e.operation)||!['outbound','inbound'].includes(e.direction)||!['0.2.0','0.3.0'].includes(e.contract_version))throw Error('INVALID_LOG');
 const created=new Date(now()).toISOString();
 const row:LogRow={log_id:String(Date.parse(created)).padStart(13,'0')+'-'+rand(12),correlation_id:correlation(e.correlation_id),trace_id:validTrace(e.trace_id),event_id:typeof e.event_id==='string'&&/^(hotel|transport|wisata):[0-9]{1,16}$/.test(e.event_id)?e.event_id:null,transaction_id:safeOpaque(e.transaction_id),request_id:safeRequest(e.request_id),source:e.source,target:e.target,direction:e.direction,operation:e.operation,contract_version:e.contract_version,http_status:typeof e.http_status==='number'&&Number.isInteger(e.http_status)&&e.http_status>=100&&e.http_status<=599?e.http_status:null,business_status:e.business_status&&business.has(e.business_status)?e.business_status:null,latency_ms:int(e.latency_ms),retry_count:int(e.retry_count)??0,error_code:e.error_code?(errorCodes.has(e.error_code)?e.error_code:'UPSTREAM_HTTP_ERROR'):null,before_json:cleanState(e.before_json),after_json:cleanState(e.after_json),receiver_action:e.receiver_action&&actions.includes(e.receiver_action)?e.receiver_action:null,created_at:created};
 const values=fields.map(k=>k==='before_json'||k==='after_json'?row[k]===null?null:JSON.stringify(row[k]):row[k]);
 await db.prepare('INSERT INTO interop_log('+fields.join(',')+') VALUES('+fields.map(()=>'?').join(',')+')').bind(...values).run();return row;
}
export async function bestEffortLog(env:Pick<WorkerEnv,'DB'|'INTEROP_LOG_ENABLED'>,entry:Entry){if(!logEnabled(env))return;try{await appendLog(env.DB,entry)}catch{/* logging never authorizes or blocks a transaction */}}
export async function purgeInteropLog(env:WorkerEnv,now=Date.now){if(!logEnabled(env))return;try{await env.DB.prepare('DELETE FROM interop_log WHERE created_at<?').bind(new Date(now()-90*86400000).toISOString()).run()}catch{}}
const tokenOk=(x:unknown):x is string=>typeof x==='string'&&/^[\x21-\x7e]{32,256}$/.test(x);
export function logCredential(env:WorkerEnv,token:unknown,other:unknown[]=[]){return tokenOk(token)&&![env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN,env.BOOKING_EVENT_OPERATOR_TOKEN,env.BOOKING_EVENT_HOTEL_TOKEN,env.BOOKING_EVENT_TRANSPORT_TOKEN,env.BOOKING_EVENT_WISATA_TOKEN,(env as WorkerEnv&{INTEROP_SIMULATION_OPERATOR_TOKEN?:string}).INTEROP_SIMULATION_OPERATOR_TOKEN,...other].includes(token)}
export async function logStaffAuthorized(env:WorkerEnv,req:Request){const t=env.INTEROP_LOG_READ_TOKEN,a=req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];const peers=env as WorkerEnv&{INTEROP_LOG_HOTEL_TOKEN?:string;INTEROP_LOG_TRANSPORT_TOKEN?:string;INTEROP_LOG_WISATA_TOKEN?:string};if(!logCredential(env,t,[peers.INTEROP_LOG_HOTEL_TOKEN,peers.INTEROP_LOG_TRANSPORT_TOKEN,peers.INTEROP_LOG_WISATA_TOKEN])||!tokenOk(a))return false;const [x,y]=await Promise.all([sha256(t!),sha256(a)]);let d=0;for(let i=0;i<x.length;i++)d|=x.charCodeAt(i)^y.charCodeAt(i);return d===0}
export type LogPage={logs:LogRow[];nextCursor:string|null;hasMore:boolean};
export function parseLogQuery(u:URL){const c=u.searchParams.get('correlationId'),after=u.searchParams.get('after'),raw=u.searchParams.get('limit')??'1000';if(!correlation(c)||after!==null&&!id(after)||!/^\d{1,4}$/.test(raw)||Number(raw)<1||Number(raw)>1000||[...u.searchParams.keys()].some(k=>!['correlationId','after','limit'].includes(k))||[...new Set(u.searchParams.keys())].some(k=>u.searchParams.getAll(k).length!==1))return null;return {correlationId:c!,after,limit:Number(raw)}}
export async function readLogs(db:D1Binding,q:NonNullable<ReturnType<typeof parseLogQuery>>):Promise<LogPage>{const stmt=db.prepare('SELECT '+fields.join(',')+' FROM interop_log WHERE correlation_id=? AND log_id>? AND created_at>=? ORDER BY log_id LIMIT ?').bind(q.correlationId,q.after??'',new Date(Date.now()-90*86400000).toISOString(),q.limit+1);if(!stmt.all)throw Error('LOG_UNAVAILABLE');const rows=(await stmt.all<Record<string,any>>()).results,logs=rows.slice(0,q.limit).map(r=>({...r,before_json:r.before_json?JSON.parse(r.before_json):null,after_json:r.after_json?JSON.parse(r.after_json):null}) as LogRow);return {logs,nextCursor:logs.at(-1)?.log_id??null,hasMore:rows.length>q.limit}}
function cell(x:unknown){let s=x===null?'':typeof x==='object'?JSON.stringify(x):String(x);if(/^[\s]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function logCSV(rows:LogRow[]){return [fields.join(','),...rows.map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n')+'\r\n'}
export async function handleLog(env:WorkerEnv,req:Request){const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};if(!logEnabled(env)||req.method!=='GET')return new Response(null,{status:404,headers});if(!await logStaffAuthorized(env,req))return new Response(null,{status:403,headers});const q=parseLogQuery(new URL(req.url));if(!q)return new Response(null,{status:400,headers});let p:LogPage;try{p=await readLogs(env.DB,q)}catch{return new Response(null,{status:503,headers})}if(req.headers.get('Accept')?.includes('text/csv'))return new Response(logCSV(p.logs),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','X-Next-Cursor':p.nextCursor??'','X-Has-More':String(p.hasMore)}});return Response.json(p,{headers})}
export type CallContext={correlationId:string|null;traceId:string;traceparent:string;requestId:string|null;holdId:string|null};
export type AuditHook={start:(op:string,key?:string,holdId?:string)=>Promise<CallContext>;finish:(ctx:CallContext,op:string,status:number|null,result:unknown,error:string|null,latency:number,version:'0.2.0'|'0.3.0')=>Promise<void>};
const opMap:Record<string,Operation>={capabilities:'CAPABILITIES',offers:'OFFERS',hold:'HOLD',getHold:'GET_HOLD',confirm:'CONFIRM',release:'RELEASE',cancel:'CANCEL'};
export function providerAudit(env:Pick<WorkerEnv,'DB'|'INTEROP_LOG_ENABLED'>,provider:ProviderKind):AuditHook|undefined{
 if(!logEnabled(env)||!env.DB)return undefined;
 return {async start(_op,key,holdId){let c:string|null=null;const k=safeRequest(key);if(k)c=correlation(k.replace(/-L[1-9]-(HOLD|CONF|REL|CANC|UNFULFILLED)$/,''));
  if(!c&&holdId)try{const r=await env.DB.prepare("SELECT MIN(order_id) AS order_id,COUNT(DISTINCT order_id) AS n FROM jt_interop_operations WHERE provider=? AND hold_id=?").bind(provider,holdId).first<{order_id:string;n:number}>();if(r?.n===1&&/^JT-[a-f0-9]{32}$/.test(r.order_id)){const v=await env.DB.prepare("SELECT json_extract(intent_json,'$.contractVersion') AS version FROM jt_checkout_requests WHERE order_id=?").bind(r.order_id).first<{version:string}>();if(v?.version==='0.3.0')c='TRP-'+r.order_id.slice(3)}}catch{}
  return {correlationId:c,...traceContext(c),requestId:k,holdId:safeOpaque(holdId)}},
 async finish(ctx,op,status,result,error,latency,version){const r=result&&typeof result==='object'?result as Record<string,unknown>:{};await bestEffortLog(env,{correlation_id:ctx.correlationId,trace_id:ctx.traceId,request_id:ctx.requestId,transaction_id:safeOpaque(r.holdId)||ctx.holdId,source:'itinerary',target:provider,direction:'outbound',operation:opMap[op]??'LOG',contract_version:version,http_status:status,business_status:typeof r.reservationState==='string'?r.reservationState:error?'UNKNOWN':null,latency_ms:latency,error_code:error,after_json:result});}};
}
