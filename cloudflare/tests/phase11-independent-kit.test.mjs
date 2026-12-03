import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ORIGIN,providers,checkWindow,collectSync,collectMonitor} from '../tools/phase11-worker-evidence.mjs';
import {reviewObservation} from '../tools/phase11-observation-review.mjs';
import {makeEvidencePlan} from '../tools/phase11-acceptance-collection.mjs';
import {releaseBlockers} from '../tools/check-contract03-release.mjs';
const now=Date.parse('2026-12-03T12:05:00.000Z'),clock=()=>now,token='fixture-only-token-'.padEnd(48,'x'),correlationId='TRP-fixture-only';
const approval=(kind)=>({scope:'staging',purpose:kind,startUtc:'2026-12-03T12:00:00.000Z',endUtc:'2026-12-03T13:00:00.000Z',approvalUrl:'https://example.invalid/fixture-approval',workerVersion:'11111111-1111-1111-1111-111111111111',pollMode:'manual',snapshot:kind==='sync'?Object.fromEntries(providers.map(p=>[p,{count:51,cursor:1000000000051}])):null,correlationId:kind==='monitor'?correlationId:null});
const health=kind=>({service:'JogjaTrip',status:'ok',bookingEnabled:false,productionReleaseReady:false,productionCheckoutEnabled:false,productionPrerequisitesConfigured:false,simulationCustomerEnabled:false,phase4DemoEnabled:false,contract03PricingEnabled:false,contract03CheckoutEnabled:false,contract03CancelEnabled:false,interopPreparationEnabled:false,simulatedPaymentPreparationEnabled:false,singleServiceBuilderEnabled:false,bookingEventFeedEnabled:kind==='sync',interopMonitorEnabled:kind==='monitor'});
test('bounded manual collector drains 51 events per provider and verifies zero replay',async()=>{
 let n=0,calls=0;const a=approval('sync');
 const fetcher=async(url,i)=>{calls++;const u=new URL(url);assert.equal(u.origin,ORIGIN);assert.equal(i.redirect,'error');if(!i.headers.Authorization&&u.pathname.endsWith('/monitor'))return new Response(null,{status:403});if(u.pathname==='/api/health')return Response.json(health('sync'));
  if(u.pathname.endsWith('/sync')){assert.equal(i.method,'POST');assert.equal(i.headers.Origin,ORIGIN);assert.equal(i.headers.Authorization,'Bearer '+token);n++;return Response.json({peers:Object.fromEntries(providers.map(p=>[p,{status:'ok',received:n===1?50:n===2?1:0,nextCursor:1000000000000+(n===1?50:51),hasMore:n===1}]))});}
  assert.equal(i.method,'GET');return Response.json({enabled:true,scope:'staging',peers:Object.fromEntries(providers.map(p=>[p,{configured:true,cursor:n===0?0:1000000000000+(n===1?50:51),receivedTotal:n===0?0:n===1?50:51,status:n===0?'not_checked':'ok',failureCount:0,hasMore:n===1}]))});
 };
 const out=await collectSync({approval:a,token,fetcher,clock,fixture:true});assert.equal(n,3);assert.equal(out.rounds.length,2);assert.equal(out.end.hotel.count,51);assert.equal(out.acceptanceVerified,false);assert.equal(out.release,'NO_GO');assert.doesNotMatch(JSON.stringify(out),/fixture-only-token/);assert.ok(calls>0);
});
test('expired or invalid approval stops before HTTP; unsafe health stops before POST',async()=>{
 let calls=0;const f=async()=>{calls++;throw Error('unexpected')};
 for(const a of [{...approval('sync'),scope:'production'},{...approval('sync'),pollMode:'scheduled'},{...approval('sync'),endUtc:'2026-12-03T12:04:00.000Z'}])await assert.rejects(collectSync({approval:a,token,fetcher:f,clock,fixture:true}));
 assert.equal(calls,0);
 const bad=async(u,i)=>{assert.equal(i.method,'GET');return u.endsWith('/monitor')?new Response(null,{status:403}):Response.json({...health('sync'),bookingEnabled:true});};
 await assert.rejects(collectSync({approval:approval('sync'),token,fetcher:bad,clock,fixture:true}));
});
const systems=['itinerary',...providers];
const row=(s,id)=>({log_id:id,correlation_id:correlationId,trace_id:'a'.repeat(32),event_id:null,transaction_id:null,request_id:null,source:s==='itinerary'?'itinerary':'hotel',target:s==='itinerary'?'hotel':s,direction:s==='itinerary'?'outbound':'inbound',operation:'HOLD',contract_version:'0.3.0',http_status:200,business_status:'ok',latency_ms:10,retry_count:0,error_code:null,before_json:null,after_json:null,receiver_action:null,created_at:'2026-12-03T12:04:00.000Z'});
const page=(s,id,hasMore)=>({status:'ok',logs:[row(s,id)],nextCursor:id,hasMore});
test('four-system monitor follows per-peer pages, reports aggregates and rejects missing system',async()=>{
 let calls=0;const f=async(url,i)=>{calls++;assert.equal(i.method,'GET');const u=new URL(url);assert.equal(u.origin,ORIGIN);if(u.pathname==='/api/health')return Response.json(health('monitor'));if(!i.headers.Authorization)return new Response(null,{status:403});const s=u.searchParams.get('system');return Response.json({scope:'staging',correlationId,peers:s==='all'?Object.fromEntries(systems.map(k=>[k,page(k,'00000000000000000001',true)])):{[s]:page(s,'00000000000000000002',false)}})};
 const out=await collectMonitor({approval:approval('monitor'),token,fetcher:f,clock,fixture:true});assert.equal(calls,7);assert.equal(out.systems.wisata.rows,2);assert.equal(out.distinctTraceCount,1);assert.equal(out.acceptanceVerified,false);assert.equal(out.release,'NO_GO');assert.doesNotMatch(JSON.stringify(out),/trace_id|fixture-only-token/);
 const empty=async(u,i)=>{const r=await f(u,i);if(r.status!==200||!u.includes('system=all'))return r;const x=await r.json();x.peers.wisata={status:'ok',logs:[],nextCursor:null,hasMore:false};return Response.json(x)};
 await assert.rejects(collectMonitor({approval:approval('monitor'),token,fetcher:empty,clock,fixture:true}));
});
test('observation metrics exclude backlog before window and require coverage, duration and events',()=>{
 const start=Date.parse('2026-12-01T00:00:00.000Z'),end=start+86400000,at=n=>new Date(n).toISOString();
 const data={scope:'staging',startUtc:at(start),endUtc:at(end),samples:providers.map((provider,i)=>({provider,sequence:1000000000001,occurredAt:at(start+60000),receivedAt:at(start+(i+2)*60000)})),heartbeats:providers.flatMap(provider=>Array.from({length:721},(_,i)=>({provider,at:at(start+i*120000),status:'ok',failureCount:0,hasMore:false})))};
 const r=reviewObservation(data);assert.equal(r.hours,24);assert.equal(r.workersP95Minutes,2);assert.equal(r.wisataActualLagMinutes,3);assert.equal(r.coverageThresholdMet,true);assert.equal(r.acceptanceVerified,false);
 assert.equal(reviewObservation({...data,heartbeats:[]}).coverageThresholdMet,false);
 assert.equal(reviewObservation({...data,samples:[]}).workerLagThresholdMet,false);
 const duplicate={...data,samples:[...data.samples,data.samples[0]]};assert.throws(()=>reviewObservation(duplicate));
 const backlog=structuredClone(data);backlog.samples[0].occurredAt=at(start-1);assert.throws(()=>reviewObservation(backlog));
});
test('release and collection remain explicitly blocked; all six TRP cases and three independence rows ready',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));const p=makeEvidencePlan(manifest);
 assert.equal(p.cases.length,27);assert.equal(p.cases.filter(x=>x.origin==='itinerary').length,6);assert.ok(p.cases.every(x=>x.status==='NOT_RUN'));assert.equal(p.actualPassed,0);assert.ok(releaseBlockers(manifest).length>0);
});
