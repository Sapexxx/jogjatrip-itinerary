import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {createDemo,changeDemo,demoOptions,handlePhase4Demo,demoEnabled,DEMO_ORIGIN,sources,scenarios} from '../src/phase4-demo.ts';
const id='JT-'+'a'.repeat(32),now=Date.parse('2026-12-12T03:00:00Z');
test('Phase 4 all five scenarios on all four checkout paths, scoped items and no imaginary vouchers',()=>{
 for(const source of sources)for(const scenario of scenarios){
  const d=createDemo(id,source,scenario,now);
  assert.equal(d.status,({success:'CONFIRMED','hold-rejected':'COMPENSATED','confirm-rejected':'PARTIAL',unknown:'UNKNOWN',expired:'BLOCKED'})[scenario]);
  assert.equal(d.components.length,['hotel','transport'].includes(source)?1:3);
  if(source==='transport')assert.ok(d.components.every(x=>x.kind==='transport'));
  assert.ok(d.components.every(x=>Boolean(x.voucher)===(x.state==='CONFIRMED')));
  if(['hold-rejected','expired'].includes(scenario))assert.equal(d.paid,0);
  if(scenario==='unknown')assert.throws(()=>changeDemo(d,'refund',undefined,now));
 }
});
test('Phase 4 refund uses full line price without discount, preserves confirmed siblings and cannot replay',()=>{
 const d=createDemo(id,'package','confirm-rejected',now),r=demoOptions(d,now);
 assert.equal(r.refund,850000);assert.equal(r.discountAfterRefund,0);
 const next=changeDemo(d,'refund',undefined,now);
 assert.equal(next.paid,450000);assert.equal(next.refunded,850000);assert.equal(next.discount,0);assert.equal(next.paymentState,'partially_refunded');
 assert.deepEqual(next.components.filter(x=>x.kind!=='hotel'),d.components.filter(x=>x.kind!=='hotel'));
 assert.throws(()=>changeDemo(next,'refund',undefined,now));
 const one=changeDemo(createDemo(id,'hotel','confirm-rejected',now),'refund',undefined,now);
 assert.equal(one.paymentState,'refunded');assert.equal(one.paid,0);assert.equal(one.status,'REFUNDED');
});
test('Phase 4 replacement priced by server and expiry enforced',()=>{
 const d=createDemo(id,'itinerary','confirm-rejected',now);
 const alt=changeDemo(d,'replace','near',now);
 assert.equal(alt.paid,1330000);assert.equal(alt.additionalPaid,30000);assert.equal(alt.status,'CONFIRMED');
 assert.deepEqual(alt.components.filter(x=>x.kind!=='hotel'),d.components.filter(x=>x.kind!=='hotel'));
 assert.match(alt.components.find(x=>x.kind==='hotel').voucher,/^HTL-/);
 const cheap=changeDemo(d,'replace','budget',now);assert.equal(cheap.paid,1240000);assert.equal(cheap.refunded,60000);
 assert.throws(()=>changeDemo(d,'replace','near',now+15*60000));
 assert.throws(()=>changeDemo(d,'replace','made-up',now));
});
test('Phase 4 reversible schedule changes leave payment and vouchers unchanged',()=>{
 const d=createDemo(id,'itinerary','success',now);
 let x=changeDemo(d,'accept-schedule',undefined,now);assert.equal(x.schedule.major,'accepted');
 x=changeDemo(x,'undo-schedule',undefined,now);assert.equal(x.schedule.major,'pending');
 x=changeDemo(x,'retain-schedule',undefined,now);assert.equal(x.schedule.major,'retained');
 x=changeDemo(x,'undo-minor',undefined,now);assert.equal(x.schedule.minor,'undone');
 x=changeDemo(x,'restore-minor',undefined,now);assert.equal(x.schedule.minor,'applied');
 assert.equal(x.schedule.history.length,5);assert.deepEqual(x.components,d.components);assert.equal(x.paid,d.paid);
 assert.throws(()=>changeDemo(createDemo(id,'hotel','success',now),'accept-schedule',undefined,now));
});
test('Phase 4 demo is default off, exact staging origin and no production booking',()=>{
 const env={PHASE4_DEMO_ENABLED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false'};
 assert.equal(demoEnabled(env,DEMO_ORIGIN),true);
 assert.equal(demoEnabled({},DEMO_ORIGIN),false);
 assert.equal(demoEnabled({...env,BOOKING_ENABLED:'true'},DEMO_ORIGIN),false);
 assert.equal(demoEnabled(env,'https://jogjatrip-itinerary.azzahraghania110.workers.dev'),false);
});
test('Phase 4 authenticated persisted demo: no PII, CAS rejects replay, cross-token denied',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase4-demo'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 const sql=readFileSync(new URL('../migrations/0006_phase4_demo_orders.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').trim();
 await DB.prepare(sql).run();
 const env={DB,PHASE4_DEMO_ENABLED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false'},token='f'.repeat(64);
 const req=(id,body,key=token,origin=DEMO_ORIGIN)=>new Request(DEMO_ORIGIN+'/api/phase4/demo-orders'+(id?'/'+id:''),{method:body?'POST':'GET',headers:{Origin:origin,'X-Interop-Token':key,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const created=await handlePhase4Demo(req(null,{source:'package',scenario:'confirm-rejected'}),env,undefined,now);
 const d=await created.json();assert.equal(created.status,201);assert.equal(d.demo,true);assert.ok(!JSON.stringify(d).includes(token));
 await assert.rejects(handlePhase4Demo(req(d.id,null,'e'.repeat(64)),env,d.id,now));
 await assert.rejects(handlePhase4Demo(req(d.id,{action:'refund',revision:0,consent:true},token,'https://other.invalid'),env,d.id,now));
 await assert.rejects(handlePhase4Demo(req(d.id,{action:'refund',revision:0,consent:true,amount:999}),env,d.id,now));
 const body={action:'refund',revision:0,consent:true};
 const results=await Promise.allSettled([handlePhase4Demo(req(d.id,body),env,d.id,now),handlePhase4Demo(req(d.id,body),env,d.id,now)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 const recovered=await (await handlePhase4Demo(req(d.id),env,d.id,now)).json();assert.equal(recovered.revision,1);assert.equal(recovered.refunded,850000);
 const row=await DB.prepare('SELECT access_hash,state_json FROM jt_phase4_demo_orders WHERE id=?').bind(d.id).first();assert.notEqual(row.access_hash,token);assert.ok(!row.state_json.includes(token));
});


import {createSimulatedPaymentAdapter} from '../src/payment-adapter.ts';
test('Phase 4 PaymentAdapter refund is policy-bound, replay-safe and cannot exceed balance',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase4-refunds'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 for(const n of ['0002_interop_holds.sql','0005_simulated_payments.sql','0007_simulated_refunds.sql'])for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 await DB.prepare("INSERT INTO jt_checkout_requests(order_id,key_hash,access_hash,request_hash,execution_mode,intent_json,offers_json,created_at) VALUES(?,?,?,?,'CONTRACT_0_2','{}','[]',?)").bind(id,'key','access','hash',new Date(now).toISOString()).run();
 const a=createSimulatedPaymentAdapter(DB,()=>true,()=>now,(_id,amount,reason)=>reason==='hotel-failure'&&amount===40000?{refundKey:'verified_hotel_0001'}:reason==='final-adjustment'?{refundKey:'verified_final_0002'}:reason==='over-refund'?{refundKey:'verified_extra_0003'}:null);
 const p=await a.create(id,100000,new Date(now+900000).toISOString());
 await assert.rejects(a.refund(p.paymentId,40000,'hotel-failure'));
 await a.settleVerifiedSimulation(p.paymentId);
 await assert.rejects(a.refund(p.paymentId,1000,'unauthorized'));
 assert.deepEqual(await a.refund(p.paymentId,40000,'hotel-failure'),{state:'partially_refunded'});
 assert.deepEqual(await a.refund(p.paymentId,40000,'hotel-failure'),{state:'partially_refunded'});
 assert.equal(await a.status(p.paymentId),'partially_refunded');
 await assert.rejects(a.refund(p.paymentId,60001,'over-refund'));
 assert.deepEqual(await a.refund(p.paymentId,60000,'final-adjustment'),{state:'refunded'});
 assert.equal(await a.status(p.paymentId),'refunded');
 await assert.rejects(a.refund(p.paymentId,1,'over-refund'));
 assert.equal((await DB.prepare('SELECT SUM(amount) AS total FROM jt_simulated_refunds WHERE payment_id=?').bind(p.paymentId).first()).total,100000);
});
test('Phase 4 demo honors excluded scope and cannot add a nonexistent hotel',()=>{
 const d=createDemo(id,'itinerary','confirm-rejected',now,['wisata','transport']);
 assert.equal(d.components.length,2);assert.ok(d.components.every(x=>x.kind!=='hotel'));
 assert.throws(()=>createDemo(id,'hotel','success',now,['transport']));
 assert.throws(()=>createDemo(id,'package','success',now,['hotel']));
});


import worker from '../src/index.ts';
test('Phase 4 mounted Worker API is disabled by default and rejects wrong origin and token',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase4-worker'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 await DB.prepare(readFileSync(new URL('../migrations/0006_phase4_demo_orders.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'').trim()).run();
 const env={DB,ASSETS:{fetch(){throw Error('No assets expected')}},PHASE4_DEMO_ENABLED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false'};
 const token='c'.repeat(64),headers={'Content-Type':'application/json','X-Interop-Token':token,Origin:DEMO_ORIGIN};
 const base=DEMO_ORIGIN+'/api/phase4/demo-orders';
 const req=()=>new Request(base,{method:'POST',headers,body:JSON.stringify({source:'hotel',scenario:'success',scope:['hotel']})});
 assert.equal((await worker.fetch(req(),{...env,PHASE4_DEMO_ENABLED:'false'})).status,404);
 assert.equal((await worker.fetch(new Request('https://jogjatrip-itinerary.azzahraghania110.workers.dev/api/phase4/demo-orders',{method:'POST',headers,body:'{}'}),env)).status,404);
 const h=await (await worker.fetch(new Request(DEMO_ORIGIN+'/api/health'),env)).json();assert.equal(h.phase4DemoEnabled,true);assert.equal(h.bookingEnabled,false);
 const r=await worker.fetch(req(),env);assert.equal(r.status,201);assert.equal(r.headers.get('cache-control'),'no-store');const d=await r.json();
 assert.equal(d.demo,true);assert.equal(d.status,'CONFIRMED');assert.equal(d.components.length,1);
 const denied=await worker.fetch(new Request(base+'/'+d.id,{headers:{'X-Interop-Token':'d'.repeat(64)}}),env);assert.equal(denied.status,404);
 const recovered=await worker.fetch(new Request(base+'/'+d.id,{headers:{'X-Interop-Token':token}}),env);assert.equal(recovered.status,200);assert.deepEqual(await recovered.json(),d);
});

test('Phase 4 schedule alternatives are scoped, logged and cannot silently replace accepted decisions',()=>{
 const d=createDemo(id,'itinerary','success',now);
 let next=changeDemo(d,'choose-alternative','other',now);
 assert.equal(next.schedule.alternative,'other');assert.equal(next.schedule.major,'pending');
 next=changeDemo(next,'accept-schedule',undefined,now);
 assert.throws(()=>changeDemo(next,'choose-alternative','near',now));
 next=changeDemo(next,'undo-schedule',undefined,now);next=changeDemo(next,'choose-alternative','near',now);
 assert.equal(next.schedule.alternative,'near');assert.equal(next.schedule.history.length,4);
 assert.deepEqual(next.components,d.components);assert.equal(next.paid,d.paid);
});
