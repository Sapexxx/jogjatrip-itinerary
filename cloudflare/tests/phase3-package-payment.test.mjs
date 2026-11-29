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


import {validatePackageApproval} from '../src/interop-package-preparation.ts';
import {calendarPackageDay} from '../src/package-swap.ts';
import {issueSimulationApproval,handleCustomerSimulation,simulationCustomerEnabled} from '../src/simulation-staging-route.ts';
import {createInteropJournal} from '../src/interop-journal.ts';
import {sha256} from '../src/core.ts';
import vm from 'node:vm';

test('Phase 3 package approval is bound to exact gross, discount, payable and material selection',async()=>{
 const q=await quoteCustomPackage({CUSTOM_BUNDLE_DISCOUNT_PERCENT_2:'5'},{items:[hotel,wisata]},async(_e,it)=>it.type==='hotel'?850000:180000);
 const approved={approvedItems:[hotel,wisata],approvedDiscount:51500,approvedTotal:978500};
 assert.deepEqual(validatePackageApproval(q,approved),{items:[hotel,wisata],gross:1030000,discount:51500,payable:978500});
 for(const patch of [{approvedTotal:1},{approvedDiscount:1},{approvedItems:[hotel,{...wisata,quantity:1}]},{approvedItems:[hotel,{...wisata,plannedStartTime:'11:00'}]}])
  assert.throws(()=>validatePackageApproval(q,{...approved,...patch}));
 assert.throws(()=>validatePackageApproval({...q,available:false},approved));
 assert.throws(()=>validatePackageApproval({...q,items:[q.items[0],q.items[0]]},approved));
});

test('Phase 3 B1 calendar fixtures: 19/20 suggest verified replacements, 25/26 unavailable; no silent booking',async()=>{
 const p={id:'fixture'},base={guests:2},hotelRow={item:hotel,required:true,available:false,amount:0},visitRow={item:wisata,required:true,available:true,amount:180000};
 let alternateCalls=0;
 const quote=async(_e,_p,input)=>{
  const day=Number(input.startDate.slice(-2)),good=input.hotelSwap?.roomId==='R2'&&[19,20].includes(day);
  return {available:good,items:[{...hotelRow,available:good,amount:good?900000:0},visitRow],pricing:{total:good?1080000:180000}};
 };
 const alternatives=async(_e,_p,input)=>{alternateCalls++;return {alternatives:[{hotelId:'H2',roomId:'R2',name:'Synthetic replacement',roomType:'Standard',available:[19,20].includes(Number(input.startDate.slice(-2))),amount:900000}]}};
 for(const day of [19,20,25,26]){
  const body={...base,startDate:'2026-12-'+day};
  const result=await calendarPackageDay({},p,body,quote,alternatives);
  assert.equal(result.state,[19,20].includes(day)?'replacement':'unavailable');
  assert.equal(result.quote.available,[19,20].includes(day));assert.equal(body.hotelSwap,undefined);
  if([19,20].includes(day)){assert.equal(result.replacement.roomId,'R2');assert.equal(result.quote.pricing.total,1080000)}else assert.equal(result.replacement,undefined);
 }
 assert.equal(alternateCalls,4);
 const unavailable=await calendarPackageDay({},p,{...base,startDate:'2026-12-19'},async()=>({available:false,items:[{...visitRow,available:false}]}),alternatives);
 assert.equal(unavailable.state,'unavailable');assert.equal(alternateCalls,4);
});

test('Phase 3 customer staging approval is scoped to exact checkout, secret, origin and expiry',async t=>{
 const origin='https://jogjatrip-stage.example.invalid',key='jt_stage_test_0000000001',token='a'.repeat(64);
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase3-customer'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');for(const n of ['0002_interop_holds.sql','0005_simulated_payments.sql'])for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 const env={DB,INTEROP_SIMULATION_EXECUTION_ENABLED:'true',INTEROP_SIMULATION_CUSTOMER_ENABLED:'true',INTEROP_STAGING_APPROVED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',INTEROP_STAGING_WORKER_ORIGIN:origin,
 HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev',
 INTEROP_SIMULATION_OPERATOR_TOKEN:'o'.repeat(40),HOTEL_PARTNER_TOKEN:'h'.repeat(40),WISATA_PARTNER_TOKEN:'w'.repeat(40),TRANSPORT_PARTNER_TOKEN:'t'.repeat(40)};
 assert.equal(simulationCustomerEnabled(env,origin),true);
 assert.equal(simulationCustomerEnabled({...env,INTEROP_SIMULATION_CUSTOMER_ENABLED:'false'},origin),false);
 const issueReq=auth=>new Request(origin+'/api/interop/simulation/approval',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({key,tokenHash:hash})});
 const hash=await sha256(token);
 await assert.rejects(issueSimulationApproval(issueReq('Bearer invalid'),env));
 const approval=(await (await issueSimulationApproval(issueReq('Bearer '+env.INTEROP_SIMULATION_OPERATOR_TOKEN),env)).json()).approval;
 const expired=(await (await issueSimulationApproval(issueReq('Bearer '+env.INTEROP_SIMULATION_OPERATOR_TOKEN),env,()=>Date.now()-31*60000)).json()).approval;
 const journal=createInteropJournal(DB),now=new Date().toISOString();
 const created=await journal.reserveCheckout(key,token,{customer:{name:'Synthetic customer',phone:'0800000000'},consent:true,source:{kind:'package',id:'custom'},paymentMode:'simulated',packagePricing:{gross:10000,discount:500,payable:9500},items:[{item:hotel,expectedTotal:10000}]},[{provider:'hotel',entityType:'lodging',resourceId:'R1',offerId:'synthetic',quantity:1,period:{startDate:hotel.checkIn,endDate:hotel.checkOut},totalPrice:10000,currency:'IDR',generatedAt:now}]);
 const id=created.checkout.orderId,headers={Origin:origin,'X-Checkout-Key':key,'X-Interop-Token':token,'X-Simulation-Approval':approval};
 let calls=0;const fetcher=async()=>{calls++;throw Error('unexpected provider request')};
 const req=(patch={},body='{}')=>new Request(origin+'/api/interop/checkouts/recover/customer-simulation/status',{method:'POST',headers:{...headers,...patch},body});
 const status=await (await handleCustomerSimulation(req(),env,'recover','status',fetcher)).json();
 assert.equal(status.orderId,id);assert.equal(status.status,'NOT_STARTED');assert.equal(status.ledgerState,'not_created');assert.equal(status.pricing.payable,9500);
 for(const patch of [{'X-Interop-Token':'b'.repeat(64)},{'X-Checkout-Key':key+'x'},{'X-Simulation-Approval':approval.slice(0,-1)+(approval.endsWith('a')?'b':'a')},{'X-Simulation-Approval':expired},{Origin:'https://other.example.invalid'}])await assert.rejects(handleCustomerSimulation(req(patch),env,'recover','status',fetcher));
 await assert.rejects(handleCustomerSimulation(req(),env,'JT-'+'b'.repeat(32),'status',fetcher));
 await assert.rejects(handleCustomerSimulation(req({},'{"paid":true}'),env,id,'confirm',fetcher));assert.equal(calls,0);
});

test('Phase 3 shared browser payment controls follow journal state, never enable pay for unknown, expired or paid',()=>{
 const window={};vm.runInNewContext(readFileSync(new URL('../web/phase3-simulation-ui.js',import.meta.url),'utf8'),{window});
 const actions=window.JTPhase3StageActions,now=Date.parse('2026-12-12T03:00:00Z'),base={verifiedBy:'D1_JOURNAL',paymentMode:'simulated',status:'AWAITING_CONFIRMATION',holdExpiresAt:'2026-12-12T03:12:00Z',ledgerState:'unpaid'};
 assert.equal(actions(base,false,now).confirm,true);
 assert.equal(actions({...base,ledgerState:'not_created'},false,now).payment,true);
 assert.equal(actions({...base,status:'NOT_STARTED',ledgerState:'not_created'},false,now).hold,true);
 for(const patch of [{status:'UNKNOWN'},{status:'PARTIAL'},{status:'CONFIRMED'},{holdExpiresAt:'2026-12-12T03:01:00Z'},{ledgerState:'paid'},{verifiedBy:'BROWSER'}])assert.equal(actions({...base,...patch},false,now).confirm,false);
 assert.equal(actions(base,true,now).confirm,false);
});


import {mockProvider,TOKEN} from './fixtures/interop-provider.mjs';
import {createInteropClient} from '../src/interop.ts';
import {simulationServiceFee} from '../src/plans.ts';
test('Phase 3 exact simulation fee policy is explicit, zero without services and never applied to legacy booking',()=>{
 const env={BOOKING_ENABLED:'false',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',SIMULATED_SERVICE_FEE_IDR:'40000'};
 assert.equal(850000+270000+180000+simulationServiceFee(env,3),1340000);
 assert.equal(simulationServiceFee(env,0),0);
 assert.equal(simulationServiceFee({...env,BOOKING_ENABLED:'true'},3),0);
 assert.equal(simulationServiceFee({...env,INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'false'},3),0);
 assert.equal(simulationServiceFee({...env,SIMULATED_SERVICE_FEE_IDR:undefined},3),0);
 assert.throws(()=>simulationServiceFee({...env,SIMULATED_SERVICE_FEE_IDR:'-1'},3));
});

test('Phase 3 customer HTTP workflow: three isolated provider fixtures, stock, ledger, scoped approval, and no duplicate confirmation',async t=>{
 const origin='https://jogjatrip-stage.example.invalid',key='jt_stage_all_three_00001',secret='e'.repeat(64);
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'phase3-all-three'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');for(const n of ['0002_interop_holds.sql','0005_simulated_payments.sql'])for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 const env={DB,INTEROP_SIMULATION_EXECUTION_ENABLED:'true',INTEROP_SIMULATION_CUSTOMER_ENABLED:'true',INTEROP_STAGING_APPROVED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',INTEROP_STAGING_WORKER_ORIGIN:origin,
 HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev',
 INTEROP_SIMULATION_OPERATOR_TOKEN:'o'.repeat(40),HOTEL_PARTNER_TOKEN:'h'.repeat(40),WISATA_PARTNER_TOKEN:'w'.repeat(40),TRANSPORT_PARTNER_TOKEN:'t'.repeat(40)};
 const kinds=['hotel','wisata','transport'],origins={hotel:env.HOTEL_API_URL,wisata:env.WISATA_API_URL,transport:env.TRANSPORT_API_URL},tokens={hotel:env.HOTEL_PARTNER_TOKEN,wisata:env.WISATA_PARTNER_TOKEN,transport:env.TRANSPORT_PARTNER_TOKEN};
 const mocks=Object.fromEntries(kinds.map(k=>[k,mockProvider(k,3,{simulatedPayment:true})]));
 for(const m of Object.values(mocks))m.advance(Date.now()-Date.parse('2026-12-01T03:00:00Z'));
 const fetcher=async(url,init)=>{
  const kind=kinds.find(k=>new URL(url).origin===origins[k]);assert.ok(kind);
  const headers=new Headers(init.headers);assert.equal(headers.get('Authorization'),'Bearer '+tokens[kind]);headers.set('Authorization','Bearer '+TOKEN);
  const response=await mocks[kind].fetcher(url,{...init,headers});
  // Fixture exposes a numeric attraction resource ID as required by production material selection.
  if(kind==='wisata'&&new URL(url).pathname.endsWith('/offers')&&response.ok){const data=await response.json();data.offers.forEach(o=>o.resourceId='1');return Response.json(data)}
  return response;
 };
 const items=[{...hotel,roomId:'R-01'},{...wisata,quantity:1},{type:'transport',vehicleId:'R-01',startDate:hotel.checkIn,endDate:hotel.checkOut,withDriver:false,plannedStartTime:'10:00',plannedEndTime:'11:00'}];
 const offers=[];
 for(const [i,k] of kinds.entries()){
  const client=createInteropClient({provider:k,baseUrl:origins[k],token:tokens[k],fetcher});
  const startDate=k==='wisata'?items[i].visitDate:hotel.checkIn;
  const result=await client.offers({startDate,...(k==='wisata'?{}:{endDate:hotel.checkOut}),quantity:1});
  const o=result.offers[0];offers.push({provider:o.provider,entityType:o.entityType,resourceId:o.resourceId,offerId:o.offerId,period:o.period,quantity:1,totalPrice:o.totalPrice,currency:o.currency,generatedAt:result.generatedAt});
 }
 const journal=createInteropJournal(DB);
 const prepared=await journal.reserveCheckout(key,secret,{customer:{name:'Synthetic customer',phone:'0800000000'},consent:true,source:{kind:'package',id:'custom'},paymentMode:'simulated',packagePricing:{gross:30000,discount:1500,payable:28500},items:items.map(item=>({item,expectedTotal:10000}))},offers);
 const id=prepared.checkout.orderId;
 const approval=(await(await issueSimulationApproval(new Request(origin+'/api/interop/simulation/approval',{method:'POST',headers:{Authorization:'Bearer '+env.INTEROP_SIMULATION_OPERATOR_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({key,tokenHash:await sha256(secret)})}),env)).json()).approval;
 const headers={Origin:origin,'X-Checkout-Key':key,'X-Interop-Token':secret,'X-Simulation-Approval':approval};
 const send=async(action)=>{const req=new Request(origin+'/api/interop/checkouts/'+id+'/customer-simulation/'+action,{method:'POST',headers,body:'{}'});return (await handleCustomerSimulation(req,env,id,action,fetcher)).json()};
 assert.equal((await send('status')).status,'NOT_STARTED');assert.deepEqual(kinds.map(k=>mocks[k].remaining()),[3,3,3]);
 assert.equal((await send('hold')).status,'AWAITING_CONFIRMATION');assert.deepEqual(kinds.map(k=>mocks[k].remaining()),[2,2,2]);
 assert.equal((await send('payment')).method,'QRIS_SIMULATED');
 assert.equal((await send('status')).ledgerState,'unpaid');
 assert.equal((await send('confirm')).status,'CONFIRMED');
 const verified=await send('status');assert.equal(verified.paymentVerified,true);assert.equal(verified.pricing.payable,28500);assert.equal(verified.ledgerState,'paid');
 assert.ok(verified.items.every(x=>x.paymentState==='paid'&&x.state==='CONFIRMED'));
 assert.equal((await send('confirm')).status,'BLOCKED');
 assert.deepEqual(kinds.map(k=>mocks[k].remaining()),[2,2,2]);
 for(const k of kinds){const calls=mocks[k].calls.filter(c=>c.method==='POST');assert.equal(calls.length,2);assert.equal(calls[1].body.payment.amount,10000)}
});
