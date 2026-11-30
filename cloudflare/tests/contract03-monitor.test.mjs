import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {appendLog} from '../src/interop-log.ts';
import {handleInteropMonitor,parsePeerPage,receiptSyncState} from '../src/interop-monitor.ts';
const c='TRP-'+'b'.repeat(32),origin='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
async function fixture(t){const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'monitor-fixture'}}));t.after(()=>mf.dispose());const db=await mf.getD1Database('DB');for(const sql of readFileSync(new URL('../migrations/0012_contract03_interop_log.sql',import.meta.url),'utf8').split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();const row=await appendLog(db,{correlation_id:c,source:'itinerary',target:'hotel',direction:'outbound',operation:'HOLD',contract_version:'0.3.0'});return {db,row}}
function env(db){return {DB:db,BOOKING_EVENT_SCOPE:'staging',INTEROP_LOG_ENABLED:'true',INTEROP_MONITOR_ENABLED:'true',INTEROP_LOG_READ_TOKEN:'s'.repeat(48),INTEROP_LOG_HOTEL_TOKEN:'h'.repeat(48),INTEROP_LOG_TRANSPORT_TOKEN:'t'.repeat(48),INTEROP_LOG_WISATA_TOKEN:'w'.repeat(48),HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app'}}
function req(token='s'.repeat(48),suffix='',method='GET',host=origin){return new Request(host+'/api/v1/interop/monitor?correlationId='+c+suffix,{method,headers:{Authorization:'Bearer '+token}})}
test('four systems read-only, distinct credentials, partial failure not fabricated',async t=>{const {db,row}=await fixture(t),e=env(db),calls=[];
 const fetcher=async(url,init)=>{calls.push([url,init]);if(url.startsWith(e.WISATA_API_URL))return new Response(null,{status:503});const recorder=url.startsWith(e.HOTEL_API_URL)?'hotel':'transport';return Response.json({logs:[{...row,target:recorder,direction:'inbound'}],nextCursor:row.log_id,hasMore:false})};
 const r=await handleInteropMonitor(e,req(),fetcher);assert.equal(r.status,200);const v=await r.json();assert.deepEqual(Object.keys(v.peers),['itinerary','hotel','transport','wisata']);assert.equal(v.peers.itinerary.logs.length,1);assert.equal(v.peers.hotel.logs.length,1);assert.equal(v.peers.transport.logs.length,1);assert.equal(v.peers.wisata.status,'unavailable');assert.equal(calls.length,3);
 for(const [u,i] of calls){assert.equal(i.method,'GET');assert.equal(i.redirect,'manual');assert.match(u,/\/api\/v1\/interop\/log\?/);assert.notEqual(i.headers.Authorization,'Bearer '+e.INTEROP_LOG_READ_TOKEN)}
 assert.doesNotMatch(JSON.stringify(v),/h{48}|s{48}|t{48}|w{48}/);assert.equal(v.sync.enabled,false);
 const next=await (await handleInteropMonitor(e,req(undefined,'&system=itinerary&after='+row.log_id),fetcher)).json();assert.deepEqual(next.peers.itinerary.logs,[]);assert.equal(calls.length,3);
});
test('monitor rejects wrong origin, mutation, shared credential and unpinned peer',async t=>{const {db}=await fixture(t),e=env(db);let calls=0;const f=async()=>{calls++;throw Error('not expected')};
 assert.equal((await handleInteropMonitor(e,req(undefined,'','POST'),f)).status,404);
 assert.equal((await handleInteropMonitor(e,req(undefined,'','GET','https://example.invalid'),f)).status,404);
 assert.equal((await handleInteropMonitor(e,req('x'.repeat(48)),f)).status,403);
 assert.equal((await handleInteropMonitor({...e,INTEROP_LOG_HOTEL_TOKEN:e.INTEROP_LOG_READ_TOKEN},req(),f)).status,403);
 const r=await (await handleInteropMonitor({...e,HOTEL_API_URL:'https://example.invalid'},req(undefined,'&system=hotel'),f)).json();assert.equal(r.peers.hotel.status,'not_configured');assert.equal(calls,0);
});
test('reject malformed/foreign correlation and unexpected data',async t=>{const {row}=await fixture(t);const page={logs:[row],nextCursor:row.log_id,hasMore:false};assert.equal(parsePeerPage(page,c,null,100).logs.length,1);assert.throws(()=>parsePeerPage({...page,logs:[{...row,correlation_id:'TRP-foreign'}]},c,null,100));assert.throws(()=>parsePeerPage({...page,logs:[{...row,after_json:{customer:'PRIVATE'}}]},c,null,100));assert.throws(()=>parsePeerPage({...page,nextCursor:'wrong'},c,null,100))});
test('monitor browser surface is read-only and not storing token',()=>{const js=readFileSync(new URL('../web/interop-monitor.js',import.meta.url),'utf8');assert.match(js,/method:'GET'/);assert.doesNotMatch(js,/method:'POST'|localStorage|sessionStorage|\/events\/sync/);const html=readFileSync(new URL('../web/interop-monitor.html',import.meta.url),'utf8');assert.match(html,/monitorCorrelation/);assert.doesNotMatch(html,/id="eventSync"/)});

test('7.8 recording-system attribution, exact request key and cursor validation',async t=>{
 const {row}=await fixture(t),incoming={...row,direction:'inbound',target:'hotel'},page={logs:[incoming],nextCursor:row.log_id,hasMore:false};
 assert.equal(parsePeerPage(page,c,null,100,'hotel').logs.length,1);
 assert.throws(()=>parsePeerPage(page,c,null,100,'transport'));
 assert.throws(()=>parsePeerPage(page,c,row.log_id,100,'hotel'));
 assert.throws(()=>parsePeerPage({...page,hasMore:true,logs:[],nextCursor:null},c,null,100,'hotel'));
 assert.equal(parsePeerPage({...page,logs:[{...incoming,request_id:c+'-L1-FAKE'}]},c,null,100,'hotel').logs[0].request_id,null);
 assert.equal(parsePeerPage({...page,logs:[{...incoming,request_id:c+'-L1-HOLD'}]},c,null,100,'hotel').logs[0].request_id,c+'-L1-HOLD');
});
test('7.8 local receipt status distinguishes stale, failed, unconfigured and unobserved',()=>{
 const now=Date.parse('2026-11-30T12:00:00.000Z'),p={configured:true,status:'ok',lastSuccess:'2026-11-30T11:58:00.000Z'};
 assert.equal(receiptSyncState(p,now),'current');
 assert.equal(receiptSyncState({...p,hasMore:true},now),'lagging');
 assert.equal(receiptSyncState({...p,lastSuccess:'2026-11-30T11:54:00.000Z'},now),'lagging');
 assert.equal(receiptSyncState({...p,status:'unavailable'},now),'failed');
 assert.equal(receiptSyncState({...p,configured:false},now),'not_configured');
 assert.equal(receiptSyncState({...p,lastSuccess:null},now),'not_checked');
 assert.equal(receiptSyncState({...p,lastSuccess:'2026-11-30T12:01:00.000Z'},now),'not_checked');
});
test('7.8 duplicate peer secrets and redirect never expose a credential to a new origin',async t=>{
 const {db}=await fixture(t),e=env(db),calls=[];
 const fetcher=async(u,i)=>{calls.push([u,i]);return new Response(null,{status:302,headers:{Location:'https://example.invalid/'}})};
 const r=await(await handleInteropMonitor({...e,INTEROP_LOG_TRANSPORT_TOKEN:e.INTEROP_LOG_HOTEL_TOKEN},req(),fetcher)).json();
 assert.equal(r.peers.hotel.status,'not_configured');assert.equal(r.peers.transport.status,'not_configured');assert.equal(r.peers.wisata.status,'unavailable');
 assert.equal(calls.length,1);assert.ok(calls[0][0].startsWith(e.WISATA_API_URL));assert.equal(calls[0][1].redirect,'manual');
});
