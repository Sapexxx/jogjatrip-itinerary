import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {appendLog} from '../src/interop-log.ts';
import {handleInteropMonitor,summarizeMonitorEvidence} from '../src/interop-monitor.ts';

const correlation='TRP-'+'c'.repeat(32);
const origin='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
const peerOrigins={
 hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',
 transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev',
 wisata:'https://jogjawisata-interop-staging.vercel.app'};
const systems=['itinerary','hotel','transport','wisata'];
const staff='s'.repeat(48);
async function fixture(t,withLocal=true){
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("test only")}}',d1Databases:{DB:'phase9-observe'}}));
 t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');
 for(const sql of readFileSync(new URL('../migrations/0012_contract03_interop_log.sql',import.meta.url),'utf8').split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
 const row=withLocal?await appendLog(db,{correlation_id:correlation,trace_id:'1'.repeat(32),source:'itinerary',target:'hotel',direction:'outbound',operation:'HOLD',contract_version:'0.3.0',http_status:201,request_id:correlation+'-L1-HOLD',after_json:{reservationState:'awaiting_payment',totalPrice:200000,customer:{name:'DO_NOT_LOG'}}}):null;
 const env={DB:db,BOOKING_EVENT_SCOPE:'staging',INTEROP_LOG_ENABLED:'true',INTEROP_MONITOR_ENABLED:'true',INTEROP_LOG_READ_TOKEN:staff,
 INTEROP_LOG_HOTEL_TOKEN:'h'.repeat(48),INTEROP_LOG_TRANSPORT_TOKEN:'t'.repeat(48),INTEROP_LOG_WISATA_TOKEN:'w'.repeat(48),
 HOTEL_API_URL:peerOrigins.hotel,TRANSPORT_API_URL:peerOrigins.transport,WISATA_API_URL:peerOrigins.wisata};
 return {db,row,env};
}
const req=(token=staff,suffix='')=>new Request(origin+'/api/v1/interop/monitor?correlationId='+correlation+suffix,{method:'GET',headers:{Authorization:'Bearer '+token}});
const validPeer=(row,kind,extra={})=>({...row,source:'itinerary',target:kind,direction:'inbound',...extra});
test('Phase 9: all four fixture systems contribute logs with one trace, no provider mutations or secrets',async t=>{
 const {env,row}=await fixture(t);const calls=[];
 const fetcher=async(url,init)=>{
  const kind=Object.keys(peerOrigins).find(k=>url.startsWith(peerOrigins[k]+'/api/v1/interop/log?'));assert.ok(kind,'Unpinned provider');
  calls.push({url,init});assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(init.cache,'no-store');assert.equal(init.headers.Accept,'application/json');
  assert.equal(init.headers.Authorization,'Bearer '+env['INTEROP_LOG_'+kind.toUpperCase()+'_TOKEN']);assert.ok(!url.includes('token='));
  const r=validPeer(row,kind);return Response.json({logs:[r],nextCursor:r.log_id,hasMore:false});
 };
 const response=await handleInteropMonitor(env,req(),fetcher);assert.equal(response.status,200);const body=await response.json();
 assert.equal(calls.length,3);assert.deepEqual(Object.keys(body.peers),systems);
 assert.equal(body.evidence.coverage,'all_pages_read');assert.equal(body.evidence.systemsRead,4);assert.equal(body.evidence.systemsWithLogs,4);
 assert.equal(body.evidence.rowsRead,4);assert.equal(body.evidence.traceContinuity,'one_trace');
 assert.equal(body.evidence.acceptanceVerified,false);assert.equal(body.evidence.observedErrors,0);
 assert.doesNotMatch(JSON.stringify(body),/DO_NOT_LOG|PRIVATE|Bearer |ssssssssss|hhhhhhhhhh|tttttttttt|wwwwwwwwww/);
});
test('Phase 9: unavailable peer, no-match peer and paged peer are incomplete rather than PASS',async t=>{
 const {env,row}=await fixture(t);
 const fetcher=async(url,init)=>{
  assert.equal(init.method,'GET');
  if(url.startsWith(peerOrigins.hotel))return Response.json({logs:[],nextCursor:null,hasMore:false});
  if(url.startsWith(peerOrigins.transport))return new Response('unavailable',{status:503});
  const r=validPeer(row,'wisata',{error_code:'UPSTREAM_TIMEOUT',http_status:504,trace_id:'2'.repeat(32)});
  return Response.json({logs:[r],nextCursor:r.log_id,hasMore:true});
 };
 const v=await(await handleInteropMonitor(env,req(),fetcher)).json();
 assert.equal(v.evidence.coverage,'partial');assert.equal(v.evidence.systemsRead,3);
 assert.deepEqual(v.evidence.noMatchingLogs,['hotel']);assert.deepEqual(v.evidence.unavailable,['transport']);assert.deepEqual(v.evidence.pagesPending,['wisata']);
 assert.equal(v.evidence.observedErrors,1);assert.equal(v.evidence.traceContinuity,'multiple_traces');assert.equal(v.evidence.acceptanceVerified,false);
 assert.equal(v.peers.transport.status,'unavailable');
});
test('Phase 9: four readable but empty journals mean no matching evidence, never acceptance',async t=>{
 const {env}=await fixture(t,false);let requests=0;
 const fetcher=async(_url,init)=>{requests++;assert.equal(init.method,'GET');return Response.json({logs:[],nextCursor:null,hasMore:false})};
 const v=await(await handleInteropMonitor(env,req(),fetcher)).json();
 assert.equal(requests,3);assert.equal(v.evidence.coverage,'no_matching_logs');assert.equal(v.evidence.rowsRead,0);
 assert.deepEqual(v.evidence.noMatchingLogs,systems);assert.equal(v.evidence.acceptanceVerified,false);
});
test('Phase 9: flags off, invalid staff token and invalid parameters do not call providers',async t=>{
 const {env}=await fixture(t);let calls=0;const fail=async()=>{calls++;throw Error('Provider traffic forbidden')};
 for(const config of [{...env,INTEROP_MONITOR_ENABLED:'false'},{...env,INTEROP_LOG_ENABLED:'false'}]){
  const r=await handleInteropMonitor(config,req(),fail);assert.equal(r.status,404);
 }
 assert.equal((await handleInteropMonitor(env,req('x'.repeat(48)),fail)).status,403);
 assert.equal((await handleInteropMonitor(env,req(staff,'&unexpected=1'),fail)).status,400);
 assert.equal((await handleInteropMonitor(env,req(staff,'&system=all&after=a'),fail)).status,400);
 assert.equal(calls,0);
});
test('Phase 9: single-system pagination never implies four-system coverage',async t=>{
 const {env,row}=await fixture(t);const fetcher=async()=>{throw Error('Must be local-only')};
 const v=await(await handleInteropMonitor(env,req(staff,'&system=itinerary&after='+row.log_id),fetcher)).json();
 assert.deepEqual(Object.keys(v.peers),['itinerary']);assert.deepEqual(v.peers.itinerary.logs,[]);
 assert.equal(Object.hasOwn(v,'evidence'),false);
});
test('Phase 9: evaluator differentiates missing readers, errors and split trace without a fake success',()=>{
 const one={status:'ok',logs:[{trace_id:'1'.repeat(32),error_code:null,http_status:201}],hasMore:false};
 const two={status:'ok',logs:[{trace_id:'2'.repeat(32),error_code:'UPSTREAM_TIMEOUT',http_status:504}],hasMore:false};
 const partial=summarizeMonitorEvidence({itinerary:one,hotel:two});
 assert.equal(partial.coverage,'partial');assert.deepEqual(partial.notChecked,['transport','wisata']);
 assert.equal(partial.traceContinuity,'multiple_traces');assert.equal(partial.observedErrors,1);assert.equal(partial.acceptanceVerified,false);
});
test('Phase 9: browser monitor stays GET only, keeps token in memory, and labels no-match explicitly',()=>{
 const js=readFileSync(new URL('../web/interop-monitor.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../web/interop-monitor.html',import.meta.url),'utf8');
 assert.match(js,/method:'GET'/);assert.doesNotMatch(js,/method:'POST'|localStorage|sessionStorage|\/events\/sync/);
 assert.match(html,/id="monitorEvidence"/);assert.match(js,/Tidak ada log yang cocok/);
 assert.match(js,/tidak dapat menyimpulkan transaksi gagal|Tidak dapat menyimpulkan transaksi gagal/);
 assert.match(js,/lebih dari satu trace ID/);assert.match(js,/Belum dikonfigurasi/);
 assert.match(js,/Baca halaman berikutnya/);
 assert.match(html,/Bukan alat pemesanan/);
});
