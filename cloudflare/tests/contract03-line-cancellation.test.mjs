import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {createInteropJournal,checkoutLineRef} from '../src/interop-journal.ts';
import {createLineCancellation} from '../src/contract03-line-cancellation.ts';
import {createInteropReadGateway} from '../src/interop-gateway.ts';
import {InteropError} from '../src/interop.ts';
import {createHoldSaga} from '../src/interop-saga.ts';
import {createFailureRefundService} from '../src/contract03-failure-refunds.ts';
import {observePendingConfirms,readConfirmObservations} from '../src/contract03-confirm-observer.ts';
import worker from '../src/index.ts';
const token='a'.repeat(64),stamp='2026-12-01T03:00:00Z',expiry='2026-12-01T03:15:00Z';
async function fixture(t,{lost=false,mismatch=false,rejected=false,unpaid=false,terminal=false,active=false,unknown=false,production=false}={}){
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'export default {fetch(){return new Response("fixture")}}',d1Databases:{DB:'cancel03'}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');
 for(const name of ['0002_interop_holds.sql','0005_simulated_payments.sql','0007_simulated_refunds.sql','0008_contract03_line_cancellations.sql','0009_contract03_failure_refunds.sql','0010_contract03_confirm_observations.sql'])for(const sql of readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8').replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
 let clock=Date.now();const j=createInteropJournal(db,{now:()=>clock,leaseMs:1000}),items=[1,2].map(i=>({item:{type:'transport',vehicleId:'V'+i,startDate:'2026-12-12',endDate:'2026-12-13',withDriver:false},expectedTotal:100000}));
 const offers=items.map((x,i)=>({provider:'transport',entityType:'vehicle_rental',resourceId:x.item.vehicleId,offerId:'O'+i,quantity:1,period:{startDate:x.item.startDate,endDate:x.item.endDate},totalPrice:100000,currency:'IDR',generatedAt:stamp}));
 const {checkout:c}=await j.reserveCheckout('checkout_cancel_fixture_01',token,{customer:{name:'Synthetic customer',phone:'0800000000'},source:{kind:'plan',id:'fixture'},consent:true,contractVersion:'0.3.0',...(production?{executionScope:'production'}:{}),paymentMode:'simulated',items},offers);
 const proof=await j.claimLock(c.orderId,token),snapshots=[];
 for(let i=0;i<2;i++){
  const op=await j.beginOperation(proof,i,'HOLD');
  const h={holdId:'H'+i,offerId:offers[i].offerId,externalRef:checkoutLineRef(c,i),reservationState:'awaiting_payment',paymentState:'unpaid',totalPrice:100000,currency:'IDR',expiresAt:expiry};
  await j.recordOutcome(proof,i,'HOLD',op.operation.revision,{state:'SUCCEEDED',result:h});snapshots.push(h);
 }
 for(let i=0;i<2;i++){
  const op=await j.beginOperation(proof,i,'CONFIRM');
  if(i===1&&(terminal||active||unknown)){
   await j.recordOutcome(proof,i,'CONFIRM',op.operation.revision,unknown?{state:'UNKNOWN',code:'UPSTREAM_TIMEOUT',httpStatus:504}:{state:'REJECTED',code:'HOLD_EXPIRED',httpStatus:409});
   if(!active)snapshots[i]={...snapshots[i],reservationState:'expired',paymentState:'expired',expiresAt:null};
   continue;
  }
  const confirmation={holdId:'H'+i,reservationState:'reserved',paymentState:'paid',voucher:{code:'VOUCHER'+i,note:'fixture'},payment:{method:'simulated',reference:'PAY-'+c.externalRef,paidAt:stamp}};
  await j.recordOutcome(proof,i,'CONFIRM',op.operation.revision,{state:'SUCCEEDED',result:confirmation});snapshots[i]={...snapshots[i],...confirmation};
 }
 if(unknown){await assert.rejects(j.releaseLock(proof));clock+=1001}else await j.releaseLock(proof);
 await db.prepare('INSERT INTO jt_simulated_payments(order_id,payment_id,amount,expires_ms,state) VALUES(?,?,?,?,?)').bind(c.orderId,'PAY-'+c.orderId,200000,Date.parse(expiry),unpaid?'unpaid':'paid').run();
 let posts=0;
 const client={capabilities:async()=>({cancelSupported:true,paymentSupported:true,paymentMode:'simulated',durableStorage:true}),getHold:async id=>structuredClone(snapshots[Number(id.slice(1))]),cancel:async(id,key,reference)=>{
  posts++;assert.equal(key,c.externalRef+'-L'+(Number(id.slice(1))+1)+'-CANC');assert.equal(reference,'PAY-'+c.externalRef);
  const i=Number(id.slice(1));if(rejected)throw new InteropError('transport','cancel',409,'CANCEL_NOT_ALLOWED');
  const refund=i===0?40000:100000,paymentState=i===0?'partially_refunded':'refunded';
  const reply={reservationState:'cancelled',paymentState,refundAmount:refund};snapshots[i]={...snapshots[i],...reply,...(mismatch?{refundAmount:refund-1}:{})};
  if(lost)throw new InteropError('transport','cancel',504,'UPSTREAM_TIMEOUT',true);return reply;
 }};
 const service=()=>createLineCancellation(db,{transport:client},(id,index)=>id===c.orderId&&index<2);
 const refundSum=async()=>Number((await db.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM jt_simulated_refunds').first()).total);
 return {db,c,j,proof,client,service,refundSum,posts:()=>posts,clock:()=>clock};
}
test('partial and full line refund survive reentry without refunding other service or repeating CANCEL',async t=>{
 const f=await fixture(t),id=f.c.orderId;
 const r=await f.service().cancel(id,token,0);assert.equal(r.state,'DONE');assert.equal(r.refundAmount,40000);
 assert.deepEqual(await f.service().cancel(id,token,0),r);assert.equal(f.posts(),1);assert.equal(await f.refundSum(),40000);
 const status=await createInteropReadGateway(f.db).lookup(id,token);assert.equal(status.orderStatus,'partially_fulfilled');assert.equal(status.items[0].state,'CANCELLED');assert.equal(status.items[0].voucher,undefined);assert.equal(status.items[1].state,'CONFIRMED');assert.equal(status.items[1].voucher.code,'VOUCHER1');
 const second=await f.service().cancel(id,token,1);assert.equal(second.refundAmount,100000);assert.equal(await f.refundSum(),140000);assert.equal(f.posts(),2);
 const all=await createInteropReadGateway(f.db).lookup(id,token);assert.equal(all.orderStatus,'cancelled');
});
test('lost CANCEL response is reconciled by GET only; no false voucher or double refund',async t=>{
 const f=await fixture(t,{lost:true}),id=f.c.orderId;
 assert.equal((await f.service().cancel(id,token,0)).state,'PENDING');
 assert.equal(await f.refundSum(),0);
 const pending=await createInteropReadGateway(f.db).lookup(id,token);assert.equal(pending.orderStatus,'pending_confirmation');assert.equal(pending.items[0].voucher,undefined);
 assert.equal((await f.service().cancel(id,token,0)).state,'DONE');assert.equal(f.posts(),1);assert.equal(await f.refundSum(),40000);
});
test('mismatched provider GET cannot authorize refund',async t=>{
 const f=await fixture(t,{mismatch:true}),id=f.c.orderId;
 for(let i=0;i<2;i++)assert.equal((await f.service().cancel(id,token,0)).state,'PENDING');
 assert.equal(f.posts(),1);assert.equal(await f.refundSum(),0);
});
test('policy refusal leaves paid reservation and voucher intact',async t=>{
 const f=await fixture(t,{rejected:true}),id=f.c.orderId;
 assert.equal((await f.service().cancel(id,token,0)).state,'REJECTED');assert.equal((await f.service().cancel(id,token,0)).state,'REJECTED');
 assert.equal(f.posts(),1);assert.equal(await f.refundSum(),0);
 const status=await createInteropReadGateway(f.db).lookup(id,token);assert.equal(status.items[0].state,'CONFIRMED');assert.equal(status.items[0].cancellationState,'rejected');
});
test('wrong owner, unpaid ledger and disabled staging cannot cancel',async t=>{
 const f=await fixture(t,{unpaid:true}),id=f.c.orderId;
 await assert.rejects(f.service().cancel(id,'b'.repeat(64),0));
 await assert.rejects(f.service().cancel(id,token,0));assert.equal(f.posts(),0);
 const response=await worker.fetch(new Request('https://fixture.invalid/api/interop/checkouts/'+id+'/cancel-line',{method:'POST',body:'{}'}),{DB:f.db});
 assert.equal(response.status,404);
});

test('uncertain CONFIRM becomes terminal only from matched GET, then full line refund is durable and idempotent',async t=>{
 const f=await fixture(t,{unknown:true}),id=f.c.orderId;
 const refunds=createFailureRefundService(f.db,{transport:f.client},(owner,i)=>owner===id&&i===1);
 await assert.rejects(refunds.refund(id,token,1));assert.equal(await f.refundSum(),0);
 const saga=createHoldSaga(f.j,{transport:f.client},{authorizeRecovery:owner=>owner===id});
 const result=await saga.reconcile(id,token,f.proof.fence,true);assert.equal(result.status,'PARTIAL');
 const journal=await f.j.readJournal(id,token);assert.equal(journal.operations.find(o=>o.itemIndex===1&&o.operation==='CONFIRM').errorCode,'HOLD_TERMINAL_UNFULFILLED');
 const done=await refunds.refund(id,token,1);assert.equal(done.state,'DONE');assert.equal(done.refundAmount,100000);
 assert.deepEqual(await refunds.refund(id,token,1),done);assert.equal(await f.refundSum(),100000);assert.equal(f.posts(),0);
 const status=await createInteropReadGateway(f.db).lookup(id,token);
 assert.equal(status.orderStatus,'partially_fulfilled');assert.equal(status.items[0].state,'CONFIRMED');assert.equal(status.items[1].providerPaymentState,'expired');assert.equal(status.items[1].paymentState,'refunded');assert.equal(status.items[1].voucher,undefined);
});
test('active or mismatched GET cannot produce automatic refund; confirmed line must use CANCEL',async t=>{
 const f=await fixture(t,{active:true}),id=f.c.orderId;
 const service=createFailureRefundService(f.db,{transport:f.client},()=>true);
 await assert.rejects(service.refund(id,token,1));await assert.rejects(service.refund(id,token,0));assert.equal(await f.refundSum(),0);assert.equal(f.posts(),0);
});

test('scheduled observation verifies terminal evidence without changing checkout or ledger',async t=>{
 const f=await fixture(t,{unknown:true}),id=f.c.orderId;
 let calls=0;const client={getHold:async id=>{calls++;return f.client.getHold(id)}};
 const result=await observePendingConfirms(f.db,{transport:client},f.clock);
 assert.equal(result.terminalEvidence,1);assert.equal(calls,1);
 const rows=await readConfirmObservations(f.db,id,2);assert.equal(rows[0].state,'TERMINAL_EVIDENCE');assert.equal(rows[0].attempts,1);
 await observePendingConfirms(f.db,{transport:client},()=>f.clock()+120000);assert.equal(calls,1);
 const view=await f.j.readJournal(id,token);assert.equal(view.operations.find(x=>x.itemIndex===1&&x.operation==='CONFIRM').state,'UNKNOWN');
 assert.equal(await f.refundSum(),0);assert.equal(f.posts(),0);
});
test('unavailable provider is observed every two minutes until thirty-minute escalation',async t=>{
 const f=await fixture(t,{unknown:true}),id=f.c.orderId;
 let calls=0;const client={getHold:async()=>{calls++;throw Error('unavailable')}};
 const start=f.clock();
 await observePendingConfirms(f.db,{transport:client},()=>start);
 await observePendingConfirms(f.db,{transport:client},()=>start+119999);
 assert.equal(calls,1);
 await observePendingConfirms(f.db,{transport:client},()=>start+120000);assert.equal(calls,2);
 const end=await observePendingConfirms(f.db,{transport:client},()=>start+1800000);assert.equal(end.escalated,1);assert.equal(calls,2);
 const rows=await readConfirmObservations(f.db,id,2);assert.equal(rows[0].state,'ESCALATED');
 await observePendingConfirms(f.db,{transport:client},()=>start+1920000);assert.equal(calls,2);assert.equal(await f.refundSum(),0);
});

test('checkout itinerary follows cancellation/refund immediately; invalid owner cannot view it',async t=>{
 const f=await fixture(t),id=f.c.orderId,read=token=>worker.fetch(new Request('https://fixture.invalid/api/interop/checkouts/'+id+'/itinerary',{headers:{'X-Interop-Token':token}}),{DB:f.db});
 const before=await (await read(token)).json();
 assert.equal(before.activities[0].bookingStatus,'CONFIRMED');assert.equal(before.activities[0].voucherCode,'VOUCHER0');
 assert.equal((await read('b'.repeat(64))).status,404);
 await f.service().cancel(id,token,0);
 const after=await (await read(token)).json();
 assert.equal(after.activities[0].bookingStatus,'CANCELLED');assert.equal(after.activities[0].refundAmount,40000);assert.equal(after.activities[0].voucherCode,undefined);
 assert.equal(after.activities[1].bookingStatus,'CONFIRMED');assert.equal(after.activities[1].voucherCode,'VOUCHER1');
});

import {maintainCheckout} from '../src/contract03-maintenance.ts';
test('maintenance refunds only proven terminal paid line, exactly once; paid companion stays confirmed',async t=>{
 const f=await fixture(t,{terminal:true}),now=()=>Date.parse(expiry)+1000;
 const result=await maintainCheckout(f.db,{transport:f.client},now);
 assert.equal(result.refunded,1);assert.equal(await f.refundSum(),100000);assert.equal(f.posts(),0);
 assert.equal((await maintainCheckout(f.db,{transport:f.client},now)).refunded,0);
 const v=await createInteropReadGateway(f.db).lookup(f.c.orderId,token);
 assert.equal(v.items[0].state,'CONFIRMED');assert.equal(v.items[1].refundAmount,100000);
 assert.equal(v.items[0].refundPolicy.verified,false);assert.match(v.items[0].refundPolicy.text,/JogjaTrans/);
});
test('maintenance never steals uncertain confirmation lock or refunds active hold',async t=>{
 const unknown=await fixture(t,{unknown:true}),active=await fixture(t,{active:true}),now=()=>Date.parse(expiry)+1000;
 assert.equal((await maintainCheckout(unknown.db,{transport:unknown.client},now)).candidates,0);
 assert.equal((await maintainCheckout(active.db,{transport:active.client},now)).deferred,1);
 assert.equal(await unknown.refundSum(),0);assert.equal(await active.refundSum(),0);
});

test('explicit unsupported cancellation never sends CANCEL or authorizes refund',async t=>{
 const f=await fixture(t);f.client.capabilities=async()=>({cancelSupported:false,paymentSupported:true,paymentMode:'simulated',durableStorage:true});
 await assert.rejects(f.service().cancel(f.c.orderId,token,0),e=>e.code==='CANCEL_UNSUPPORTED');
 assert.equal(f.posts(),0);assert.equal(await f.refundSum(),0);assert.equal((await createInteropReadGateway(f.db).lookup(f.c.orderId,token)).items[0].state,'CONFIRMED');
});

test('environment-specific maintenance cannot refund a production order from staging',async t=>{
 const f=await fixture(t,{terminal:true,production:true}),now=()=>Date.parse(expiry)+1000;
 assert.equal((await maintainCheckout(f.db,{transport:f.client},now)).candidates,0);
 assert.equal(await f.refundSum(),0);
 assert.equal((await maintainCheckout(f.db,{transport:f.client},now,false,'production')).refunded,1);
 assert.equal(await f.refundSum(),100000);assert.equal(f.posts(),0);
 assert.equal((await maintainCheckout(f.db,{transport:f.client},now,false,'production')).refunded,0);
 const v=await createInteropReadGateway(f.db).lookup(f.c.orderId,token);
 assert.equal(v.items[0].state,'CONFIRMED');assert.equal(v.items[1].refundAmount,100000);
});
test('production observation never selects staging records and staging never selects production',async t=>{
 const p=await fixture(t,{unknown:true,production:true}),s=await fixture(t,{unknown:true});let calls=0;
 const peer=f=>({getHold:async id=>{calls++;return f.client.getHold(id)}});
 assert.equal((await observePendingConfirms(p.db,{transport:peer(p)},p.clock)).checked,0);
 assert.equal((await observePendingConfirms(s.db,{transport:peer(s)},s.clock,'production')).checked,0);
 assert.equal(calls,0);
 assert.equal((await observePendingConfirms(p.db,{transport:peer(p)},p.clock,'production')).terminalEvidence,1);
 assert.equal(calls,1);assert.equal(await p.refundSum(),0);assert.equal(p.posts(),0);
});

// Phase 11 A-D: real disposable D1 read model and authenticated detail route.
test('owner detail reconciles paid, partial and full-line refund ledger without changing journals',async t=>{
 const f=await fixture(t),id=f.c.orderId,read=secret=>worker.fetch(new Request('https://fixture.invalid/api/interop/checkouts/'+id+'/details',{headers:{'X-Interop-Token':secret}}),{DB:f.db,INTEROP_HOLDS:'true'});
 assert.equal((await read('b'.repeat(64))).status,404);
 let d=await (await read(token)).json();assert.deepEqual(d.financial,{verified:true,state:'paid',paid:200000,refunded:0,netPaid:200000});
 await f.service().cancel(id,token,0);
 d=await (await read(token)).json();assert.deepEqual(d.financial,{verified:true,state:'partially_refunded',paid:200000,refunded:40000,netPaid:160000});assert.equal(d.items[0].voucher,undefined);assert.equal(d.items[1].voucher.code,'VOUCHER1');
 await f.service().cancel(id,token,1);
 d=await (await read(token)).json();assert.equal(d.financial.refunded,140000);assert.equal(d.financial.netPaid,60000);assert.equal(f.posts(),2);
 // Deliberate synthetic mismatch must be reported as unverified, not a false final balance.
 await f.db.prepare("INSERT INTO jt_simulated_refunds(payment_id,refund_key,amount,reason,created_at) VALUES(?,?,?,?,?)").bind('PAY-'+id,'fixture-mismatch',1,'fixture-only',stamp).run();
 d=await (await read(token)).json();assert.deepEqual(d.financial,{verified:false,state:'unverified'});assert.equal(f.posts(),2);
});
