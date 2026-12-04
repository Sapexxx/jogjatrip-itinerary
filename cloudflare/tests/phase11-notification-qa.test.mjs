import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const ctx={};runInNewContext(readFileSync(new URL('../web/checkout-experience.js',import.meta.url),'utf8'),ctx);
const u=ctx.JTCheckoutExperience,id='JT-'+'a'.repeat(32);
const item={index:0,provider:'transport',lineId:'TRP-test-L1',amount:210000,state:'CONFIRMED',reservationState:'reserved',paymentState:'paid',paymentVerified:true,voucher:{code:'PRIVATE-FIXTURE'}};
const before={orderId:id,verifiedBy:'D1_JOURNAL',paymentMode:'simulated',status:'CONFIRMED',items:[item],financial:{verified:true,state:'paid',paid:210000,refunded:0,netPaid:210000}};
const after={...before,status:'COMPENSATED',items:[{...item,state:'CANCELLED',reservationState:'cancelled',paymentState:'partially_refunded',paymentVerified:false,cancellationState:'done',refundState:'done',refundAmount:189000}],financial:{verified:true,state:'partially_refunded',paid:210000,refunded:189000,netPaid:21000}};
test('E baseline and unchanged snapshot have no notification; same-order change only',()=>{
 assert.equal(u.changes(null,before).length,0);
 assert.equal(u.changes(before,before).length,0);
 assert.equal(u.changes(before,{...after,orderId:'JT-'+'b'.repeat(32)}).length,0);
 assert.equal(u.changes(before,{...after,verifiedBy:'CLIENT'}).length,0);
 assert.equal(u.changes(before,{...after,items:[{...after.items[0],provider:'hotel'}]}).length,0);
});
test('E completed cancellation and refund notify without exposing token, voucher or raw IDs',()=>{
 const messages=u.changes(before,after).join(' ');
 assert.match(messages,/JogjaTrans/);assert.match(messages,/pembatalan tercatat/);assert.match(messages,/Rp189.000/);
 assert.doesNotMatch(messages,/PRIVATE-FIXTURE|TRP-test|JT-/);
 assert.equal(u.changes(after,after).length,0);
});
test('E unknown or pending cannot be a completed refund, mismatched ledger cannot confirm a refund',()=>{
 const pending={...before,status:'UNKNOWN',items:[{...item,state:'UNKNOWN',refundState:'pending',cancellationState:'requested'}]};
 assert.match(u.changes(before,pending).join(' '),/belum terverifikasi/);
 assert.doesNotMatch(u.changes(before,pending).join(' '),/refund simulasi terverifikasi/);
 assert.doesNotMatch(u.changes(before,{...after,financial:{verified:false}}).join(' '),/refund simulasi terverifikasi/);
});
test('E read-only polling requires visible authorized detail, 120 seconds and no concurrent work',()=>{
 const ok={visible:true,active:true,hasToken:true,reading:false,busy:false,elapsed:120000};
 assert.equal(u.shouldRefresh(ok),true);
 for(const bad of [{visible:false},{active:false},{hasToken:false},{reading:true},{busy:true},{elapsed:119999}])assert.equal(u.shouldRefresh({...ok,...bad}),false);
});
test('F snapshot validation rejects unverified, duplicate or foreign line data',()=>{
 assert.equal(u.journalSnapshot(before,id),true);
 for(const bad of [{verifiedBy:'CLIENT'},{orderId:'wrong'},{items:[]},{items:[item,item]},{items:[{...item,provider:'other'}]},{status:'PAID_GUESSED'}])assert.equal(u.journalSnapshot({...before,...bad},id),false);
});
test('F source preserves read-only detail route and memory-only notification storage',()=>{
 const s=readFileSync(new URL('../web/order-details.js',import.meta.url),'utf8');
 assert.match(s,/requestDemo\('\/api\/interop\/checkouts\/'\+id\+'\/details',token\)/);
 assert.match(s,/if\(at!==generation\|\|active\?\.id!==id\|\|secrets\.get\(id\)!==token\)return/);
 assert.doesNotMatch(s,/localStorage\.setItem\([^\n]*notices|sessionStorage\.setItem\([^\n]*notices/);
});
