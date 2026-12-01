import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {createInteropJournal} from '../src/interop-journal.ts';
import {createHoldSaga} from '../src/interop-saga.ts';
import {createInteropReadGateway} from '../src/interop-gateway.ts';
import {InteropError,createInteropClient} from '../src/interop.ts';
import {mockProvider,TOKEN} from './fixtures/interop-provider.mjs';

const access='c'.repeat(64),time=Date.parse('2026-12-01T03:00:00Z');
const items={
 hotel:{type:'hotel',hotelId:'H-01',roomId:'RM-01',checkIn:'2026-12-12',checkOut:'2026-12-14',guests:2},
 transport:{type:'transport',vehicleId:'R-01',startDate:'2026-12-12',endDate:'2026-12-14',withDriver:false},
 wisata:{type:'wisata',destinationId:101,visitDate:'2026-12-13',quantity:1,tier:'base'}
};
const wanted=(types)=>({customer:{name:'Synthetic I4 Customer',phone:'0800000000'},consent:true,source:{kind:'cart'},
 items:types.map(kind=>({item:items[kind],expectedTotal:10000}))});
function offered(kind,id='opaque-fixture'){
 return {provider:kind,entityType:kind==='transport'?'vehicle_rental':kind==='hotel'?'lodging':'tourist_attraction',resourceId:kind==='hotel'?'RM-01':kind==='transport'?'R-01':'101',offerId:id,
 quantity:1,period:{startDate:kind==='wisata'?'2026-12-13':'2026-12-12',endDate:kind==='wisata'?'2026-12-13':'2026-12-14'},
 totalPrice:10000,currency:'IDR',generatedAt:'2026-12-01T03:00:00Z'};
}
const sql=n=>readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8');
async function fixture(t,types=['transport'],paymentMode=undefined,overrides={}){
 let clock=time;
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,
  script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'i4-local'}}));
 t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');
 for(const n of ['0001_init.sql','0002_interop_holds.sql']){
  for(const s of sql(n).replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(s).run();
 }
 const journal=createInteropJournal(db,{now:()=>clock,leaseMs:1000});
 const key='checkout_i4_'+types.join('_')+'_0001';
 const created=await journal.reserveCheckout(key,access,{...wanted(types),...(paymentMode?{paymentMode}:{}),...overrides},types.map(k=>offered(k)));
 return {db,journal,id:created.checkout.orderId,token:access,advance:ms=>{clock+=ms},now:()=>clock};
}
function fake(kind,opts={}){
 const calls={hold:0,confirm:0,release:0,getHold:0,keys:[]};
 let state='awaiting_payment',storedBody;
 const holdId='H-'+kind;
 const client={
  async hold(body,key){
   calls.hold++;calls.keys.push(key);
   if(opts.holdError)throw opts.holdError;
   storedBody=structuredClone(body);
   return {holdId,offerId:body.offerId,externalRef:body.externalRef,reservationState:'awaiting_payment',
    paymentState:'unpaid',totalPrice:opts.price??10000,currency:'IDR',
    expiresAt:new Date(time+(opts.ttlMs??15*60000)).toISOString()};
  },
  async confirm(id,key){
   calls.confirm++;calls.keys.push(key);
   if(opts.confirmError){if(opts.remoteConfirmed)state='reserved';throw opts.confirmError}
   assert.equal(id,holdId);state='reserved';
   return {holdId,reservationState:'reserved',paymentState:'unpaid',voucher:{code:'V-'+kind,note:'fixture'}};
  },
  async release(id,key){
   calls.release++;calls.keys.push(key);
   if(opts.releaseError)throw opts.releaseError;
   assert.equal(id,holdId);state='cancelled';
   return {holdId,reservationState:'cancelled'};
  },
  async getHold(id){
   calls.getHold++;assert.equal(id,holdId);
   return {holdId,offerId:storedBody?.offerId,externalRef:storedBody?.externalRef,currency:'IDR',totalPrice:opts.price??10000,expiresAt:state==='reserved'||state==='cancelled'?null:new Date(time+15*60000).toISOString(),reservationState:state,...(opts.omitPayment?{}:{paymentState:'unpaid'}),
    ...(state==='reserved'?{voucher:{code:'V-'+kind,note:'fixture'}}:{})};
  }
 };
 return {client,calls};
}
const error=(provider,operation,status,code,unknown=true)=>new InteropError(provider,operation,status,code,unknown);
const run=(f,clients,minTtlMs=60000)=>createHoldSaga(f.journal,clients,{now:f.now,minTtlMs,authorizeRecovery:async()=>true,authorizeHold:async()=>true,authorizeConfirm:async()=>true});
async function operations(f){return (await f.journal.readJournal(f.id,f.token)).operations}

test('I4: all holds recorded, explicit confirm, no payment inference',async t=>{
 const f=await fixture(t,['transport','wisata']),a=fake('transport'),b=fake('wisata'),s=run(f,{transport:a.client,wisata:b.client});
 const h=await s.hold(f.id,f.token);
 assert.equal(h.status,'AWAITING_CONFIRMATION');assert.equal(h.completed,2);
 const c=await s.confirm(f.id,f.token);assert.equal(c.status,'CONFIRMED');assert.equal(c.completed,2);
 assert.equal(a.calls.hold,1);assert.equal(b.calls.hold,1);assert.equal(a.calls.confirm,1);assert.equal(b.calls.confirm,1);
 assert.equal((await operations(f)).filter(o=>o.state==='SUCCEEDED').length,4);
 assert.equal((await s.confirm(f.id,f.token)).status,'BLOCKED');
});
test('I4: definitive second hold rejection reverses first hold',async t=>{
 const f=await fixture(t,['transport','wisata']),a=fake('transport'),b=fake('wisata',{holdError:error('wisata','hold',409,'NOT_AVAILABLE',false)});
 const r=await run(f,{transport:a.client,wisata:b.client}).hold(f.id,f.token);
 assert.equal(r.status,'COMPENSATED');assert.equal(a.calls.release,1);assert.equal(b.calls.release,0);
 assert.deepEqual((await operations(f)).map(o=>o.operation+':'+o.state),['HOLD:SUCCEEDED','RELEASE:SUCCEEDED','HOLD:REJECTED']);
});
test('I4: ambiguous second hold must not compensate or retry',async t=>{
 const f=await fixture(t,['transport','wisata']),a=fake('transport'),b=fake('wisata',{holdError:error('wisata','hold',504,'UPSTREAM_TIMEOUT')});
 const s=run(f,{transport:a.client,wisata:b.client});
 const r=await s.hold(f.id,f.token);
 assert.equal(r.status,'UNKNOWN');assert.equal(a.calls.release,0);assert.equal(b.calls.hold,1);
 assert.equal((await operations(f)).find(o=>o.provider==='wisata').state,'UNKNOWN');
 await assert.rejects(s.hold(f.id,f.token));
 assert.equal(b.calls.hold,1);
});
test('I4: changed provider price is recorded then compensated',async t=>{
 const f=await fixture(t),a=fake('transport',{price:12000}),s=run(f,{transport:a.client});
 const r=await s.hold(f.id,f.token);assert.equal(r.status,'COMPENSATED');
 assert.equal(a.calls.release,1);
 assert.equal((await operations(f)).find(o=>o.operation==='HOLD').result.totalPrice,12000);
});
test('I4: short hold TTL triggers compensation',async t=>{
 const f=await fixture(t),a=fake('transport',{ttlMs:30000});
 const r=await run(f,{transport:a.client}).hold(f.id,f.token);
 assert.equal(r.status,'COMPENSATED');assert.equal(a.calls.release,1);
});
test('I4: unknown compensation stops without claiming rollback',async t=>{
 const f=await fixture(t),a=fake('transport',{price:12000,releaseError:error('transport','release',504,'UPSTREAM_TIMEOUT')});
 const r=await run(f,{transport:a.client}).hold(f.id,f.token);
 assert.equal(r.status,'UNKNOWN');assert.equal(a.calls.release,1);
 assert.equal((await operations(f)).find(o=>o.operation==='RELEASE').state,'UNKNOWN');
});
test('I4: confirm blocked before hold and after inadequate remaining TTL',async t=>{
 const f=await fixture(t),a=fake('transport');
 const s=run(f,{transport:a.client});
 assert.equal((await s.confirm(f.id,f.token)).status,'BLOCKED');
 assert.equal(a.calls.confirm,0);
 await s.hold(f.id,f.token);f.advance(14*60000);
 assert.equal((await s.confirm(f.id,f.token)).status,'BLOCKED');
 assert.equal(a.calls.confirm,0);
});
test('I4: partial definitive confirm cannot be falsely reported confirmed',async t=>{
 const f=await fixture(t,['transport','wisata']),a=fake('transport'),b=fake('wisata',{confirmError:error('wisata','confirm',409,'HOLD_EXPIRED',false)});
 const s=run(f,{transport:a.client,wisata:b.client});
 assert.equal((await s.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 const r=await s.confirm(f.id,f.token);
 assert.equal(r.status,'PARTIAL');assert.equal(r.completed,1);
 assert.equal(a.calls.release,0);
 assert.equal((await operations(f)).find(o=>o.provider==='wisata'&&o.operation==='CONFIRM').state,'REJECTED');
});
test('I4: unknown confirm reconciles by read-only GET after quiescence',async t=>{
 const f=await fixture(t),a=fake('transport',{remoteConfirmed:true,confirmError:error('transport','confirm',504,'UPSTREAM_TIMEOUT')});
 const s=run(f,{transport:a.client});
 await s.hold(f.id,f.token);
 const r=await s.confirm(f.id,f.token);assert.equal(r.status,'UNKNOWN');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 f.advance(1001);
 const recovered=await s.reconcile(f.id,f.token,lock.fence,true);
 assert.equal(recovered.reason,'RECONCILED_VERIFY_FINAL_ORDER');
 assert.equal(a.calls.getHold,1);assert.equal(a.calls.confirm,1);
 assert.equal((await operations(f)).find(o=>o.operation==='CONFIRM').state,'SUCCEEDED');
});
test('I4: unresolved hold without known remote hold id stays manual',async t=>{
 const f=await fixture(t),a=fake('transport',{holdError:error('transport','hold',504,'UPSTREAM_TIMEOUT')});
 const s=run(f,{transport:a.client});
 assert.equal((await s.hold(f.id,f.token)).status,'UNKNOWN');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 f.advance(1001);
 await assert.rejects(s.reconcile(f.id,f.token,lock.fence,false));
 const r=await s.reconcile(f.id,f.token,lock.fence,true);
 assert.equal(r.status,'UNKNOWN');assert.equal(a.calls.getHold,0);
});
test('I4: real I1 client fixture executes exact-key hold then confirm without stock duplication',async t=>{
 const f=await fixture(t),mock=mockProvider('transport',2);
 const client=createInteropClient({provider:'transport',baseUrl:'https://fixture.invalid',token:TOKEN,fetcher:mock.fetcher});
 const offerResponse=await client.offers({startDate:'2026-12-12',endDate:'2026-12-14'});
 const id=offerResponse.offers[0].offerId;
 const checkout=await f.journal.reserveCheckout('checkout_i4_real_fixture_0001',access,wanted(['transport']),[offered('transport',id)]);
 const saga=run(f,{transport:client});
 assert.equal((await saga.hold(checkout.checkout.orderId,access)).status,'AWAITING_CONFIRMATION');
 assert.equal(mock.remaining(),1);
 assert.equal((await saga.confirm(checkout.checkout.orderId,access)).status,'CONFIRMED');
 assert.equal(mock.remaining(),1);
});
test('I4: module has no production route wiring and feature flag remains off',()=>{
 for(const p of ['index.ts','orders.ts','provider.ts','plans.ts','packages.ts','db.ts']){
  assert.doesNotMatch(readFileSync(new URL('../src/'+p,import.meta.url),'utf8'),/from\s+['"][^'"]*interop-saga\.ts/);
 }
 assert.match(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'),/"BOOKING_ENABLED"\s*:\s*"false"/);
});

test('I4 recovery: operator authorization callback required before any D1 lock takeover',async t=>{
 const f=await fixture(t),a=fake('transport',{holdError:error('transport','hold',504,'UPSTREAM_TIMEOUT')});
 const ordinary=createHoldSaga(f.journal,{transport:a.client},{now:f.now,minTtlMs:60000,authorizeHold:async()=>true});
 assert.equal((await ordinary.hold(f.id,f.token)).status,'UNKNOWN');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 f.advance(1001);
 await assert.rejects(ordinary.reconcile(f.id,f.token,lock.fence,true),/OPERATOR_AUTH_REQUIRED/);
 const denied=createHoldSaga(f.journal,{transport:a.client},{now:f.now,authorizeRecovery:async()=>false});
 await assert.rejects(denied.reconcile(f.id,f.token,lock.fence,true),/OPERATOR_AUTH_REQUIRED/);
 assert.equal((await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first()).fence,lock.fence);
 assert.equal(a.calls.getHold,0);
});

test('I4 mutation policies: no trusted server approval means no remote call or D1 operation',async t=>{
 const f=await fixture(t),a=fake('transport');
 const defaultDenied=createHoldSaga(f.journal,{transport:a.client},{now:f.now});
 await assert.rejects(defaultDenied.hold(f.id,f.token),/HOLD_POLICY_REQUIRED/);
 assert.equal(a.calls.hold,0);
 const allowedHold=createHoldSaga(f.journal,{transport:a.client},{now:f.now,minTtlMs:60000,authorizeHold:async()=>true});
 assert.equal((await allowedHold.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 await assert.rejects(defaultDenied.confirm(f.id,f.token),/CONFIRM_POLICY_REQUIRED/);
 const deniedConfirm=createHoldSaga(f.journal,{transport:a.client},{now:f.now,authorizeConfirm:async()=>false});
 await assert.rejects(deniedConfirm.confirm(f.id,f.token),/CONFIRM_POLICY_REQUIRED/);
 assert.equal(a.calls.confirm,0);
 assert.equal((await f.db.prepare("SELECT COUNT(*) AS n FROM jt_interop_operations WHERE operation='CONFIRM'").first()).n,0);
});

test('final PR: documented rejection after earlier HOLD compensates; unknown code must not release',async t=>{
 for(const [status,code,unknown] of [[400,'INVALID_CUSTOMER',false],[400,'INVALID_QUANTITY',false],[415,'UNSUPPORTED_MEDIA_TYPE',false],[503,'INTEROP_NOT_CONFIGURED',false],[503,'UPSTREAM_BUSY',true],[409,'IDEMPOTENCY_CONFLICT',true]]){
  const f=await fixture(t,['transport','wisata']);
  const a=fake('transport'),b=fake('wisata',{holdError:error('wisata','hold',status,code,unknown)});
  const r=await run(f,{transport:a.client,wisata:b.client}).hold(f.id,f.token);
  assert.equal(r.status,unknown?'UNKNOWN':'COMPENSATED',code);
  assert.equal(a.calls.release,unknown?0:1,code);
  assert.equal(b.calls.hold,1,code);
 }
});

test('final PR staging rehearsal: all 3 synthetic providers HOLD before any CONFIRM, one shared externalRef',async t=>{
 const types=['hotel','wisata','transport'],f=await fixture(t,types);
 const providers=Object.fromEntries(types.map(k=>[k,fake(k)]));
 const order=[],clients=Object.fromEntries(types.map(k=>[k,{
  ...providers[k].client,
  hold:async(body,key)=>{order.push('HOLD:'+k);assert.equal(body.externalRef,f.id);return providers[k].client.hold(body,key)},
  confirm:async(id,key)=>{order.push('CONFIRM:'+k);return providers[k].client.confirm(id,key)}
 }]));
 const s=run(f,clients);
 assert.equal((await s.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 assert.deepEqual(order,['HOLD:hotel','HOLD:wisata','HOLD:transport']);
 assert.equal((await s.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.deepEqual(order,['HOLD:hotel','HOLD:wisata','HOLD:transport','CONFIRM:hotel','CONFIRM:wisata','CONFIRM:transport']);
 assert.equal((await operations(f)).filter(x=>x.state==='SUCCEEDED').length,6);
});
test('final PR staging rehearsal: third provider definitive HOLD failure compensates first two in reverse order',async t=>{
 const f=await fixture(t,['hotel','wisata','transport']);
 const hotel=fake('hotel'),wisata=fake('wisata'),transport=fake('transport',{holdError:error('transport','hold',400,'INVALID_CUSTOMER',false)});
 const sequence=[],wrap=(kind,c)=>({...c,release:async(id,key)=>{sequence.push(kind);return c.release(id,key)}});
 const s=run(f,{hotel:wrap('hotel',hotel.client),wisata:wrap('wisata',wisata.client),transport:transport.client});
 assert.equal((await s.hold(f.id,f.token)).status,'COMPENSATED');
 assert.deepEqual(sequence,['wisata','hotel']);
 assert.equal(hotel.calls.confirm+wisata.calls.confirm+transport.calls.confirm,0);
 assert.equal((await operations(f)).filter(o=>o.operation==='RELEASE'&&o.state==='SUCCEEDED').length,2);
});

test('I6 mock rehearsal: UNKNOWN at third HOLD keeps two earlier holds and forbids CONFIRM/release',async t=>{
 const f=await fixture(t,['hotel','wisata','transport']);
 const hotel=fake('hotel'),wisata=fake('wisata');
 const transport=fake('transport',{holdError:error('transport','hold',504,'UPSTREAM_TIMEOUT',true)});
 const s=run(f,{hotel:hotel.client,wisata:wisata.client,transport:transport.client});
 const result=await s.hold(f.id,f.token);
 assert.equal(result.status,'UNKNOWN');
 assert.equal(hotel.calls.hold,1);assert.equal(wisata.calls.hold,1);assert.equal(transport.calls.hold,1);
 assert.equal(hotel.calls.release+wisata.calls.release+transport.calls.release,0);
 assert.equal(hotel.calls.confirm+wisata.calls.confirm+transport.calls.confirm,0);
 await assert.rejects(s.confirm(f.id,f.token),e=>e?.code==='ORDER_LOCKED');
 assert.equal((await operations(f)).filter(o=>o.state==='UNKNOWN').length,1);
});
test('I6 mock rehearsal: third CONFIRM definite rejection produces PARTIAL without automatic compensation',async t=>{
 const f=await fixture(t,['hotel','wisata','transport']);
 const hotel=fake('hotel'),wisata=fake('wisata');
 const transport=fake('transport',{confirmError:error('transport','confirm',409,'HOLD_EXPIRED',false)});
 const s=run(f,{hotel:hotel.client,wisata:wisata.client,transport:transport.client});
 assert.equal((await s.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 const result=await s.confirm(f.id,f.token);
 assert.equal(result.status,'PARTIAL');
 assert.equal(result.completed,2);
 assert.equal(hotel.calls.confirm,1);assert.equal(wisata.calls.confirm,1);assert.equal(transport.calls.confirm,1);
 assert.equal(hotel.calls.release+wisata.calls.release+transport.calls.release,0);
 assert.equal((await s.confirm(f.id,f.token)).status,'BLOCKED');
 const ops=await operations(f);
 assert.equal(ops.filter(o=>o.operation==='CONFIRM'&&o.state==='SUCCEEDED').length,2);
 assert.equal(ops.filter(o=>o.operation==='CONFIRM'&&o.state==='REJECTED').length,1);
});

test('E9 official local rehearsal: second CONFIRM times out, third untouched, reconcile GET only',async t=>{
 const f=await fixture(t,['hotel','transport','wisata']);
 const a=fake('hotel'),b=fake('transport',{remoteConfirmed:true,confirmError:error('transport','confirm',504,'UPSTREAM_TIMEOUT')}),c=fake('wisata');
 const saga=run(f,{hotel:a.client,transport:b.client,wisata:c.client});
 assert.equal((await saga.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 assert.equal((await saga.confirm(f.id,f.token)).status,'UNKNOWN');assert.equal(a.calls.confirm,1);assert.equal(b.calls.confirm,1);assert.equal(c.calls.confirm,0);
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();f.advance(1001);
 assert.equal((await saga.reconcile(f.id,f.token,lock.fence,true)).status,'PARTIAL');assert.equal(b.calls.getHold,1);assert.equal(b.calls.confirm,1);assert.equal(c.calls.confirm,0);
 assert.equal(a.calls.release+b.calls.release+c.calls.release,0);
 const ops=await operations(f);assert.equal(ops.filter(o=>o.operation==='CONFIRM'&&o.state==='SUCCEEDED').length,2);
});
test('E9 reconciliation does not invent missing payment state',async t=>{
 const f=await fixture(t),a=fake('transport',{remoteConfirmed:true,omitPayment:true,confirmError:error('transport','confirm',504,'UPSTREAM_TIMEOUT')});const saga=run(f,{transport:a.client});
 await saga.hold(f.id,f.token);assert.equal((await saga.confirm(f.id,f.token)).status,'UNKNOWN');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();f.advance(1001);
 assert.equal((await saga.reconcile(f.id,f.token,lock.fence,true)).status,'UNKNOWN');assert.equal((await operations(f)).find(o=>o.operation==='CONFIRM').state,'UNKNOWN');assert.equal(a.calls.confirm,1);assert.equal(a.calls.release,0);
});

test('expired prepared offer blocks all HOLDs before provider mutation',async t=>{
 const f=await fixture(t),a=fake('transport');f.advance(301000);
 const r=await run(f,{transport:a.client}).hold(f.id,f.token);assert.equal(r.status,'BLOCKED');assert.equal(r.reason,'OFFER_EXPIRED');assert.equal(a.calls.hold,0);assert.equal((await operations(f)).length,0);
});

/** Final E8/E9 acceptance using actual consumer HTTP parsing + synthetic
 * provider inventory + Miniflare D1. No external network. */
async function acceptance(t,{rejectAt,priceDrift=false,timeout=false,wrongIdentity=false}={}){
 const kinds=['hotel','transport','wisata'],f=await fixture(t,kinds);
 const mocks=Object.fromEntries(kinds.map(k=>[k,mockProvider(k,2)]));
 const trace=[],clients={},prepared=[];
 for(const k of kinds){
  const m=mocks[k];
  const fetcher=async(u,i)=>{
   const p=new URL(u).pathname,body=i.body?JSON.parse(i.body):null;
   trace.push({provider:k,method:i.method,path:p,body});
   if(k===rejectAt&&p.endsWith('/holds')&&i.method==='POST')
    return new Response(JSON.stringify({code:'NOT_AVAILABLE',message:'Synthetic quota exhausted before hold'}),{status:409});
   const r=await m.fetcher(u,i);
   if(k==='wisata'&&priceDrift&&p.endsWith('/holds')&&i.method==='POST'){
    const b=await r.json();return new Response(JSON.stringify({...b,totalPrice:b.totalPrice+1}),{status:r.status});
   }
   if(k==='transport'&&timeout&&p.endsWith('/confirm')){
    assert.equal(r.status,200); // remote committed, but its reply is lost
    return new Promise((resolve,reject)=>{if(i.signal.aborted)reject(Error('aborted'));else i.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true})});
   }
   if(k==='transport'&&wrongIdentity&&i.method==='GET'&&/\/holds\//.test(p)){
    const b=await r.json();return new Response(JSON.stringify({...b,externalRef:'JT-WRONG'}),{status:r.status});
   }
   return r;
  };
  clients[k]=createInteropClient({provider:k,baseUrl:'https://'+k+'.fixture.invalid',token:TOKEN,fetcher,timeoutMs:500});
  const sample=offered(k),o=await clients[k].offers({startDate:sample.period.startDate,endDate:sample.period.endDate,quantity:1});
  prepared.push({...sample,offerId:o.offers[0].offerId,resourceId:o.offers[0].resourceId,generatedAt:o.generatedAt});
 }
 const c=await f.journal.reserveCheckout('checkout_e89_acceptance_0001',access,wanted(kinds),prepared);
 const id=c.checkout.orderId,saga=run(f,clients),read=()=>createInteropReadGateway(f.db).lookup(id,access);
 return {...f,id,saga,read,mocks,clients,trace,kinds,ops:async()=>(await f.journal.readJournal(id,access)).operations};
}
const mutationTrace=f=>f.trace.filter(x=>x.method==='POST').map(x=>x.provider+':'+(x.path.endsWith('/confirm')?'CONFIRM':x.path.endsWith('/release')?'RELEASE':'HOLD'));
test('E8 acceptance HTTP+D1: definitive third HOLD rejection releases earlier two, restores stock and proves no reservation',async t=>{
 const f=await acceptance(t,{rejectAt:'wisata'});
 assert.equal((await f.saga.hold(f.id,access)).status,'COMPENSATED');
 assert.deepEqual(mutationTrace(f),['hotel:HOLD','transport:HOLD','wisata:HOLD','transport:RELEASE','hotel:RELEASE']);
 const ops=await f.ops(),holds=ops.filter(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED');
 assert.equal(holds.length,2);assert.equal(ops.find(o=>o.provider==='wisata').errorCode,'NOT_AVAILABLE');
 assert.equal(ops.filter(o=>o.operation==='CONFIRM').length,0);
 for(const h of holds){const snapshot=await f.clients[h.provider].getHold(h.holdId);assert.equal(snapshot.reservationState,'cancelled');assert.equal(snapshot.externalRef,f.id)}
 assert.equal(ops.filter(o=>o.operation==='RELEASE'&&o.state==='SUCCEEDED').length,2);
 assert.equal(ops.find(o=>o.provider==='wisata').holdId,null);
 for(const m of Object.values(f.mocks))assert.equal(m.remaining(),2);
 const status=await f.read();assert.equal(status.status,'COMPENSATED');assert.equal(status.paymentVerified,false);
 assert.deepEqual(status.items.map(x=>x.state),['RELEASED','RELEASED','REJECTED']);
 assert.ok(f.trace.filter(x=>x.body).every(x=>x.body.externalRef===f.id&&x.body.consent===true));
});
test('E8 acceptance HTTP+D1: all three holds created but final price changes; three cancelled GET proofs and restored stock',async t=>{
 const f=await acceptance(t,{priceDrift:true});
 assert.equal((await f.saga.hold(f.id,access)).status,'COMPENSATED');
 assert.deepEqual(mutationTrace(f),['hotel:HOLD','transport:HOLD','wisata:HOLD','wisata:RELEASE','transport:RELEASE','hotel:RELEASE']);
 const ops=await f.ops(),holds=ops.filter(o=>o.operation==='HOLD'&&o.state==='SUCCEEDED');
 assert.equal(holds.length,3);
 for(const h of holds)assert.equal((await f.clients[h.provider].getHold(h.holdId)).reservationState,'cancelled');
 assert.equal(ops.filter(o=>o.operation==='RELEASE'&&o.state==='SUCCEEDED').length,3);
 assert.equal(ops.filter(o=>o.operation==='CONFIRM').length,0);
 for(const m of Object.values(f.mocks))assert.equal(m.remaining(),2);
 assert.equal((await f.read()).status,'COMPENSATED');
});
test('E9 acceptance HTTP+D1: actual client timeout after remote CONFIRM, GET recovery only, third remains held',async t=>{
 const f=await acceptance(t,{timeout:true});
 assert.equal((await f.saga.hold(f.id,access)).status,'AWAITING_CONFIRMATION');
 assert.equal((await f.saga.confirm(f.id,access)).status,'UNKNOWN');
 assert.deepEqual(mutationTrace(f),['hotel:HOLD','transport:HOLD','wisata:HOLD','hotel:CONFIRM','transport:CONFIRM']);
 assert.equal((await f.read()).status,'UNKNOWN');
 const before=await f.ops();assert.equal(before.find(o=>o.provider==='transport'&&o.operation==='CONFIRM').errorCode,'UPSTREAM_TIMEOUT');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();f.advance(1001);
 const n=f.trace.length;
 assert.equal((await f.saga.reconcile(f.id,access,lock.fence,true)).status,'PARTIAL');
 assert.deepEqual(f.trace.slice(n).map(x=>[x.provider,x.method]),[['transport','GET']]);
 const after=await f.ops();assert.equal(after.filter(o=>o.operation==='CONFIRM'&&o.state==='SUCCEEDED').length,2);
 assert.equal(after.filter(o=>o.operation==='RELEASE').length,0);
 const status=await f.read();assert.equal(status.status,'PARTIAL');assert.equal(status.paymentVerified,false);
 assert.deepEqual(status.items.map(x=>x.state),['CONFIRMED','CONFIRMED','HELD']);
 for(const h of after.filter(o=>o.operation==='HOLD')){const snap=await f.clients[h.provider].getHold(h.holdId);assert.equal(snap.reservationState,h.provider==='wisata'?'awaiting_payment':'reserved');assert.equal(snap.paymentState,'unpaid')}
 for(const m of Object.values(f.mocks))assert.equal(m.remaining(),1);
 assert.equal(mutationTrace(f).length,5);
});
test('E9 acceptance HTTP+D1: mismatched externalRef in recovery GET never resolves UNKNOWN',async t=>{
 const f=await acceptance(t,{timeout:true,wrongIdentity:true});
 await f.saga.hold(f.id,access);assert.equal((await f.saga.confirm(f.id,access)).status,'UNKNOWN');
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();f.advance(1001);
 assert.equal((await f.saga.reconcile(f.id,access,lock.fence,true)).status,'UNKNOWN');
 assert.equal((await f.read()).status,'UNKNOWN');assert.equal(mutationTrace(f).length,5);
 assert.equal((await f.ops()).find(o=>o.provider==='transport'&&o.operation==='CONFIRM').state,'UNKNOWN');
});

test('candidate payment: all selected providers must advertise durable simulated payment before HOLD',async t=>{
 const f=await fixture(t,['hotel','wisata'],'simulated'),a=fake('hotel'),b=fake('wisata');
 for(const v of [a,b]){v.client.capabilities=async()=>({contract:'0.2.0',holds:true,durableStorage:true,holdTtlMinutes:15,paymentSupported:v===b,paymentMode:v===b?'simulated':'none'});v.client.confirmSimulated=async()=>{throw Error('unexpected confirm')}}
 const s=run(f,{hotel:a.client,wisata:b.client});const result=await s.hold(f.id,f.token);assert.equal(result.reason,'PAYMENT_CAPABILITY_NOT_READY');assert.equal(a.calls.hold+b.calls.hold,0);assert.equal((await operations(f)).length,0);
});
test('candidate payment: one stable reference, provider amounts from persisted quote, paid receipts preserved',async t=>{
 const f=await fixture(t,['transport','wisata'],'simulated'),a=fake('transport'),b=fake('wisata'),seen=[];
 for(const v of [a,b]){v.client.capabilities=async()=>({contract:v===a?'0.2.0':'0.3.0',holds:true,durableStorage:true,holdTtlMinutes:15,paymentSupported:true,paymentMode:'simulated'});v.client.confirmSimulated=async(id,key,p)=>{seen.push({id,key,p});return {holdId:id,reservationState:'reserved',paymentState:'paid',voucher:{code:'V-'+id,note:'fixture'},payment:{method:'simulated',reference:p.reference,paidAt:new Date(time).toISOString()}}}}
 const s=run(f,{transport:a.client,wisata:b.client});assert.equal((await s.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');assert.equal((await s.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.equal(seen.length,2);assert.equal(seen[0].p.reference,'PAY-'+f.id);assert.equal(seen[1].p.reference,seen[0].p.reference);assert.deepEqual(seen.map(x=>x.p.amount),[10000,10000]);assert.notEqual(seen[0].key,seen[1].key);
 assert.equal((await operations(f)).filter(x=>x.operation==='CONFIRM'&&x.result?.payment?.reference===seen[0].p.reference).length,2);
 assert.equal((await s.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(seen.length,2);
});
test('candidate payment: unpaid or wrong receipt remains UNKNOWN; no second provider confirm',async t=>{
 const f=await fixture(t,['transport','wisata'],'simulated'),a=fake('transport'),b=fake('wisata');let sends=0;
 for(const v of [a,b]){v.client.capabilities=async()=>({contract:'0.2.0',holds:true,durableStorage:true,holdTtlMinutes:15,paymentSupported:true,paymentMode:'simulated'});v.client.confirmSimulated=async(id,key,p)=>{sends++;return {holdId:id,reservationState:'reserved',paymentState:'unpaid',voucher:{code:'V-'+id,note:'fixture'}}}}
 const s=run(f,{transport:a.client,wisata:b.client});await s.hold(f.id,f.token);assert.equal((await s.confirm(f.id,f.token)).status,'UNKNOWN');assert.equal(sends,1);
});


import {createSimulatedCheckoutBridge} from '../src/simulated-checkout-bridge.ts';
async function bridgeFixture(t,opts={}){
 const f=await fixture(t,['hotel','wisata'],'simulated',opts.intent??(opts.packagePricing?{source:{kind:'package',id:'custom'},packagePricing:opts.packagePricing}:opts.serviceFee?{source:{kind:'plan',id:'PL-FIXTURE'},serviceFee:opts.serviceFee}:{}));
 for(const n of ['0005_simulated_payments.sql','0011_contract03_selection_consents.sql','0008_contract03_line_cancellations.sql','0009_contract03_failure_refunds.sql'])for(const s of sql(n).replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean))await f.db.prepare(s).run();
 const a=fake('hotel',{holdError:opts.hotelHoldError}),b=fake('wisata',{ttlMs:12*60000,...opts}),seen=[];
 for(const v of [a,b]){
  v.client.capabilities=async()=>({contract:'0.2.0',holds:true,durableStorage:true,holdTtlMinutes:15,paymentSupported:true,paymentMode:'simulated'});
  v.client.confirmSimulated=async(id,key,p)=>{
   seen.push({id,key,p});
   assert.equal((await f.db.prepare('SELECT state FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first()).state,'paid');
   if(v===b&&opts.confirmError)throw opts.confirmError;
   if(v===a&&opts.hotelConfirmError)throw opts.hotelConfirmError;
   return {holdId:id,reservationState:'reserved',paymentState:'paid',voucher:{code:'V-'+id,note:'fixture'},payment:{method:'simulated',reference:p.reference,paidAt:new Date(f.now()).toISOString()}};
  };
 }
 const clients={hotel:a.client,wisata:b.client};let settle=false;
 const bridge=createSimulatedCheckoutBridge(f.db,clients,{enabled:true,authorize:(_id,op)=>op!=='settle'||settle,now:f.now,minTtlMs:60000});
 return {...f,bridge,clients,seen,a,b,allow:()=>{settle=true}};
}
test('Phase 3 bridge: all holds, shortest TTL, immutable D1 amount, trusted settle, one confirm per provider',async t=>{
 const f=await bridgeFixture(t);
 await assert.rejects(f.bridge.createPayment(f.id,f.token));
 await assert.rejects(f.bridge.hold(f.id,'d'.repeat(64)));
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 assert.equal(f.seen.length,0);
 const p=await f.bridge.createPayment(f.id,f.token);
 assert.equal(p.paymentId,'PAY-'+f.id);assert.equal(p.expiresAt,new Date(time+12*60000).toISOString());
 assert.equal((await f.db.prepare('SELECT amount FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first()).amount,20000);
 await assert.rejects(f.bridge.confirm(f.id,f.token));assert.equal(f.seen.length,0);
 f.allow();assert.equal((await f.bridge.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.deepEqual(f.seen.map(x=>x.p.amount),[10000,10000]);assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).paymentVerified,true);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(f.seen.length,2);
});
test('Phase 3 bridge: disabled, expired and unknown HOLD never authorize payment',async t=>{
 const f=await bridgeFixture(t);
 const disabled=createSimulatedCheckoutBridge(f.db,f.clients,{enabled:false,authorize:()=>true,now:f.now});
 await assert.rejects(disabled.hold(f.id,f.token));assert.equal(f.a.calls.hold,0);
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);f.allow();f.advance(12*60000);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(f.seen.length,0);
 const g=await bridgeFixture(t,{holdError:error('wisata','hold',504,'UPSTREAM_TIMEOUT',true)});
 assert.equal((await g.bridge.hold(g.id,g.token)).status,'UNKNOWN');
 await assert.rejects(g.bridge.createPayment(g.id,g.token));assert.equal(g.seen.length,0);
});
test('Phase 3 bridge: partial CONFIRM preserves paid ledger but never claims all providers paid',async t=>{
 const f=await bridgeFixture(t,{confirmError:error('wisata','confirm',409,'HOLD_EXPIRED',false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);f.allow();
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'PARTIAL');
 assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).paymentVerified,false);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(f.seen.length,2);
 assert.equal(f.a.calls.release+f.b.calls.release,0);
});

test('Phase 3 package: new payment equals all provider CONFIRM prices',async t=>{
 const f=await bridgeFixture(t,{packagePricing:{gross:20000,discount:0,payable:20000}});
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 await f.bridge.createPayment(f.id,f.token);
 const row=await f.db.prepare('SELECT amount,state FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first();
 assert.equal(row.amount,20000);assert.equal(row.state,'unpaid');
 f.allow();assert.equal((await f.bridge.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.deepEqual(f.seen.map(x=>x.p.amount),[10000,10000]);
 assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).paymentVerified,true);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(f.seen.length,2);
});
test('Phase 3 package: even a mathematically correct legacy discount is rejected for new checkout',async t=>{
 await assert.rejects(fixture(t,['hotel','wisata'],'simulated',{source:{kind:'package',id:'custom'},packagePricing:{gross:20000,discount:1000,payable:19000}}));
});

test('Phase 3 plan new payment never adds a platform fee',async t=>{
 await assert.rejects(bridgeFixture(t,{serviceFee:40000}),e=>e.code==='NEW_PRICING_POLICY_VIOLATION');
 const f=await bridgeFixture(t,{intent:{source:{kind:'plan',id:'PL-FIXTURE'},serviceFee:0}});
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'AWAITING_CONFIRMATION');
 await f.bridge.createPayment(f.id,f.token);
 assert.equal((await f.db.prepare('SELECT amount FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first()).amount,20000);
 f.allow();assert.equal((await f.bridge.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.deepEqual(f.seen.map(x=>x.p.amount),[10000,10000]);
});
test('Phase 3 plan fee must not be applied to a reservation-only checkout',async t=>{
 await assert.rejects(fixture(t,['hotel'],undefined,{source:{kind:'plan',id:'PL-FIXTURE'},serviceFee:40000}));
});

test('Phase 3 scenario hotel rejects first HOLD: no charge, no confirmation, durable COMPENSATED state',async t=>{
 const f=await bridgeFixture(t,{hotelHoldError:error('hotel','hold',409,'NOT_AVAILABLE',false)});
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'COMPENSATED');
 assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).status,'COMPENSATED');
 await assert.rejects(f.bridge.createPayment(f.id,f.token));
 assert.equal(await f.db.prepare('SELECT state FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first(),null);
 assert.equal(f.seen.length,0);assert.equal(f.b.calls.hold,0);
});
test('Phase 3 scenario hotel rejects first CONFIRM: partial journal state; no false payment completion or sibling cancellation',async t=>{
 const f=await bridgeFixture(t,{hotelConfirmError:error('hotel','confirm',409,'HOLD_EXPIRED',false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);f.allow();
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'PARTIAL');
 const status=await createInteropReadGateway(f.db).lookup(f.id,f.token);
 assert.equal(status.status,'PARTIAL');assert.equal(status.paymentVerified,false);
 assert.equal(f.a.calls.release+f.b.calls.release,0);assert.equal(f.seen.length,1);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');assert.equal(f.seen.length,1);
});

const candidateIntent=(optional=true)=>({contractVersion:'0.3.0',source:{kind:'package',id:'fixture'},packagePricing:{gross:20000,discount:0,payable:20000},items:[{item:items.hotel,expectedTotal:10000},{item:items.wisata,expectedTotal:10000,...(optional?{optionalAddon:true}:{})}]});
test('0.3 optional add-on rejection requires explicit exact selection consent before payment',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(),holdError:error('wisata','hold',409,'NOT_AVAILABLE',false)});
 const h=await f.bridge.hold(f.id,f.token);assert.equal(h.reason,'ADDON_CONSENT_REQUIRED');
 const view=await f.journal.readJournal(f.id,f.token);assert.deepEqual(view.selection,{included:[0],excluded:[1],originalTotal:20000,payable:10000,accepted:false});
 await assert.rejects(f.bridge.createPayment(f.id,f.token));
 await assert.rejects(f.journal.acceptSelection(f.id,f.token,[0],10000));
 await assert.rejects(f.journal.acceptSelection(f.id,f.token,[1],9999));
 await assert.rejects(f.journal.acceptSelection(f.id,'d'.repeat(64),[1],10000));
 assert.equal((await f.journal.acceptSelection(f.id,f.token,[1],10000)).accepted,true);
 assert.equal((await f.journal.acceptSelection(f.id,f.token,[1],10000)).accepted,true);
 await f.bridge.createPayment(f.id,f.token);f.allow();
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'CONFIRMED');
 assert.equal(f.seen.length,1);assert.equal(f.seen[0].p.amount,10000);
 assert.equal((await f.db.prepare('SELECT amount FROM jt_simulated_payments WHERE order_id=?').bind(f.id).first()).amount,10000);
 const status=await createInteropReadGateway(f.db).lookup(f.id,f.token);assert.equal(status.paymentVerified,true);assert.equal(status.items[1].state,'REJECTED');assert.equal(status.items[1].excludedFromPayment,true);assert.equal(status.items[0].excludedFromPayment,undefined);
 const details=await createInteropReadGateway(f.db).details(f.id,f.token);assert.equal(details.items[1].amount,10000);assert.equal(details.items[1].payableAmount,0);assert.equal(details.pricing.payable,10000);
});
test('0.3 required component rejection releases held stock instead of proposing omission',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false),holdError:error('wisata','hold',409,'NOT_AVAILABLE',false)});
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'COMPENSATED');assert.equal(f.a.calls.release,1);
 assert.equal((await f.journal.readJournal(f.id,f.token)).selection,undefined);
 await assert.rejects(f.bridge.createPayment(f.id,f.token));
});
test('0.3 unknown add-on outcome is not eligible for omission',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(),holdError:error('wisata','hold',504,'UPSTREAM_TIMEOUT',true)});
 assert.equal((await f.bridge.hold(f.id,f.token)).status,'UNKNOWN');
 assert.equal((await f.journal.readJournal(f.id,f.token)).selection,undefined);
 await assert.rejects(f.bridge.createPayment(f.id,f.token));
});

test('0.3 explicit unpaid payment failure releases every held line exactly once and blocks confirm',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);f.allow();
 assert.equal((await f.bridge.failPayment(f.id,f.token)).status,'COMPENSATED');
 assert.equal(f.a.calls.release,1);assert.equal(f.b.calls.release,1);
 assert.equal((await f.bridge.failPayment(f.id,f.token)).status,'COMPENSATED');
 assert.equal(f.a.calls.release+f.b.calls.release,2);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'BLOCKED');
 assert.equal(f.seen.length,0);
 assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).status,'COMPENSATED');
});
test('0.3 expired unpaid ledger releases every HOLD without CONFIRM',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);f.allow();f.advance(12*60000);
 assert.equal((await f.bridge.confirm(f.id,f.token)).status,'COMPENSATED');
 assert.equal(f.a.calls.release+f.b.calls.release,2);assert.equal(f.seen.length,0);
});
test('0.3 unknown RELEASE does not prevent attempting other unpaid holds; no repeat mutation',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false),releaseError:error('wisata','release',504,'UPSTREAM_TIMEOUT')});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);
 assert.equal((await f.bridge.failPayment(f.id,f.token)).status,'UNKNOWN');
 assert.equal(f.a.calls.release,1);assert.equal(f.b.calls.release,1);assert.equal(f.seen.length,0);
 await assert.rejects(f.bridge.failPayment(f.id,f.token));
 assert.equal(f.a.calls.release+f.b.calls.release,2);
});
test('0.3 paid ledger never authorizes unpaid abort',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);
 await f.db.prepare("UPDATE jt_simulated_payments SET state='paid' WHERE order_id=?").bind(f.id).run();
 assert.equal((await f.bridge.failPayment(f.id,f.token)).status,'BLOCKED');
 assert.equal(f.a.calls.release+f.b.calls.release,0);
});

import {getPlan,syncPlan} from '../src/plans.ts';
import {authorizedPlan} from '../src/db.ts';
import {sha256} from '../src/core.ts';
test('0.3 owned itinerary reflects journal after hold and confirm, preserves unrelated agenda',async t=>{
 const id='PL-AAAAAAAAAAAA',planToken='plan-fixture-secret';
 const f=await bridgeFixture(t,{intent:{contractVersion:'0.3.0',source:{kind:'plan',id},items:[{item:items.hotel,expectedTotal:10000,activityId:'AC-A'},{item:items.wisata,expectedTotal:10000,activityId:'AC-B'}]}});
 const p={id,title:'Fixture',activities:[{id:'AC-C',type:'custom',title:'Agenda pribadi'},{id:'AC-B',type:'wisata',sourceItem:items.wisata},{id:'AC-A',type:'hotel',sourceItem:items.hotel}],updatedAt:new Date(time).toISOString()};
 await f.db.prepare('INSERT INTO jt_plans(id,payload,secret_hash,order_lock,updated_at) VALUES(?,?,?,?,?)').bind(id,JSON.stringify(p),await sha256(planToken),'I5_'+await sha256('checkout_i4_hotel_wisata_0001'),p.updatedAt).run();
 const env={DB:f.db},req=new Request('https://fixture.invalid',{headers:{'X-Plan-Token':planToken}});
 await assert.rejects(getPlan(env,id,new Request('https://fixture.invalid')));
 await f.bridge.hold(f.id,f.token);
 const held=await getPlan(env,id,req);assert.equal(held.activities[1].bookingStatus,'HELD');assert.equal(held.activities[0].orderId,undefined);
 await f.bridge.createPayment(f.id,f.token);f.allow();await f.bridge.confirm(f.id,f.token);
 const synced=(await syncPlan(env,await authorizedPlan(env,id,req))).itinerary;
 assert.equal(synced.activities[2].bookingStatus,'CONFIRMED');assert.equal(synced.activities[1].bookingStatus,'CONFIRMED');
 assert.equal(synced.activities[0].title,'Agenda pribadi');assert.equal(synced.secretHash,undefined);assert.equal(synced.orderLock,undefined);
 assert.equal((await f.db.prepare('SELECT COUNT(*) n FROM jt_orders').first()).n,0);
});

import {maintainCheckout} from '../src/contract03-maintenance.ts';
test('maintenance checks exact terminal provider evidence and releases all other unpaid holds, without repeat sends',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);await f.bridge.createPayment(f.id,f.token);
 const get=f.b.client.getHold;f.b.client.getHold=async id=>({...await get(id),reservationState:'expired',paymentState:'expired',expiresAt:null});
 assert.equal((await maintainCheckout(f.db,f.clients,f.now)).candidates,0);
 f.advance(12*60000);
 const r=await maintainCheckout(f.db,f.clients,f.now);
 assert.equal(r.cleaned,1);assert.equal(f.a.calls.release,1);assert.equal(f.b.calls.release,0);
 const v=await createInteropReadGateway(f.db).lookup(f.id,f.token);
 assert.equal(v.status,'COMPENSATED');assert.equal(v.items[1].reservationState,'expired');assert.equal(v.items[0].state,'RELEASED');
 assert.equal((await maintainCheckout(f.db,f.clients,f.now)).candidates,0);
 assert.equal(f.a.calls.release,1);assert.equal(f.seen.length,0);
});
test('maintenance cannot claim an expired owned lock or bypass opt-in authorization',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);
 const proof=await f.journal.claimLock(f.id,f.token);f.advance(16*60000);
 assert.equal((await maintainCheckout(f.db,f.clients,f.now)).candidates,0);
 await assert.rejects(f.journal.claimMaintenance(f.id));
 assert.equal(f.a.calls.release+f.b.calls.release,0);
 const lock=await f.db.prepare('SELECT fence FROM jt_order_locks WHERE order_id=?').bind(f.id).first();
 assert.equal(lock.fence,proof.fence);
});
test('maintenance never sends RELEASE on mismatched GET proof',async t=>{
 const f=await bridgeFixture(t,{intent:candidateIntent(false)});
 await f.bridge.hold(f.id,f.token);f.advance(16*60000);
 const get=f.b.client.getHold;f.b.client.getHold=async id=>({...await get(id),externalRef:'different'});
 const r=await maintainCheckout(f.db,f.clients,f.now);assert.equal(r.deferred,1);assert.equal(f.b.calls.release,0);assert.equal(f.a.calls.release,1);
 assert.equal((await createInteropReadGateway(f.db).lookup(f.id,f.token)).status,'UNKNOWN');
});
