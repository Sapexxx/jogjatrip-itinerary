import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {mockProvider,TOKEN} from './fixtures/interop-provider.mjs';
import {createInteropClient} from '../src/interop.ts';
import {createInteropJournal} from '../src/interop-journal.ts';
import {handleCustomerSimulation,issueSimulationApproval} from '../src/simulation-staging-route.ts';
import {sha256} from '../src/core.ts';
import {observePendingConfirms,readConfirmObservations} from '../src/contract03-confirm-observer.ts';

// Internal-only: all HTTP targets resolve through injected fixture fetcher.
// No public provider, Cloudflare deployment, production D1 or real payment request.
const stage='https://fixture-stage.example.invalid';
const kinds=['hotel','wisata','transport'];
const urls={hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev'};
const tokens={hotel:'h'.repeat(40),wisata:'w'.repeat(40),transport:'t'.repeat(40)};
const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const migrations=['0002_interop_holds.sql','0005_simulated_payments.sql','0007_simulated_refunds.sql','0008_contract03_line_cancellations.sql','0009_contract03_failure_refunds.sql','0010_contract03_confirm_observations.sql','0011_contract03_selection_consents.sql'];
let fixtureCount=0;
async function fixture(t,{failure=null,production=false}={}){
 const seq=++fixtureCount,secret=seq.toString(16).padStart(64,'a'),key='jt_prompt6_e2e_fixture_'+seq;
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'prompt6-e2e-'+seq}}));
 t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 for(const n of migrations)for(const sql of readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean))await DB.prepare(sql).run();
 const env={DB,INTEROP_SIMULATION_EXECUTION_ENABLED:'true',INTEROP_SIMULATION_CUSTOMER_ENABLED:'true',INTEROP_STAGING_APPROVED:'true',PAYMENT_MODE:'simulated',BOOKING_ENABLED:'false',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',INTEROP_STAGING_WORKER_ORIGIN:stage,HOTEL_API_URL:urls.hotel,WISATA_API_URL:urls.wisata,TRANSPORT_API_URL:urls.transport,INTEROP_SIMULATION_OPERATOR_TOKEN:'o'.repeat(40),HOTEL_PARTNER_TOKEN:tokens.hotel,WISATA_PARTNER_TOKEN:tokens.wisata,TRANSPORT_PARTNER_TOKEN:tokens.transport};
 const mocks=Object.fromEntries(kinds.map(k=>[k,mockProvider(k,3,{simulatedPayment:true})]));
 for(const m of Object.values(mocks))m.advance(Date.now()-Date.parse('2026-12-01T03:00:00Z'));
 const trace=[];
 const fetcher=async(url,init)=>{
  const u=new URL(url),kind=kinds.find(k=>u.origin===urls[k]); // replaced below
  assert.ok(kind,'Unapproved provider origin');
  const headers=new Headers(init.headers);
  assert.equal(headers.get('Authorization'),'Bearer '+tokens[kind]);
  assert.equal(init.redirect,'manual');
  if(init.method==='POST')trace.push({kind,path:u.pathname,method:init.method,key:headers.get('Idempotency-Key')});
  headers.set('Authorization','Bearer '+TOKEN);
  const accepted=()=>mocks[kind].fetcher(url,{...init,headers});
  const hold=u.pathname.endsWith('/holds')&&init.method==='POST',confirm=u.pathname.endsWith('/confirm')&&init.method==='POST';
  if(failure&&failure.kind===kind&&((failure.step==='HOLD'&&hold)||(failure.step==='CONFIRM'&&confirm))){
   if(failure.mode==='reject')return Response.json({code:failure.code||'NOT_AVAILABLE',message:'Synthetic deterministic rejection'},{status:409});
   if(failure.mode==='lost-after-write'){const response=await accepted();assert.ok(response.ok);throw Error('Synthetic network reply dropped after provider write')}
  }
  const response=await accepted();
  if(kind==='wisata'&&u.pathname.endsWith('/offers')&&response.ok){const body=await response.json();body.offers.forEach(o=>o.resourceId='1');return Response.json(body)}
  return response;
 };
 const start=day(12),end=day(14),visit=day(13);
 const items=[
  {type:'hotel',hotelId:'H-01',roomId:'R-01',checkIn:start,checkOut:end,guests:2},
  {type:'wisata',destinationId:1,visitDate:visit,quantity:1,tier:'base'},
  {type:'transport',vehicleId:'R-01',startDate:start,endDate:end,withDriver:false}
 ];
 const offers=[];
 for(const [i,kind] of kinds.entries()){
  const client=createInteropClient({provider:kind,baseUrl:urls[kind],token:tokens[kind],fetcher});
  const queried=await client.offers({startDate:kind==='wisata'?visit:start,...(kind==='wisata'?{}:{endDate:end}),quantity:1});
  const o=queried.offers[0];assert.equal(o.available,true);
  offers.push({provider:o.provider,entityType:o.entityType,resourceId:o.resourceId,offerId:o.offerId,period:o.period,quantity:1,totalPrice:o.totalPrice,currency:'IDR',generatedAt:queried.generatedAt});
 }
 const journal=createInteropJournal(DB);
 const intent={contractVersion:'0.3.0',...(production?{executionScope:'production'}:{}),customer:{name:'Fixture checkout',phone:'0800000000'},consent:true,source:{kind:'package',id:'custom'},paymentMode:'simulated',packagePricing:{gross:30000,discount:0,payable:30000},items:items.map(item=>({item,expectedTotal:10000}))};
 const checkout=(await journal.reserveCheckout(key,secret,intent,offers)).checkout,id=checkout.orderId;
 const approval=(await (await issueSimulationApproval(new Request(stage+'/api/interop/simulation/approval',{method:'POST',headers:{Authorization:'Bearer '+env.INTEROP_SIMULATION_OPERATOR_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({key,tokenHash:await sha256(secret)})}),env)).json()).approval;
 const headers={Origin:stage,'X-Checkout-Key':key,'X-Interop-Token':secret,'X-Simulation-Approval':approval};
 const response=(action,opts={})=>handleCustomerSimulation(new Request(stage+'/api/interop/checkouts/'+(opts.recover?'recover':id)+'/customer-simulation/'+action,{method:'POST',headers:{...headers,...opts.headers},body:opts.body??'{}'}),env,opts.recover?'recover':id,action,fetcher);
 const send=async(action,opts={})=>(await(await response(action,opts)).json());
 const status=()=>send('status',{recover:true});
 const sent=step=>trace.filter(x=>x.method==='POST'&&x.path.endsWith(step==='HOLD'?'/holds':step==='CONFIRM'?'/confirm':'/release'));
 const ledger=()=>DB.prepare('SELECT amount,state FROM jt_simulated_payments WHERE order_id=?').bind(id).first();
 return {DB,env,id,key,secret,checkout,items,offers,approval,trace,mocks,send,status,response,sent,ledger,fetcher};
}

test('E2E 3 providers: HOLD -> simulated payment -> CONFIRM -> 3 verified provider vouchers; no duplicate mutation',async t=>{
 const f=await fixture(t);
 await assert.rejects(f.response('payment'));
 assert.equal((await f.status()).status,'NOT_STARTED');
 assert.equal((await f.send('hold')).status,'AWAITING_CONFIRMATION');
 let s=await f.status();assert.equal(s.ledgerState,'not_created');assert.equal(s.paymentVerified,false);
 assert.equal(s.items.filter(i=>i.state==='HELD').length,3);
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[2,2,2]);
 const p=await f.send('payment');assert.equal(p.method,'QRIS_SIMULATED');assert.equal((await f.ledger()).amount,30000);
 s=await f.status();assert.equal(s.ledgerState,'unpaid');assert.equal(s.paymentVerified,false);assert.ok(s.items.every(i=>!i.voucher));
 const confirmed=await f.send('confirm');assert.equal(confirmed.status,'CONFIRMED');
 s=await f.status();assert.equal(s.status,'CONFIRMED');assert.equal(s.ledgerState,'paid');assert.equal(s.paymentVerified,true);
 assert.equal(s.pricing.payable,30000);assert.equal(s.pricing.discount,0);
 assert.ok(s.items.every(i=>i.state==='CONFIRMED'&&i.reservationState==='reserved'&&i.paymentState==='paid'&&i.paymentVerified&&i.voucher?.code));
 assert.equal(new Set(s.items.map(i=>i.provider+':'+i.voucher.code)).size,3); // Provider-local voucher codes may coincide across providers.
 assert.equal((await f.send('confirm')).status,'BLOCKED');
 assert.equal(f.sent('HOLD').length,3);assert.equal(f.sent('CONFIRM').length,3);assert.equal(f.sent('RELEASE').length,0);
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[2,2,2]);
});
test('E2E required HOLD rejected: earlier HOLD released, no payment/voucher and no repeated mutation',async t=>{
 const f=await fixture(t,{failure:{kind:'wisata',step:'HOLD',mode:'reject',code:'NOT_AVAILABLE'}});
 const result=await f.send('hold');assert.equal(result.status,'COMPENSATED');
 const status=await f.status();assert.equal(status.ledgerState,'not_created');assert.equal(status.paymentVerified,false);
 assert.ok(status.items.every(i=>!i.voucher));
 assert.equal(f.sent('HOLD').length,2);assert.equal(f.sent('RELEASE').length,1);assert.equal(f.sent('CONFIRM').length,0);
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[3,3,3]);
 await assert.rejects(f.response('payment'));
 assert.equal(f.sent('HOLD').length,2);
});
test('E2E lost HOLD response after remote inventory change: UNKNOWN blocks payments and blind replay',async t=>{
 const f=await fixture(t,{failure:{kind:'hotel',step:'HOLD',mode:'lost-after-write'}});
 assert.equal((await f.send('hold')).status,'UNKNOWN');
 const status=await f.status();assert.equal(status.status,'UNKNOWN');assert.equal(status.ledgerState,'not_created');assert.equal(status.items[0].voucher,undefined);
 assert.equal(f.mocks.hotel.remaining(),2);
 await assert.rejects(f.response('payment'));await assert.rejects(f.response('hold'));
 assert.equal(f.sent('HOLD').length,1);assert.equal(f.sent('CONFIRM').length,0);assert.equal(f.sent('RELEASE').length,0);
});
test('E2E failed simulated payment releases all unpaid holds and keeps stock/ledger safe',async t=>{
 const f=await fixture(t);
 assert.equal((await f.send('hold')).status,'AWAITING_CONFIRMATION');
 await f.send('payment');assert.equal((await f.status()).ledgerState,'unpaid');
 assert.equal((await f.send('fail-payment')).status,'COMPENSATED');
 const status=await f.status();assert.equal(status.status,'COMPENSATED');assert.equal(status.paymentVerified,false);
 assert.ok(status.items.every(i=>!i.voucher));
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[3,3,3]);
 assert.equal((await f.send('fail-payment')).status,'COMPENSATED');
 assert.equal(f.sent('RELEASE').length,3);assert.equal(f.sent('CONFIRM').length,0);
});
test('E2E lost CONFIRM response after remote voucher: no speculative voucher or repeat payment',async t=>{
 const f=await fixture(t,{failure:{kind:'hotel',step:'CONFIRM',mode:'lost-after-write'}});
 await f.send('hold');await f.send('payment');
 assert.equal((await f.send('confirm')).status,'UNKNOWN');
 const status=await f.status();
 assert.equal(status.status,'UNKNOWN');assert.equal(status.ledgerState,'paid');assert.equal(status.paymentVerified,false);
 assert.ok(status.items.every(i=>!i.voucher),'Unverified voucher must not be published');
 await assert.rejects(f.response('confirm'));await assert.rejects(f.response('fail-payment'));
 assert.equal(f.sent('CONFIRM').length,1);assert.equal(f.sent('RELEASE').length,0);
 assert.equal(f.mocks.hotel.remaining(),2);
});
test('E2E read-only provider GET records evidence after lost CONFIRM without issuing a second POST',async t=>{
 const f=await fixture(t,{failure:{kind:'hotel',step:'CONFIRM',mode:'lost-after-write'}});
 await f.send('hold');await f.send('payment');assert.equal((await f.send('confirm')).status,'UNKNOWN');
 const lock=await f.DB.prepare('SELECT expires_ms FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 assert.ok(Number.isFinite(lock?.expires_ms));
 const client=createInteropClient({provider:'hotel',baseUrl:urls.hotel,token:tokens.hotel,fetcher:f.fetcher});
 const checked=await observePendingConfirms(f.DB,{hotel:client},()=>lock.expires_ms+2000);
 assert.equal(checked.confirmedEvidence,1);
 const observations=await readConfirmObservations(f.DB,f.id,3);
 assert.equal(observations.length,1);assert.equal(observations[0].state,'CONFIRMED_EVIDENCE');
 const status=await f.status();assert.equal(status.status,'UNKNOWN');assert.ok(status.items.every(x=>!x.voucher));
 assert.equal(f.sent('CONFIRM').length,1);assert.equal(f.sent('HOLD').length,3);
 // Evidence does not independently authorize another CONFIRM; operator reconciliation remains a separate gated action.
});
test('Browser recovery gate trusts only complete, safe D1 evidence and never retries UNKNOWN',()=>{
 const src=readFileSync(new URL('../web/checkout-simulation.js',import.meta.url),'utf8'),window={};
 vm.runInNewContext(src,{window});const safe=window.JTPhase3StageRecoveryVerified,actions=window.JTPhase3StageActions;
 const now=Date.parse('2027-01-12T03:00:00Z');
 const base={verifiedBy:'D1_JOURNAL',paymentMode:'simulated',ledgerState:'not_created',status:'NOT_STARTED',items:[{state:'NOT_STARTED'},{state:'NOT_STARTED'}]};
 assert.equal(safe(base,now),true);
 const held={...base,status:'AWAITING_CONFIRMATION',holdExpiresAt:new Date(now+600000).toISOString(),items:[{state:'HELD',reservationState:'awaiting_payment',paymentState:'unpaid'},{state:'HELD',reservationState:'awaiting_payment',paymentState:'unpaid'}]};
 assert.equal(safe(held,now),true);
 assert.equal(safe({...held,ledgerState:'unpaid'},now),true);
 assert.equal(safe({...held,holdExpiresAt:new Date(now+90000).toISOString()},now),false);
 assert.equal(safe({...held,items:[held.items[0],{state:'UNKNOWN'}]},now),false);
 assert.equal(safe({...held,verifiedBy:'BROWSER'},now),false);
 assert.equal(safe({...held,status:'PARTIAL'},now),false);
 assert.equal(safe({...held,ledgerState:'paid'},now),false);
 const complete={...base,status:'CONFIRMED',ledgerState:'paid',paymentVerified:true,items:[{state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true},{state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true}]};
 assert.equal(safe(complete,now),true);
 assert.equal(safe({...complete,paymentVerified:false},now),false);
 assert.equal(safe({...complete,items:[complete.items[0],{state:'UNKNOWN'}]},now),false);
 assert.equal(actions(held,false,now).payment,true);
 assert.equal(actions({...held,status:'UNKNOWN'},false,now).payment,false);
});
test('UI fixture: HOLD lost response recovers via D1 status, then payment, CONFIRM and three displayed vouchers',async()=>{
 const src=readFileSync(new URL('../web/checkout-simulation.js',import.meta.url),'utf8');
 const nodes=new Map();
 class Node {
  constructor(id=''){this.id=id;this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.children=[];this.onclick=null;this._html='';}
  set innerHTML(value){this._html=value;for(const match of value.matchAll(/id="([^"]+)"/g))get(match[1]);}
  get innerHTML(){return this._html}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  addEventListener(){}
  setAttribute(){}
  querySelector(selector){return get('selector-'+selector)}
  closest(selector){return get('label-'+this.id)}
  select(){}
 }
 function get(id){if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id)}
 const doc={getElementById:get,createElement:tag=>new Node(tag)};
 const storage=new Map(),localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value)),removeItem:key=>storage.delete(key)};
 const context={mode:'package',id:'custom',valid:true,quote:{available:true,items:kinds.map(type=>({item:{type}})),pricing:{total:30000,bundleDiscount:0}}};
 const id='JT-'+'a'.repeat(32),key='jt_prompt6_ui_checkout_01',token='b'.repeat(64),approval='fixture-scoped-approval';
 let phase='NOT_STARTED',loseHold=true,holdPosts=0,paymentPosts=0,confirmPosts=0;
 const view=()=>{
  const held=['HELD','PAYMENT','CONFIRMED'].includes(phase),paid=phase==='CONFIRMED';
  return {orderId:id,verifiedBy:'D1_JOURNAL',paymentMode:'simulated',source:{kind:'package',id:'custom'},status:paid?'CONFIRMED':held?'AWAITING_CONFIRMATION':'NOT_STARTED',ledgerState:paid?'paid':phase==='PAYMENT'?'unpaid':'not_created',paymentVerified:paid,holdExpiresAt:held?new Date(Date.now()+600000).toISOString():undefined,pricing:{payable:30000,discount:0},items:kinds.map((provider,i)=>paid?{provider,state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true,voucher:{code:provider.toUpperCase()+'-FIXTURE-'+i}}:held?{provider,state:'HELD',reservationState:'awaiting_payment',paymentState:'unpaid',paymentVerified:false}:{provider,state:'NOT_STARTED',paymentVerified:false})};
 };
 const fetcher=async(path,opts)=>{
  assert.equal(opts.method,'POST');assert.equal(opts.headers['X-Interop-Token'],token);
  if(path.endsWith('/recover/customer-simulation/status'))return Response.json(view());
  if(path.endsWith('/customer-simulation/hold')){holdPosts++;phase='HELD';if(loseHold){loseHold=false;throw Error('fixture transport: reply lost')}return Response.json({status:'AWAITING_CONFIRMATION'})}
  if(path.endsWith('/customer-simulation/payment')){paymentPosts++;phase='PAYMENT';return Response.json({method:'QRIS_SIMULATED'})}
  if(path.endsWith('/customer-simulation/confirm')){confirmPosts++;phase='CONFIRMED';return Response.json({status:'CONFIRMED'})}
  throw Error('unexpected fixture fetch '+path);
 };
 let heldSnapshot=null;
 const window={document:doc,localStorage,fetch:fetcher,crypto:globalThis.crypto,navigator:{clipboard:{writeText:async()=>{}}},setInterval(){},JTUXDialog:{confirm:async()=>true},JTPhase3Checkout:{simulationContext:()=>context,showVerifiedHold:v=>{heldSnapshot=v}}};
 // Use the actual Prompt 6 status vocabulary rather than incomplete mocks.
 vm.runInNewContext(readFileSync(new URL('../web/order-status.js',import.meta.url),'utf8'),{window});
 vm.runInNewContext(src,{window,Date,Response,JSON,money:n=>String(n)});
 window.JTPhase3SimulationUI.open(context);
 window.JTPhase3SimulationUI.setEnabled(true);
 get('jtStageKey').value=key;get('jtStageToken').value=token;get('jtStageApproval').value=approval;
 window.JTPhase3SimulationUI.setEnabled(true);
 await get('jtStageStatus').onclick();
 assert.equal(get('jtStageHold').disabled,false,JSON.stringify({stageStatus:get('jtStageResult').textContent,guide:get('jtStageGuide').textContent,statusButton:get('jtStageStatus').disabled,panelHidden:get('jtPlanCheckoutPanel').children[0]?.hidden,key:get('jtStageKey').value,tokenLength:get('jtStageToken').value.length,approval:get('jtStageApproval').value,fetchPhase:phase}));assert.equal(get('jtStageHold').hidden,false);
 await get('jtStageHold').onclick();
 assert.equal(storage.get('jt_phase3_stage_uncertain_'+key),'1');
 assert.equal(get('jtStagePayment').hidden,true);
 await get('jtStageStatus').onclick();
 assert.equal(storage.has('jt_phase3_stage_uncertain_'+key),false);
 assert.equal(get('jtStagePayment').disabled,false);assert.equal(get('jtStagePayment').hidden,false);
 assert.equal(holdPosts,1,'Do not repeat uncertain HOLD after D1 recovery');
 await get('jtStagePayment').onclick();
 assert.equal(get('jtStagePay').hidden,false);assert.equal(get('jtStagePay').disabled,false);
 const voucherNodes=()=>get('jtStageItems').children.flatMap(row=>row.children||[]).filter(x=>x.textContent.startsWith('Voucher dari'));
  assert.equal(voucherNodes().length,0);
 await get('jtStagePay').onclick();
 assert.equal(heldSnapshot.status,'CONFIRMED');assert.equal(heldSnapshot.paymentVerified,true);
 assert.equal(voucherNodes().length,3);
 assert.equal(holdPosts,1);assert.equal(paymentPosts,1);assert.equal(confirmPosts,1);
 assert.equal(get('jtStagePay').hidden,true,'No second CONFIRM button after payment verified');
});

/** Production executor candidate is exercised ONLY through local D1 and a translated
 * fixture fetcher; the real facade stays disabled even with fully populated flags. */
const prodOrigin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const prodUrls={hotel:'https://jogjastay-hotel-service.jogjawisata.workers.dev',wisata:'https://jogjawisata-service.vercel.app',transport:'https://jogjatrans-service.jogjawisata.workers.dev'};
const recoveryOperator='recovery-fixture-secret-'.padEnd(40,'r');
function productionFixtureEnv(f){return {...f.env,PRODUCTION_RECOVERY_OPERATOR_TOKEN:recoveryOperator,BOOKING_ENABLED:'true',BOOKING_EVENT_SCOPE:'production',PRODUCTION_RELEASE_APPROVED:'true',INTEROP_STAGING_APPROVED:'false',INTEROP_SIMULATION_EXECUTION_ENABLED:'false',INTEROP_SIMULATION_CUSTOMER_ENABLED:'false',PHASE4_DEMO_ENABLED:'false',INTEROP_CONTRACT03_PRICING_ENABLED:'true',INTEROP_CONTRACT03_CHECKOUT_ENABLED:'true',INTEROP_LOG_ENABLED:'true',BOOKING_EVENT_ENABLED:'true',INTEROP_MONITOR_ENABLED:'true',SINGLE_SERVICE_BUILDER_ENABLED:'true',HOTEL_API_URL:prodUrls.hotel,WISATA_API_URL:prodUrls.wisata,TRANSPORT_API_URL:prodUrls.transport,WISATA_NEW_PARTNER_TOKEN:tokens.wisata,BOOKING_EVENT_OPERATOR_TOKEN:'1'.repeat(40),BOOKING_EVENT_HOTEL_TOKEN:'2'.repeat(40),BOOKING_EVENT_TRANSPORT_TOKEN:'3'.repeat(40),BOOKING_EVENT_WISATA_TOKEN:'4'.repeat(40),INTEROP_LOG_READ_TOKEN:'5'.repeat(40),INTEROP_LOG_HOTEL_TOKEN:'6'.repeat(40),INTEROP_LOG_TRANSPORT_TOKEN:'7'.repeat(40),INTEROP_LOG_WISATA_TOKEN:'8'.repeat(40)}}
function productionRequest(f,action,opts={}){return new Request(prodOrigin+'/api/internal-fixture/'+action,{method:'POST',headers:{Origin:prodOrigin,'X-Checkout-Key':f.key,'X-Interop-Token':f.secret,...opts.headers},body:opts.body??'{}'})}
function productionFixtureTransport(f,contract='0.3.0'){return async(url,init)=>{const u=new URL(url),kind=kinds.find(k=>u.origin===prodUrls[k]);assert.ok(kind,'unexpected provider origin');const translated=new URL(u.pathname+u.search,urls[kind]);const r=await f.fetcher(translated.toString(),init);if(u.pathname.endsWith('/capabilities')&&r.ok){const data=await r.json();return Response.json({...data,contract})}return r}}
test('production executor facade remains fail-closed with all configured flags and no provider calls',async t=>{
 const {createProductionCheckoutExecutor}=await import('../src/contract03-production-executor.ts');
 const f=await fixture(t,{production:true}),env=productionFixtureEnv(f);let calls=0;
 const x=createProductionCheckoutExecutor(env,async()=>{calls++;throw Error('live transport forbidden')});
 await assert.rejects(x.action(productionRequest(f,'hold'),f.id,'hold'),e=>e.code==='PRODUCTION_RELEASE_NOT_AUTHORIZED');
 await assert.rejects(x.action(productionRequest(f,'status'),f.id,'status'),e=>e.code==='PRODUCTION_RELEASE_NOT_AUTHORIZED');
 assert.equal(calls,0);assert.equal(f.trace.length,0);
});
test('production candidate: pinned origins, owner credentials, exact zero-discount payment and verified vouchers',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts');const f=await fixture(t,{production:true});
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),productionFixtureTransport(f),()=>true);
 await assert.rejects(x.action(productionRequest(f,'hold',{headers:{Origin:'https://evil.invalid'}}),f.id,'hold'),e=>e.code==='INVALID_CHECKOUT_ORIGIN');
 await assert.rejects(x.action(productionRequest(f,'hold',{headers:{'X-Interop-Token':'b'.repeat(64)}}),f.id,'hold'));
 await assert.rejects(x.action(productionRequest(f,'hold',{body:'{"amount":1}'}),f.id,'hold'),e=>e.code==='INVALID_ACTION_BODY');
 assert.equal(f.trace.length,0);
 const run=async action=>(await(await x.action(productionRequest(f,action),f.id,action)).json());
 await assert.rejects(run('payment'));assert.equal((await run('hold')).status,'AWAITING_CONFIRMATION');
 await run('payment');assert.equal((await f.ledger()).amount,30000);
 assert.equal((await run('confirm')).status,'CONFIRMED');const view=await run('status');
 assert.equal(view.pricing.payable,30000);assert.equal(view.pricing.discount,0);assert.equal(view.pricing.serviceFee,0);assert.equal(view.ledgerState,'paid');assert.ok(view.items.every(i=>i.voucher?.code&&i.paymentVerified));assert.equal(f.sent('HOLD').length,3);assert.equal(f.sent('CONFIRM').length,3);
 await run('confirm');assert.equal(f.sent('CONFIRM').length,3);
});
test('production candidate refuses legacy capability before any HOLD, even after local preparation',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts');const f=await fixture(t,{production:true});
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),productionFixtureTransport(f,'0.2.0'),()=>true);
 await assert.rejects(x.action(productionRequest(f,'hold'),f.id,'hold'),e=>e.code==='PROVIDER_CONTRACT03_NOT_READY');assert.equal(f.trace.length,0);assert.equal(await f.ledger(),null);
});

test('production candidate refuses unscoped historical or staging checkout without calling providers',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts');const f=await fixture(t);let calls=0;
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),async()=>{calls++;throw Error('network forbidden')},()=>true);
 await assert.rejects(x.action(productionRequest(f,'hold'),f.id,'hold'),e=>e.code==='PRODUCTION_INTENT_INVALID');assert.equal(calls,0);
});

test('production candidate failed payment releases stock, without duplicate release or charge',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true});
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),productionFixtureTransport(f),()=>true);
 const run=async a=>(await(await x.action(productionRequest(f,a),f.id,a)).json());
 assert.equal((await run('hold')).status,'AWAITING_CONFIRMATION');await run('payment');
 assert.equal((await run('fail-payment')).status,'COMPENSATED');
 assert.equal((await run('status')).paymentVerified,false);assert.equal((await f.ledger()).state,'unpaid');
 await run('fail-payment');assert.equal(f.sent('RELEASE').length,3);assert.equal(f.sent('CONFIRM').length,0);
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[3,3,3]);
});
test('production maintenance expires unpaid holds using provider proof; never sends a second release',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true});let clock=Date.now();
 const env={...productionFixtureEnv(f),INTEROP_CONTRACT03_MAINTENANCE_ENABLED:'true',INTEROP_CONTRACT03_CANCEL_ENABLED:'true'};
 const x=createProductionExecutorCandidate(env,productionFixtureTransport(f),()=>true,()=>clock);
 const run=async a=>(await(await x.action(productionRequest(f,a),f.id,a)).json());
 await run('hold');await run('payment');
 clock+=16*60000;for(const m of Object.values(f.mocks))m.advance(16*60000);
 await assert.rejects(run('payment'));assert.equal((await run('status')).ledgerState,'expired');
 const m=await x.maintain();assert.equal(m.cleaned,1);assert.equal((await run('status')).status,'COMPENSATED');
 assert.equal((await x.maintain()).candidates,0);assert.equal(f.sent('CONFIRM').length,0);assert.equal(f.sent('RELEASE').length,0);
 assert.deepEqual(kinds.map(k=>f.mocks[k].remaining()),[3,3,3]);
});
test('production recovery observes lost CONFIRM without replay; trusted operator only can reconcile expired fence',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true,failure:{kind:'hotel',step:'CONFIRM',mode:'lost-after-write'}});let clock=Date.now();
 const env={...productionFixtureEnv(f),INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED:'true'};
 const x=createProductionExecutorCandidate(env,productionFixtureTransport(f),()=>true,()=>clock);
 const run=async a=>(await(await x.action(productionRequest(f,a),f.id,a)).json());
 await run('hold');await run('payment');assert.equal((await run('confirm')).status,'UNKNOWN');
 const lock=await f.DB.prepare('SELECT fence,expires_ms FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 clock=lock.expires_ms+2000;
 assert.equal((await x.observe()).confirmedEvidence,1);
 const view=await run('status');assert.equal(view.status,'UNKNOWN');assert.equal(view.observations[0].state,'CONFIRMED_EVIDENCE');
 await assert.rejects(x.reconcileForOperator(operatorRequest(f,'POST'),f.id,lock.fence,async()=>false),e=>e.code==='QUIESCENCE_REQUIRED');
 await assert.rejects(run('confirm'));
 const recovery=await x.reconcileForOperator(operatorRequest(f,'POST'),f.id,lock.fence,async()=>true);assert.equal(recovery.status,'PARTIAL');
 assert.equal(f.sent('CONFIRM').length,1);assert.equal(f.sent('RELEASE').length,0);assert.equal((await f.ledger()).amount,30000);
});

function operatorRequest(f,method='GET',overrides={}){
 return new Request(prodOrigin+'/api/interop/production/operator/'+f.id+'/observations',{method,headers:{Authorization:'Bearer '+recoveryOperator,'X-Interop-Token':f.secret,...overrides}});
}
test('production recovery staff credential is isolated; observation is owner-scoped read-only',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true});
 const env={...productionFixtureEnv(f),INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED:'true'};
 let calls=0;const forbidden=async()=>{calls++;throw Error('network forbidden')};
 const x=createProductionExecutorCandidate(env,forbidden,()=>true);
 await assert.rejects(x.inspectForOperator(operatorRequest(f,'GET',{Authorization:'Bearer '+tokens.hotel}),f.id),e=>e.code==='OPERATOR_AUTH_REQUIRED');
 await assert.rejects(x.inspectForOperator(operatorRequest(f,'GET',{Origin:prodOrigin}),f.id),e=>e.code==='INVALID_OPERATOR_REQUEST');
 await assert.rejects(x.inspectForOperator(operatorRequest(f,'GET',{'X-Interop-Token':'b'.repeat(64)}),f.id));
 await assert.rejects(createProductionExecutorCandidate({...env,PRODUCTION_RECOVERY_OPERATOR_TOKEN:tokens.hotel},forbidden,()=>true).inspectForOperator(operatorRequest(f,'GET',{Authorization:'Bearer '+tokens.hotel}),f.id),e=>e.code==='OPERATOR_AUTH_REQUIRED');
 const v=await(await x.inspectForOperator(operatorRequest(f),f.id)).json();
 assert.deepEqual(Object.keys(v).sort(),['lock','observations','orderId']);assert.equal(v.orderId,f.id);assert.equal(calls,0);assert.equal(f.trace.length,0);
 await assert.rejects(x.reconcileForOperator(operatorRequest(f,'POST'),f.id,1,async()=>{throw Error('must not verify missing fence')}),e=>e.code==='RECOVERY_NOT_AVAILABLE');
});
test('production one-click payment uses immutable total and never repeats a paid action',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true});
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),productionFixtureTransport(f),()=>true);
 const run=async a=>(await(await x.action(productionRequest(f,a),f.id,a)).json());
 await assert.rejects(run('pay-and-confirm'));assert.equal(await f.ledger(),null);
 await run('hold');assert.equal((await run('pay-and-confirm')).status,'CONFIRMED');
 assert.equal((await f.ledger()).amount,30000);assert.equal((await f.ledger()).state,'paid');
 await assert.rejects(run('pay-and-confirm'),e=>e.code==='PAYMENT_ALREADY_PROCESSED');
 assert.equal(f.sent('CONFIRM').length,3);assert.equal(f.sent('HOLD').length,3);
 const status=await run('status');assert.ok(status.items.every(i=>i.paymentVerified&&i.voucher?.code));
});

test('production browser VM with actual local D1 executor: one payment action, lost HTTP response, status-only recovery',async t=>{
 const {createProductionExecutorCandidate}=await import('../src/contract03-production-executor.ts'),f=await fixture(t,{production:true});
 const x=createProductionExecutorCandidate(productionFixtureEnv(f),productionFixtureTransport(f),()=>true);
 const nodes=new Map();
 class Node{
  constructor(id=''){this.id=id;this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.children=[];this._html='';}
  set innerHTML(value){this._html=value;for(const match of value.matchAll(/id="([^"]+)"/g))get(match[1]);}
  get innerHTML(){return this._html}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  addEventListener(){}
  setAttribute(){}
  querySelector(selector){return get('selector-'+selector)}
  closest(selector){return get('label-'+this.id)}
  select(){}
 }
 function get(id){if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id)}
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const context={mode:'package',id:'custom',valid:true,quote:{available:true,items:f.items.map(item=>({item,amount:10000})),pricing:{total:30000,bundleDiscount:0}}};
 storage.setItem('jt_phase3_package_pending_v1',JSON.stringify({id:'custom',key:f.key,orderId:f.id,state:'PREPARED',executionScope:'production'}));
 let lost=true,latest=null;const paths=[];
 const fetcher=async(path,opts)=>{
  assert.match(path,/^\/api\/interop\/production\/checkouts\/(?:recover|JT-[a-f0-9]{32})\/(?:status|hold|pay-and-confirm)$/);
  assert.equal(opts.method,'POST');assert.equal(opts.headers['X-Interop-Token'],f.secret);assert.equal(opts.headers['X-Checkout-Key'],f.key);
  assert.equal(Object.hasOwn(opts.headers,'X-Simulation-Approval'),false);
  const [,id,action]=path.match(/\/checkouts\/([^/]+)\/([^/]+)$/);paths.push(action);
  if(action!=='status')assert.equal(storage.getItem('jt_phase3_stage_uncertain_'+f.key),'1','browser locks before mutating network call');
  const res=await x.action(new Request(prodOrigin+path,{method:'POST',headers:{Origin:prodOrigin,...opts.headers},body:opts.body}),id,action);
  if(action==='pay-and-confirm'&&lost){lost=false;throw Error('browser response deliberately lost after successful execution')}
  return res;
 };
 const window={document:{getElementById:get,createElement:tag=>new Node(tag)},localStorage:storage,fetch:fetcher,crypto:globalThis.crypto,navigator:{clipboard:{writeText:async()=>{}}},setInterval(){},JTContract03CheckoutEnabled:true,JTContract03PricingEnabled:true,JTUXDialog:{confirm:async()=>true},JTPhase3Checkout:{simulationContext:()=>context,showVerifiedHold:v=>{latest=v}}};
 vm.runInNewContext(readFileSync(new URL('../web/order-status.js',import.meta.url),'utf8'),{window});
 vm.runInNewContext(readFileSync(new URL('../web/checkout-simulation.js',import.meta.url),'utf8'),{window,Date,Response,JSON,money:n=>String(n)});
 window.JTPhase3SimulationUI.open(context);window.JTPhase3SimulationUI.setEnabled(true,true);
 get('jtStageToken').value=f.secret;window.JTPhase3SimulationUI.setEnabled(true,true);
 await get('jtStageStatus').onclick();assert.equal(get('jtStageHold').hidden,false);
 await get('jtStageHold').onclick();assert.equal(latest.status,'AWAITING_CONFIRMATION');
 assert.equal(get('jtStagePayment').hidden,true);assert.equal(get('jtStagePay').hidden,false);
 await get('jtStagePay').onclick();assert.equal((await f.ledger()).state,'paid');assert.equal((await f.ledger()).amount,30000);
 assert.equal(storage.getItem('jt_phase3_stage_uncertain_'+f.key),'1');assert.equal(get('jtStagePay').hidden,true);
 await get('jtStagePay').onclick();assert.equal(paths.filter(x=>x==='pay-and-confirm').length,1);
 await get('jtStageStatus').onclick();assert.equal(latest.status,'CONFIRMED');assert.equal(latest.paymentVerified,true);
 assert.equal(storage.getItem('jt_phase3_stage_uncertain_'+f.key),null);assert.equal(get('jtStagePay').hidden,true);
 const vouchers=get('jtStageItems').children.flatMap(row=>row.children||[]).filter(x=>x.textContent.startsWith('Voucher dari'));
 assert.equal(vouchers.length,3);assert.equal(f.sent('CONFIRM').length,3);assert.equal(f.sent('HOLD').length,3);
 assert.equal([...store.values()].some(s=>s.includes(f.secret)),false);
});
