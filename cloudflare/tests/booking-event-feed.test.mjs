import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {Miniflare,convertV4MiniflareOptions} from 'miniflare';import worker from '../src/index.ts';import {cleanEventPage,syncProviderEvents,syncBookingEvents,syncScheduledBookingEvents,eventMonitor,planEventFingerprint,planEventHint} from '../src/booking-event-feed.ts';import {createPlan,reviewSavedPlan} from '../src/plans.ts';
const key=k=>'fixture-event-'+k+'-123456789012345678901234567890';
const event=(k,seq,over={})=>({schemaVersion:'1',eventId:k+':'+seq,sequence:seq,provider:k,type:'booking.created',resourceId:k==='wisata'?'101':'ROOM-01',quantity:1,visitDate:'2026-12-12',status:'reserved',occurredAt:'2026-11-29T08:00:00.000Z',...over});
const page=(events,after=0,hasMore=false)=>({events,nextCursor:events.at(-1)?.sequence??after,hasMore});
const response=p=>Response.json(p);
async function fixture(t){
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'event-feed'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 for(const n of ['0001_init.sql','0002_interop_holds.sql'])for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 const migration=readFileSync(new URL('../migrations/0004_booking_event_feed.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').trim();
 const trigger=migration.match(/CREATE TRIGGER[\s\S]*?END;/)[0];
 for(const sql of migration.replace(trigger,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 await DB.prepare(trigger).run();
 for(const sql of readFileSync(new URL('../migrations/0008_contract03_event_backoff.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 const env={DB,ASSETS:{fetch:async()=>new Response('assets')},BOOKING_ENABLED:'false',BOOKING_EVENT_ENABLED:'true',BOOKING_EVENT_SCOPE:'staging',HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app',BOOKING_EVENT_HOTEL_TOKEN:key('hotel'),BOOKING_EVENT_TRANSPORT_TOKEN:key('transport'),BOOKING_EVENT_WISATA_TOKEN:key('wisata'),BOOKING_EVENT_OPERATOR_TOKEN:key('operator')};
 return {DB,env};
}
test('canonical v1 feed accepts nullable fields and rejects PII, wrong schemaVersion, invalid sequence/date/state/page',()=>{
 const e=event('wisata',2,{endDate:null,paymentState:null});
 const clean=cleanEventPage(page([e]),'wisata',0);assert.equal(clean.events[0].endDate,undefined);assert.equal(clean.events[0].paymentState,undefined);assert.doesNotMatch(JSON.stringify(clean),/PRIVATE|SECRET/);
 for(const bad of [page([{...e,guestName:'PRIVATE'}]),page([{...e,schemaVersion:undefined}]),page([{...e,schemaVersion:'2'}]),page([{...e,status:'PAID'}]),page([{...e,paymentState:'reserved'}]),page([e,e]),page([event('hotel',1)]),page([event('wisata',1,{visitDate:'2026-02-30'})]),page([event('wisata',1,{occurredAt:'2026-11-29T25:00:00.000Z'})]),page([event('wisata',1,{status:'bogus'})]),{...page([e]),nextCursor:999},page([],0,true)])assert.throws(()=>cleanEventPage(bad,'wisata',0),/INVALID_EVENT_PAGE/);
});
test('dedicated scoped GET, durable cursor, pagination, no duplicate inventory or order writes',async t=>{
 const {DB,env}=await fixture(t);let calls=[];
 const fetcher=async(u,i)=>{const url=new URL(u);calls.push({url,i});assert.equal(url.origin,'https://jogjawisata-interop-staging.vercel.app');assert.equal(url.pathname,'/api/v1/interop/booking-events');assert.equal(i.method,'GET');assert.equal(i.redirect,'manual');assert.equal(i.headers.Authorization,'Bearer '+key('wisata'));const after=Number(url.searchParams.get('after'));return response(after===0?page([event('wisata',2)],0,true):after===2?page([event('wisata',7)],2):page([],7));};
 assert.equal((await syncProviderEvents(env,'wisata',fetcher)).nextCursor,2);
 assert.equal((await syncProviderEvents(env,'wisata',fetcher)).nextCursor,7);
 assert.equal((await syncProviderEvents(env,'wisata',fetcher)).received,0);
 assert.deepEqual(calls.map(x=>x.url.searchParams.get('after')),['0','2','7']);
 const m=await eventMonitor(env);assert.equal(m.peers.wisata.receivedTotal,2);assert.equal(m.peers.wisata.cursor,7);assert.equal(m.peers.wisata.status,'ok');assert.doesNotMatch(JSON.stringify(await DB.prepare('SELECT payload FROM jt_booking_event_feed LIMIT 1').first()),/PRIVATE/);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_orders').first()).n,0);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_interop_operations').first()).n,0);
 assert.equal((await eventMonitor({...env,BOOKING_EVENT_SCOPE:'production'})).peers.wisata.cursor,0);
});
test('misconfigured/reused token never fetches; malformed page or redirect cannot advance cursor',async t=>{
 const {env}=await fixture(t);let n=0;const fetcher=async()=>{n++;return response(page([event('hotel',1)]))};
 assert.equal((await syncProviderEvents({...env,BOOKING_EVENT_ENABLED:'false'},'hotel',fetcher)).status,'disabled');
 assert.equal((await syncProviderEvents({...env,HOTEL_PARTNER_TOKEN:key('hotel')},'hotel',fetcher)).status,'disabled');
 assert.equal((await syncProviderEvents({...env,BOOKING_EVENT_TRANSPORT_TOKEN:key('hotel')},'hotel',fetcher)).status,'disabled');assert.equal(n,0);
 let tick=Date.parse('2026-11-30T06:00:00Z');
 assert.equal((await syncProviderEvents(env,'hotel',async()=>new Response(null,{status:302,headers:{Location:'https://untrusted.invalid'}}),()=>tick)).status,'unavailable');
 tick+=120000;
 assert.equal((await syncProviderEvents(env,'hotel',async()=>response(page([event('hotel',1),event('hotel',2,{status:'bogus'})])),()=>tick)).status,'unavailable');
 assert.equal((await eventMonitor(env)).peers.hotel.cursor,0);
});
test('concurrent duplicate page is idempotent; conflicting identity rolls back entire batch',async t=>{
 const {env,DB}=await fixture(t);let arrived=0;let release;const gate=new Promise(r=>release=r);
 const fetcher=async()=>{if(++arrived===2)release();await gate;return response(page([event('hotel',1)]))};
 const results=await Promise.all([syncProviderEvents(env,'hotel',fetcher),syncProviderEvents(env,'hotel',fetcher)]);assert.ok(results.every(x=>x.status==='ok'));assert.equal((await eventMonitor(env)).peers.hotel.receivedTotal,1);
 // Direct same-sequence conflict exercises atomic DB trigger even across concurrent pull workers.
 const insert=(seq,payload)=>DB.prepare("INSERT INTO jt_booking_event_feed(scope,provider,sequence,resource_id,event_type,visit_date,end_date,payload,received_at) VALUES('staging','hotel',?,'ROOM-01','booking.created','2026-12-12','2026-12-12',?,'2026-11-29T08:00:00Z') ON CONFLICT(scope,provider,sequence) DO NOTHING").bind(seq,payload);
 await assert.rejects(DB.batch([insert(2,'new'),insert(1,'conflicting')]));
 assert.equal((await eventMonitor(env)).peers.hotel.cursor,1);
});
test('relevant event hints invalidate only selected provider/resource/date, changed events conservative; no itinerary mutation',async t=>{
 const {env,DB}=await fixture(t);
 const activities=[{sourceItem:{type:'wisata',destinationId:101,visitDate:'2026-12-12',quantity:1,tier:'base'}}];const baseline=await planEventFingerprint(env,activities);
 await syncProviderEvents(env,'hotel',async()=>response(page([event('hotel',1)])));assert.equal(await planEventFingerprint(env,activities),baseline);
 await syncProviderEvents(env,'wisata',async()=>response(page([event('wisata',1,{resourceId:'102'}),event('wisata',2,{visitDate:'2026-12-13'})])));assert.equal(await planEventFingerprint(env,activities),baseline);
 await syncProviderEvents(env,'wisata',async()=>response(page([event('wisata',3)],2)));const updated=await planEventFingerprint(env,activities);assert.notEqual(updated,baseline);
 await syncProviderEvents(env,'wisata',async()=>response(page([event('wisata',4,{type:'booking.changed',resourceId:'102',previousDate:'2026-12-12'})],3)));assert.notEqual(await planEventFingerprint(env,activities),updated);
 assert.equal(await planEventFingerprint({...env,BOOKING_EVENT_ENABLED:'false'},activities),null);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_plans').first()).n,0);
});
test('operator monitor and sync fail closed, owner-only plan hints, no unauthenticated provider calls',async t=>{
 const {env}=await fixture(t);const req=(path,headers={},method='GET',e=env)=>worker.fetch(new Request('https://fixture.invalid'+path,{method,headers}),e);
 const route='/api/interop/events/monitor',auth={Authorization:'Bearer '+key('operator')};
 assert.equal((await req(route)).status,403);assert.equal((await req(route,{Authorization:'Bearer '+key('hotel')})).status,403);assert.equal((await req(route,auth,'GET',{...env,BOOKING_EVENT_ENABLED:'false'})).status,404);
 const r=await req(route,auth);assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');assert.doesNotMatch(await r.text(),/fixture-event-/);
 assert.equal((await req('/api/interop/events/sync',auth,'POST')).status,403);
 const created=await createPlan(env,{title:'Owner plan',startDate:'2026-12-12',endDate:'2026-12-13',activities:[{type:'wisata',title:'Ticket',date:'2026-12-12',startTime:'09:00',endTime:'10:00',sourceItem:{type:'wisata',destinationId:101,visitDate:'2026-12-12',quantity:1,tier:'base'}}]});
 const path='/api/interop/itineraries/'+created.itinerary.id+'/event-hint';assert.equal((await req(path)).status,403);const ok=await req(path,{'X-Plan-Token':created.accessToken});assert.equal(ok.status,200);assert.match((await ok.json()).fingerprint,/^[a-f0-9]{64}$/);
});
test('one failing peer cannot block others; no cross-origin credential forwarding',async t=>{
 const {env}=await fixture(t);const result=await syncBookingEvents(env,async(u,i)=>{const k=u.includes('jogjastay')?'hotel':u.includes('jogjatrans')?'transport':'wisata';assert.equal(i.headers.Authorization,'Bearer '+key(k));return k==='hotel'?new Response(null,{status:401}):response(page([event(k,1)]));});assert.equal(result.peers.hotel.status,'unavailable');assert.equal(result.peers.transport.status,'ok');assert.equal(result.peers.wisata.status,'ok');
});
test('monitor and quote hint UI keep tokens out of browser storage, no automatic booking',()=>{const ui=readFileSync(new URL('../web/interop-monitor.js',import.meta.url),'utf8'),plan=readFileSync(new URL('../web/itinerary.js',import.meta.url),'utf8');assert.doesNotMatch(ui,/localStorage|sessionStorage|innerHTML/);assert.match(ui,/input.value=''/);assert.match(plan,/d.fingerprint!==q.eventFingerprint/);assert.match(plan,/jtInvalidateQuote\(\);jtI5QuoteRevision\+\+/);});

test('persistent backoff 2/4/8/15 minutes resets on success, failure never advances cursor',async t=>{
 const {env}=await fixture(t);let tick=Date.parse('2026-11-30T06:00:00Z'),calls=0;
 const fetcher=async()=>{calls++;return new Response(null,{status:503})};
 for(const minutes of [2,4,8,15,15]){
  const failed=await syncProviderEvents(env,'hotel',fetcher,()=>tick);
  assert.equal(failed.retryAt,new Date(tick+minutes*60000).toISOString());
  const before=calls;const skipped=await syncProviderEvents(env,'hotel',fetcher,()=>tick+1000);
  assert.equal(skipped.backoff,true);assert.equal(calls,before);assert.equal((await eventMonitor(env)).peers.hotel.cursor,0);
  tick+=minutes*60000;
 }
 const result=await syncProviderEvents(env,'hotel',async()=>response(page([event('hotel',1)])),()=>tick);
 assert.equal(result.nextCursor,1);assert.equal((await eventMonitor(env)).peers.hotel.failureCount,0);
 assert.equal((await eventMonitor(env)).peers.hotel.retryAt,null);
});
test('scope configuration never sends reader token to unexpected origins; canonical statuses are independent',async t=>{
 const {env}=await fixture(t);let calls=0;
 assert.equal((await syncProviderEvents({...env,HOTEL_API_URL:'https://untrusted.invalid'},'hotel',async()=>{calls++;return response(page([]))})).status,'disabled');
 assert.equal(calls,0);
 const accepted=cleanEventPage(page([event('hotel',1,{status:'cancelled',previousStatus:'reserved',paymentState:'partially_refunded'})]),'hotel',0);
 assert.equal(accepted.events[0].paymentState,'partially_refunded');
});
test('saved itinerary hint flags relevant events received after save without asserting stock or mutating plan',async t=>{
 const {env,DB}=await fixture(t);const activities=[{sourceItem:{type:'wisata',destinationId:101,visitDate:'2026-12-12',quantity:1,tier:'base'}}];
 const savedAt='2026-11-30T06:00:00.000Z';
 assert.equal((await planEventHint(env,activities,savedAt)).needsRecheck,false);
 await syncProviderEvents(env,'wisata',async()=>response(page([event('wisata',1)])),()=>Date.parse(savedAt)+1000);
 assert.equal((await planEventHint(env,activities,savedAt)).needsRecheck,true);
 assert.equal((await planEventHint(env,activities,'2026-11-30T06:00:02.000Z')).needsRecheck,false);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_plans').first()).n,0);
});

test('independent saved package owner hint changes without changing existing itinerary or creating reservation',async t=>{
 const {env,DB}=await fixture(t);
 const activity={type:'wisata',title:'Tiket',date:'2026-12-12',startTime:'09:00',endTime:'10:00',sourceItem:{type:'wisata',destinationId:101,visitDate:'2026-12-12',quantity:1,tier:'base'}};
 const draft={title:'Paket tersimpan',startDate:'2026-12-12',endDate:'2026-12-12',activities:[activity]};
 const a=await createPlan(env,structuredClone(draft)),b=await createPlan(env,{...structuredClone(draft),title:'Itinerary aktif',activities:[{...activity,sourceItem:{...activity.sourceItem,destinationId:102}}]});
 const read=(p,token=p.accessToken)=>worker.fetch(new Request('https://fixture.invalid/api/interop/itineraries/'+p.itinerary.id+'/event-hint',{headers:{'X-Plan-Token':token}}),env);
 assert.equal((await (await read(a)).json()).needsRecheck,false);
 assert.equal((await read(a,b.accessToken)).status,403);
 await syncProviderEvents(env,'wisata',async()=>response(page([event('wisata',1)])),()=>Date.parse(a.itinerary.updatedAt)+1000);
 assert.equal((await (await read(a)).json()).needsRecheck,true);
 assert.equal((await (await read(b)).json()).needsRecheck,false);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_plans').first()).n,2);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_orders').first()).n,0);
 const ui=readFileSync(new URL('../web/saved-packages.js',import.meta.url),'utf8');
 assert.match(ui,/jt_saved_package_refs_v1/);assert.match(ui,/X-Plan-Token/);assert.doesNotMatch(ui,/jt_plan_auth|\/confirm|\/cancel|\/holds/);
});

test('saved package review requires owner, refuses locked plan, never writes quote or order',async t=>{
 const {env,DB}=await fixture(t);
 const draft={title:'Paket review',startDate:'2026-12-12',endDate:'2026-12-12',activities:[{type:'wisata',title:'Tiket',date:'2026-12-12',startTime:'09:00',endTime:'10:00',sourceItem:{type:'wisata',destinationId:101,visitDate:'2026-12-12',quantity:1,tier:'base'}}]};
 const a=await createPlan(env,draft),id=a.itinerary.id;
 const req=token=>new Request('https://fixture.invalid/api/itineraries/'+id+'/saved-review',{method:'POST',headers:{'X-Plan-Token':token}});
 let calls=0;const price=async(_,plan)=>{calls++;return {itineraryId:plan.id,available:true,items:[{activityId:plan.activities[0].id,title:'Tiket',type:'wisata',available:true,amount:12000}],total:12000}};
 await assert.rejects(reviewSavedPlan(env,id,req('wrong'),price));assert.equal(calls,0);
 const r=await reviewSavedPlan(env,id,req(a.accessToken),price);assert.equal(r.quote.total,12000);assert.equal(r.itinerary.id,id);assert.equal(r.itinerary.secretHash,undefined);assert.equal(r.itinerary.orderLock,undefined);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_plans').first()).n,1);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_orders').first()).n,0);
 await DB.prepare('UPDATE jt_plans SET order_lock=? WHERE id=?').bind('fixture-lock',id).run();
 await assert.rejects(reviewSavedPlan(env,id,req(a.accessToken),price));assert.equal(calls,1);
 assert.equal((await worker.fetch(req(a.accessToken),{...env,BOOKING_EVENT_ENABLED:'false'})).status,404);
 assert.equal((await worker.fetch(req('wrong'),env)).status,403);
});

test('scheduled booking polling is opt-in; manual sync remains usable without cron changes',async t=>{
 const {env,DB}=await fixture(t);let calls=0;
 const fetcher=async(u,i)=>{calls++;assert.equal(i.method,'GET');const k=u.includes('jogjastay')?'hotel':u.includes('jogjatrans')?'transport':'wisata';return response(page([event(k,1)]));};
 for(const mode of [undefined,'manual','invalid','SCHEDULED']){
  assert.equal(await syncScheduledBookingEvents({...env,BOOKING_EVENT_POLL_MODE:mode},fetcher),null);
 }
 assert.equal(await syncScheduledBookingEvents({...env,BOOKING_EVENT_ENABLED:'false',BOOKING_EVENT_POLL_MODE:'scheduled'},fetcher),null);
 assert.equal(calls,0);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_booking_event_sync').first()).n,0);
 const manual=await syncBookingEvents({...env,BOOKING_EVENT_POLL_MODE:'manual'},fetcher);
 assert.ok(Object.values(manual.peers).every(p=>p.status==='ok'));assert.equal(calls,3);
 const scheduled=await syncScheduledBookingEvents({...env,BOOKING_EVENT_POLL_MODE:'scheduled'},async(u,i)=>{calls++;assert.equal(i.method,'GET');return response(page([],1));});
 assert.ok(Object.values(scheduled.peers).every(p=>p.status==='ok'));assert.equal(calls,6);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM jt_booking_event_feed').first()).n,3);
 const source=readFileSync(new URL('../src/index.ts',import.meta.url),'utf8');assert.match(source,/scheduled\([^\n]+syncScheduledBookingEvents\(env\)/);
});
test('event reader and operator cannot reuse staff or peer log credentials',async t=>{
 const {env}=await fixture(t);let calls=0;
 for(const name of ['INTEROP_LOG_READ_TOKEN','INTEROP_LOG_HOTEL_TOKEN','INTEROP_LOG_TRANSPORT_TOKEN','INTEROP_LOG_WISATA_TOKEN']){
  assert.equal((await syncProviderEvents({...env,[name]:key('hotel')},'hotel',async()=>{calls++;return response(page([]));})).status,'disabled');
  const r=await worker.fetch(new Request('https://fixture.invalid/api/interop/events/monitor',{headers:{Authorization:'Bearer '+key('operator')}}),{...env,[name]:key('operator')});
  assert.equal(r.status,403);
 }
 assert.equal(calls,0);
});
