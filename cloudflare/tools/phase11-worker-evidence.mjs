/** Bounded operator-run collector. CI uses injected fixtures only. No deployment or provider writes. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parsePeerPage} from '../src/interop-monitor.ts';
export const ORIGIN='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
export const providers=['hotel','transport','wisata'];
const systems=['itinerary',...providers];
const corr=/^(STY|TRN|WIS|TRP)-[A-Za-z0-9-]{4,52}$/;
const utc=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const count=v=>Number.isSafeInteger(v)&&v>=0;
const safeToken=v=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
const exact=(x,keys)=>assert.ok(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|'),'Unexpected input shape');
const fail=()=>{throw Error('Evidence verification failed; stop and reconcile. No automatic retry.');};
export function checkWindow(a,kind,now=Date.now()){
 exact(a,['scope','purpose','startUtc','endUtc','approvalUrl','workerVersion','pollMode','snapshot','correlationId']);
 assert.equal(a.scope,'staging');assert.equal(a.purpose,kind);
 assert.equal(a.pollMode,'manual');assert.match(a.workerVersion??'',/^[a-f0-9-]{36}$/);
 assert.ok(/^https:\/\/[^\s?#]+$/.test(a.approvalUrl??''),'Owner/PM approval evidence reference required');
 assert.ok(utc(a.startUtc)&&utc(a.endUtc));
 const start=Date.parse(a.startUtc),end=Date.parse(a.endUtc);
 assert.ok(start<=now&&end-now>=30000&&end-start<=86400000,'Approved window is not active or insufficient time remains');
 if(kind==='sync'){
  exact(a.snapshot,providers);
  for(const p of providers){exact(a.snapshot[p],['count','cursor']);assert.ok(count(a.snapshot[p].count)&&count(a.snapshot[p].cursor));assert.ok(a.snapshot[p].count>0&&a.snapshot[p].cursor>=1000000000001);}
  assert.equal(a.correlationId,null);
 }else{assert.equal(a.snapshot,null);assert.match(a.correlationId??'',corr);}
 return end;
}
function client(a,kind,token,fetcher,clock){
 assert.ok(safeToken(token),'Dedicated credential required');
 return async (suffix,method='GET',auth=true,expected=200)=>{
  checkWindow(a,kind,clock());
  assert.ok(suffix.startsWith('/api/')&&!suffix.includes('://'));
  assert.ok(method==='GET'||kind==='sync'&&method==='POST'&&suffix==='/api/interop/events/sync');
  const r=await fetcher(ORIGIN+suffix,{method,redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(auth?{Authorization:'Bearer '+token}:{}),...(method==='POST'?{Origin:ORIGIN}:{})},signal:AbortSignal.timeout(15000)});
  if(r.status!==expected)fail();
  if(expected!==200){await r.body?.cancel();return null;}
  const reader=r.body?.getReader();if(!reader)fail();
  const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,body='';
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4*1024*1024)fail();body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(body.includes(token))fail();
  return JSON.parse(body);
 };
}
function verifyHealth(h,kind){
 assert.equal(h.service,'JogjaTrip');assert.equal(h.status,'ok');
 for(const k of ['bookingEnabled','productionReleaseReady','productionCheckoutEnabled','productionPrerequisitesConfigured','simulationCustomerEnabled','phase4DemoEnabled','contract03PricingEnabled','contract03CheckoutEnabled','contract03CancelEnabled','interopPreparationEnabled','simulatedPaymentPreparationEnabled','singleServiceBuilderEnabled'])assert.equal(h[k],false,k);
 assert.equal(h.bookingEventFeedEnabled,kind==='sync');
 assert.equal(h.interopMonitorEnabled,kind==='monitor');
}
function snapshot(m){
 assert.equal(m.enabled,true);assert.equal(m.scope,'staging');exact(m.peers,providers);
 return Object.fromEntries(providers.map(p=>{
  const x=m.peers[p];assert.equal(x.configured,true);assert.ok(count(x.cursor)&&count(x.receivedTotal)&&count(x.failureCount)&&typeof x.hasMore==='boolean');
  assert.ok(['ok','not_checked'].includes(x.status));assert.equal(x.failureCount,0);
  return [p,{cursor:x.cursor,count:x.receivedTotal,hasMore:x.hasMore,status:x.status}];
 }));
}
export async function collectSync({approval,token,fetcher=fetch,clock=Date.now,fixture=false}){
 const request=client(approval,'sync',token,fetcher,clock);
 await request('/api/interop/events/monitor','GET',false,403);
 verifyHealth(await request('/api/health','GET',false),'sync');
 const baseline=snapshot(await request('/api/interop/events/monitor'));
 for(const p of providers){assert.ok(baseline[p].count<=approval.snapshot[p].count&&baseline[p].cursor<=approval.snapshot[p].cursor);}
 const rounds=[];let prev=baseline,matched=false;
 const matches=x=>providers.every(p=>x[p].status==='ok'&&!x[p].hasMore&&x[p].cursor===approval.snapshot[p].cursor&&x[p].count===approval.snapshot[p].count);
 for(let i=0;i<20;i++){
  const raw=await request('/api/interop/events/sync','POST');exact(raw.peers,providers);
  for(const p of providers){const v=raw.peers[p];assert.equal(v.status,'ok');assert.ok(count(v.received)&&v.received<=50&&count(v.nextCursor)&&typeof v.hasMore==='boolean');}
  const next=snapshot(await request('/api/interop/events/monitor'));
  for(const p of providers){const x=next[p],y=prev[p],v=raw.peers[p];assert.equal(x.cursor,v.nextCursor);assert.equal(x.hasMore,v.hasMore);assert.ok(x.count>=y.count&&x.cursor>=y.cursor&&x.count<=approval.snapshot[p].count&&x.cursor<=approval.snapshot[p].cursor);assert.equal(x.count-y.count,v.received);}
  rounds.push(next);prev=next;if(matches(next)){matched=true;break;}
  if(providers.every(p=>!next[p].hasMore))fail();
 }
 assert.ok(matched,'Bounded pagination did not reach the approved snapshot');
 const replay=await request('/api/interop/events/sync','POST');exact(replay.peers,providers);
 for(const p of providers){assert.equal(replay.peers[p].status,'ok');assert.equal(replay.peers[p].received,0);assert.equal(replay.peers[p].nextCursor,prev[p].cursor);assert.equal(replay.peers[p].hasMore,false);}
 const end=snapshot(await request('/api/interop/events/monitor'));assert.deepEqual(end,prev);
 return {kind:fixture?'FIXTURE_SYNC_CHECK':'WORKER_SYNC_COLLECTION_REVIEW_REQUIRED',scope:'staging',at:new Date(clock()).toISOString(),approvedVersion:approval.workerVersion,baseline,rounds,end,replayStable:true,acceptanceVerified:false,release:'NO_GO'};
}
export async function collectMonitor({approval,token,fetcher=fetch,clock=Date.now,fixture=false}){
 const request=client(approval,'monitor',token,fetcher,clock),q='/api/v1/interop/monitor?correlationId='+encodeURIComponent(approval.correlationId);
 await request(q+'&system=all','GET',false,403);
 verifyHealth(await request('/api/health','GET',false),'monitor');
 const initial=await request(q+'&system=all');assert.equal(initial.scope,'staging');assert.equal(initial.correlationId,approval.correlationId);exact(initial.peers,systems);
 const summaries={};const traces=new Set();
 for(const s of systems){
  let p=initial.peers[s],after=null,pages=0,rows=0,errors=0;
  for(;;){
   assert.equal(p.status,'ok');const clean=parsePeerPage({logs:p.logs,nextCursor:p.nextCursor,hasMore:p.hasMore},approval.correlationId,after,100,s);
   pages++;rows+=clean.logs.length;
   for(const l of clean.logs){if(l.trace_id)traces.add(l.trace_id);if(l.error_code||l.http_status>=400)errors++;}
   if(!clean.hasMore)break;
   assert.ok(pages<20,'Bounded monitor pagination exceeded');after=clean.nextCursor;
   const n=await request(q+'&system='+s+'&after='+encodeURIComponent(after));assert.equal(n.scope,'staging');assert.equal(n.correlationId,approval.correlationId);exact(n.peers,[s]);p=n.peers[s];
  }
  summaries[s]={pages,rows,errors};
 }
 assert.ok(systems.every(s=>summaries[s].rows>0),'Four-system matching logs not established');
 return {kind:fixture?'FIXTURE_MONITOR_CHECK':'MONITOR_COLLECTION_REVIEW_REQUIRED',scope:'staging',at:new Date(clock()).toISOString(),approvedVersion:approval.workerVersion,correlationId:approval.correlationId,systems:summaries,distinctTraceCount:traces.size,acceptanceVerified:false,release:'NO_GO'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [mode,input]=process.argv.slice(2);assert.ok(['--live-sync','--live-monitor'].includes(mode)&&input,'Explicit operator mode and approved window JSON required');
  const approval=JSON.parse(await fs.readFile(input,'utf8')),kind=mode==='--live-sync'?'sync':'monitor';
  checkWindow(approval,kind);
  const token=process.env[kind==='sync'?'BOOKING_EVENT_OPERATOR_TOKEN':'INTEROP_LOG_READ_TOKEN'];
  const result=await (kind==='sync'?collectSync:collectMonitor)({approval,token});
  const out='phase11-runtime-evidence';await fs.mkdir(out,{recursive:true});
  await fs.writeFile(path.join(out,kind+'-'+Date.now()+'.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({kind:result.kind,acceptanceVerified:false,release:'NO_GO'}));
 }catch{console.error('STOP: collection failed or approval/configuration invalid. Reconcile runtime and preserve journal; do not retry blindly.');process.exitCode=1;}
}
