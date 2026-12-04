import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {readFinancialSummary} from '../src/interop-gateway.ts';
const ctx={};runInNewContext(readFileSync(new URL('../web/checkout-experience.js',import.meta.url),'utf8'),ctx);
const u=ctx.JTCheckoutExperience;
test('A customer validation matches existing server-bound checkout format',()=>{
 assert.equal(u.customer({name:'Test User',email:'test@example.test',phone:'081234567890'}).valid,true);
 for(const bad of [{name:'A'},{email:'not-email'},{phone:'abc'},{email:'a'.repeat(121)+'@a.b'}])assert.equal(u.customer({name:'Test User',email:'a@b.c',phone:'081234567890',...bad}).valid,false);
});
test('B stages cannot imply payment on a quote or an uncertain journal',()=>{
 assert.equal(u.phase(null,{customerValid:true}).step,1);
 assert.equal(u.phase({status:'CONFIRMED',paymentMode:'simulated'}).step,0);
 const d={verifiedBy:'D1_JOURNAL',paymentMode:'simulated',status:'AWAITING_CONFIRMATION',ledgerState:'unpaid',holdExpiresAt:new Date(300000).toISOString()};
 assert.equal(u.phase(d,{now:0}).step,2);assert.equal(u.phase(d,{now:200000}).step,3);
 assert.equal(u.phase({...d,status:'UNKNOWN'}).step,3);
 assert.equal(u.phase({...d,status:'PARTIAL'}).step,3);
 const item={state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true,voucher:{code:'PROVIDER-TEST'}};
 assert.equal(u.phase({...d,status:'CONFIRMED',ledgerState:'paid',paymentVerified:true,items:[item]}).step,4);
 assert.notEqual(u.phase({...d,status:'CONFIRMED',ledgerState:'paid',paymentVerified:true,items:[]}).step,4);
});
test('C voucher requires paid provider proof, no pending cancellation or excluded line',()=>{
 const item={state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true,voucher:{code:'PROVIDER-TEST'}};
 assert.equal(u.voucherEligible(item),true);
 for(const bad of [{paymentVerified:false},{paymentState:'unpaid'},{cancellationState:'requested'},{state:'CANCELLED'},{excludedFromPayment:true},{voucher:{code:''}}])assert.equal(u.voucherEligible({...item,...bad}),false);
});
test('D refund amounts use journal results only: full, partial, zero and failure',()=>{
 const item={state:'CANCELLED',reservationState:'cancelled',cancellationState:'done',amount:210000,refundAmount:189000,paymentState:'partially_refunded'};
 assert.equal(u.refundLine(item).deduction,21000);
 assert.equal(u.refundLine({...item,refundAmount:0,paymentState:'paid'}).deduction,210000);
 assert.equal(u.refundLine({...item,refundAmount:210000,paymentState:'refunded'}).deduction,0);
 assert.equal(u.refundLine({...item,refundAmount:undefined}).state,'unverified');
 assert.equal(u.refundLine({...item,refundAmount:210001}).state,'unverified');
 assert.equal(u.refundLine({...item,cancellationState:'requested'}).refund,null);
 assert.equal(u.refundLine({...item,cancellationState:'rejected'}).state,'rejected');
 assert.equal(u.refundLine({...item,excludedFromPayment:true}).state,'none');
 const failure={state:'REJECTED',reservationState:'expired',providerPaymentState:'expired',refundState:'done',amount:100000,refundAmount:100000};
 assert.equal(u.refundLine(failure).deduction,0);
 assert.equal(u.refundLine({...failure,refundAmount:50000}).state,'unverified');
});
test('D financial summary must be authoritative and balance exactly',()=>{
 const d={verifiedBy:'D1_JOURNAL',paymentMode:'simulated',financial:{verified:true,paid:210000,refunded:189000,netPaid:21000,state:'partially_refunded'}};
 assert.equal(u.financial(d).netPaid,21000);
 assert.equal(u.financial({...d,financial:{...d.financial,netPaid:0}}),null);
 assert.equal(u.financial({...d,financial:{...d.financial,verified:false}}),null);
 assert.equal(u.financial({pricing:{payable:210000}}),null);
});
test('D read model reconciles paid ledger with completed line amounts; no writes',async()=>{
 const db=row=>({prepare(sql){assert.match(sql,/^SELECT /);return {bind(){return {first:async()=>row}}}}});
 const paid={amount:210000,state:'paid',expires_ms:Date.now()+10000,refunded:189000};
 const items=[{cancellationState:'done',amount:210000,refundAmount:189000}];
 assert.deepEqual(await readFinancialSummary(db(paid),'fixture',210000,items),{verified:true,state:'partially_refunded',paid:210000,refunded:189000,netPaid:21000});
 assert.equal((await readFinancialSummary(db(paid),'fixture',210000,[])).verified,false);
 assert.equal((await readFinancialSummary(db(null),'fixture',210000,items)).verified,false);
 assert.equal((await readFinancialSummary(db(null),'fixture',210000,[])).paid,0);
 assert.equal((await readFinancialSummary(db(null),'fixture',210000,[{paymentVerified:true}])).verified,false);
 assert.deepEqual(await readFinancialSummary({prepare(){throw Error('legacy or unavailable ledger')}},'fixture',210000,[]),{verified:false,state:'unverified'});
 assert.equal((await readFinancialSummary(db(paid),'fixture',210000,[{cancellationState:'done',amount:180000,refundAmount:189000}])).verified,false);
 assert.equal((await readFinancialSummary(db({...paid,state:'unpaid',refunded:0}),'fixture',210000,[])).paid,0);
});
test('A–D mounted on common checkout and authenticated detail',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.match(html,/checkout-experience\.js/);assert.equal((html.match(/data-checkout-step=/g)||[]).length,5);
 const o=readFileSync(new URL('../web/order-details.js',import.meta.url),'utf8');
 assert.match(o,/financialPanel\(d\)/);assert.match(o,/voucherEligible\(x\)/);
});
