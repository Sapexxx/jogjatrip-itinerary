import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteCustomPackage,validateCustomSelection,discountFor} from '../src/custom-package.ts';
import {projectCheckout} from '../src/interop-gateway.ts';
import {createSimulatedPaymentAdapter} from '../src/payment-adapter.ts';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync} from 'node:fs';
const hotel={type:'hotel',hotelId:'H1',roomId:'R1',checkIn:'2026-12-12',checkOut:'2026-12-14',guests:2,plannedStartTime:'14:00',plannedEndTime:'15:00'};
const wisata={type:'wisata',destinationId:1,visitDate:'2026-12-12',quantity:2,tier:'base',plannedStartTime:'09:00',plannedEndTime:'10:00'};
test('custom package rejects a single kind, injected prices and duplicates before provider calls',async()=>{
 for(const body of [{items:[hotel]},{items:[hotel,hotel]},{items:[hotel,{...wisata,price:1}]},{items:[hotel,wisata],customer:{name:'x'}}])assert.throws(()=>validateCustomSelection(body));
 let calls=0;await assert.rejects(quoteCustomPackage({}, {items:[hotel,hotel]},async()=>{calls++;return 1}));assert.equal(calls,0);
});
test('custom bundle quote applies configured server discount only when every component is available',async()=>{
 const env={CUSTOM_BUNDLE_DISCOUNT_PERCENT_2:'5'};const lookup=async(_e,x)=>x.type==='hotel'?850000:180000;
 const q=await quoteCustomPackage(env,{items:[hotel,wisata]},lookup);assert.equal(q.pricing.componentsSubtotal,1030000);assert.equal(q.pricing.bundleDiscount,51500);assert.equal(q.pricing.total,978500);assert.equal(q.available,true);
 const fail=await quoteCustomPackage(env,{items:[hotel,wisata]},async(_e,x)=>{if(x.type==='hotel')throw Error('offline');return 180000});assert.equal(fail.available,false);assert.equal(fail.pricing.bundleDiscount,0);assert.equal(discountFor({},2,100000),0);assert.throws(()=>discountFor({CUSTOM_BUNDLE_DISCOUNT_PERCENT_2:'99'},2,100000));
});
test('verified journal exposes only the shortest all-held expiry; no hold countdown for not started or unresolved',()=>{
 const checkout={orderId:'JT-'+'a'.repeat(32),externalRef:'fixture',intent:{paymentMode:'simulated'},offers:[{provider:'hotel'},{provider:'wisata'}]};
 const operations=[{itemIndex:0,operation:'HOLD',state:'SUCCEEDED',result:{reservationState:'awaiting_payment',paymentState:'unpaid',expiresAt:'2026-12-12T03:15:00Z'}},{itemIndex:1,operation:'HOLD',state:'SUCCEEDED',result:{reservationState:'awaiting_payment',paymentState:'unpaid',expiresAt:'2026-12-12T03:12:00Z'}}];
 assert.equal(projectCheckout({checkout,operations}).holdExpiresAt,'2026-12-12T03:12:00.000Z');assert.equal(projectCheckout({checkout,operations:[]}).holdExpiresAt,undefined);assert.equal(projectCheckout({checkout,operations:[operations[0],{...operations[1],state:'UNKNOWN'}]}).holdExpiresAt,undefined);
});
test('D1 simulated PaymentAdapter requires server authorization, immutable amount and valid expiry',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase3-payment'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');for(const n of ['0002_interop_holds.sql','0005_simulated_payments.sql'])for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 const id='JT-'+'a'.repeat(32);await DB.prepare("INSERT INTO jt_checkout_requests(order_id,key_hash,access_hash,request_hash,execution_mode,intent_json,offers_json,created_at) VALUES(?,?,?,?,'CONTRACT_0_2','{}','[]',?)").bind(id,'key','access','hash','2026-12-12T03:00:00Z').run();
 let now=Date.parse('2026-12-12T03:00:00Z'),settle=false;const a=createSimulatedPaymentAdapter(DB,(_id,op)=>op!=='settle'||settle,()=>now);
 const p=await a.create(id,100000,'2026-12-12T03:15:00Z');assert.equal(p.method,'QRIS_SIMULATED');assert.equal(await a.status(p.paymentId),'unpaid');await assert.rejects(a.create(id,1,'2026-12-12T03:15:00Z'));await assert.rejects(a.settleVerifiedSimulation(p.paymentId));settle=true;assert.equal(await a.settleVerifiedSimulation(p.paymentId),'paid');assert.equal(await a.settleVerifiedSimulation(p.paymentId),'paid');await assert.rejects(a.refund(p.paymentId,100000,'phase4'));
 const id2='JT-'+'b'.repeat(32);await DB.prepare("INSERT INTO jt_checkout_requests(order_id,key_hash,access_hash,request_hash,execution_mode,intent_json,offers_json,created_at) VALUES(?,?,?,?,'CONTRACT_0_2','{}','[]',?)").bind(id2,'key2','access2','hash2','2026-12-12T03:00:00Z').run();const p2=await a.create(id2,1000,'2026-12-12T03:15:00Z');now=Date.parse('2026-12-12T03:15:00Z');assert.equal(await a.status(p2.paymentId),'expired');assert.equal(await a.settleVerifiedSimulation(p2.paymentId),'expired');
});

import {eligibleSwapPool} from '../src/package-swap.ts';
test('hotel replacement pool rejects wrong area, room tier, capacity and missing source metadata',()=>{
 const p={components:[{id:'stay',kind:'hotel',required:true,hotelId:'H1',roomId:'R1'}]};
 const hotels=[{hotelId:'H1',city:'Sleman'},{hotelId:'H2',city:'Sleman'},{hotelId:'H3',city:'Bantul'},{hotelId:'H4',city:'Sleman'}];
 const rooms=[{hotelId:'H1',roomId:'R1',roomType:'Standard',capacity:2},{hotelId:'H2',roomId:'R2',roomType:'standard',capacity:2},{hotelId:'H3',roomId:'R3',roomType:'Standard',capacity:2},{hotelId:'H4',roomId:'R4',roomType:'Premium',capacity:2},{hotelId:'H2',roomId:'R5',roomType:'Standard',capacity:1}];
 assert.deepEqual(eligibleSwapPool(p,hotels,rooms,2).map(x=>x.roomId),['R2']);assert.deepEqual(eligibleSwapPool(p,hotels,rooms.slice(1),2),[]);
});


import {simulationStagingEnabled,handleSimulationStaging} from '../src/simulation-staging-route.ts';
test('Phase 3 staging execution route is default-off, pinned to staging and rejects unauthorized or client-supplied payment fields',async()=>{
 const origin='https://jogjatrip-stage.example.invalid',id='JT-'+'a'.repeat(32);
 const env={INTEROP_SIMULATION_EXECUTION_ENABLED:'true',INTEROP_STAGING_APPROVED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',INTEROP_STAGING_WORKER_ORIGIN:origin,
 HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev',
 INTEROP_SIMULATION_OPERATOR_TOKEN:'o'.repeat(40),HOTEL_PARTNER_TOKEN:'h'.repeat(40),WISATA_PARTNER_TOKEN:'w'.repeat(40),TRANSPORT_PARTNER_TOKEN:'t'.repeat(40)};
 assert.equal(simulationStagingEnabled({},origin),false);assert.equal(simulationStagingEnabled(env,origin),true);
 for(const patch of [{PAYMENT_MODE:'gateway'},{BOOKING_ENABLED:'true'},{INTEROP_STAGING_APPROVED:'false'},{HOTEL_API_URL:'https://jogjastay-hotel-service.jogjawisata.workers.dev'}])assert.equal(simulationStagingEnabled({...env,...patch},origin),false);
 assert.equal(simulationStagingEnabled(env,'https://jogjatrip-itinerary.azzahraghania110.workers.dev'),false);
 let calls=0;const fetcher=async()=>{calls++;throw Error('unexpected provider request')};
 const req=(headers={},body='{}')=>new Request(origin+'/api/interop/checkouts/'+id+'/simulation/confirm',{method:'POST',headers,body});
 await assert.rejects(handleSimulationStaging(req(),{},id,'confirm',fetcher));
 await assert.rejects(handleSimulationStaging(req(),env,id,'confirm',fetcher));
 const auth={Authorization:'Bearer '+env.INTEROP_SIMULATION_OPERATOR_TOKEN,'X-Interop-Token':'b'.repeat(64)};
 await assert.rejects(handleSimulationStaging(req(auth,'{"paid":true,"amount":1}'),env,id,'confirm',fetcher));
 await assert.rejects(handleSimulationStaging(req({...auth,Origin:'https://wrong.example.invalid'}),env,id,'confirm',fetcher));
 assert.equal(calls,0);
});


import {materializeCurated} from '../src/curated-catalog.ts';
test('curated editorial recipes resolve only real catalog IDs, cover >=12 when supported, and fail closed on drift',async()=>{
 const regions=['Kota Yogyakarta','Sleman','Bantul','Gunungkidul','Kulon Progo'];
 const hotels=regions.map((city,i)=>({hotelId:'H'+i,city,name:'Synthetic '+city}));
 const rooms=hotels.flatMap((h,i)=>[0,1,2].map(j=>({hotelId:h.hotelId,roomId:'R'+i+'-'+j,capacity:4,pricePerNight:100000*(j+1)})));
 const destinations=regions.map((region,i)=>({id:i+1,region,name:'Fixture wisata',category:'budaya sejarah alam pantai kuliner keluarga museum petualangan',price:15000}));
 const env={CUSTOM_BUNDLE_DISCOUNT_PERCENT_2:'5'};
 const a=await materializeCurated(env,hotels,rooms,destinations,2);
 const b=await materializeCurated(env,[...hotels].reverse(),[...rooms].reverse(),[...destinations].reverse(),2);
 assert.ok(a.length>=12);assert.deepEqual(a,b);assert.equal(new Set(a.map(p=>p.id)).size,a.length);
 for(const p of a){assert.ok(p.catalogVerified&&p.active);assert.ok(p.id.length<=64);for(const c of p.components){if(c.kind==='hotel')assert.ok(rooms.some(r=>r.hotelId===c.hotelId&&r.roomId===c.roomId));else assert.ok(destinations.some(d=>d.id===c.destinationId));}}
 assert.equal((await materializeCurated(env,hotels,[],destinations,2)).length,0);
 assert.equal((await materializeCurated(env,hotels,rooms,destinations,5)).length,0);
 const changed=await materializeCurated(env,hotels,rooms.filter(r=>r.roomId!==a[0].components[0].roomId),destinations,2);
 assert.ok(!changed.some(p=>p.id===a[0].id));
});
