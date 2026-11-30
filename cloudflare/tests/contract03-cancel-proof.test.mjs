import test from 'node:test';
import assert from 'node:assert/strict';
import {createInteropClient,InteropError} from '../src/interop.ts';
import {verifiedRefundAmount} from '../src/contract03-cancel-proof.ts';
const key='TRP-TEST-00000001-L1-CANC', reference='PAY-TRP-TEST-00000001';
const receipt={method:'simulated',reference,paidAt:'2026-11-30T00:00:00Z'};
const expected={holdId:'H1',offerId:'O1',externalRef:'TRP-TEST-00000001-L1',totalPrice:100000,currency:'IDR',payment:receipt};
const reply={reservationState:'cancelled',paymentState:'partially_refunded',refundAmount:40000};
const snapshot={...expected,...reply,expiresAt:null};
test('CANCEL serializes only contract fields; no caller amount',async()=>{
 let calls=0;
 const client=createInteropClient({provider:'hotel',baseUrl:'https://provider.invalid',token:'x'.repeat(32),fetcher:async(url,init)=>{
 calls++;assert.equal(url,'https://provider.invalid/api/v1/interop/holds/H1/cancel');
 assert.equal(init.method,'POST');assert.equal(init.headers['Idempotency-Key'],key);
 assert.deepEqual(JSON.parse(init.body),{reason:'customer_request',refund:{method:'simulated',reference}});
 return Response.json(reply);
 }});
 assert.deepEqual(await client.cancel('H1',key,reference),reply);assert.equal(calls,1);
 await assert.rejects(async()=>client.cancel('H1','short',reference),e=>e.code==='INVALID_REQUEST');assert.equal(calls,1);
});
test('invalid response or ambiguous upstream failure is unknown, policy refusal is definitive',async()=>{
 for(const [status,body,unknown] of [[200,{...reply,refundAmount:-1},true],[200,{...reply,refundAmount:1.5},true],[200,{...reply,paymentState:'paid'},true],[409,{code:'IDEMPOTENCY_CONFLICT'},true],[409,{code:'CANCEL_NOT_ALLOWED'},false],[503,{code:'UNKNOWN'},true]]){
 const client=createInteropClient({provider:'hotel',baseUrl:'https://provider.invalid',token:'x'.repeat(32),fetcher:async()=>Response.json(body,{status})});
 await assert.rejects(()=>client.cancel('H1',key,reference),e=>e instanceof InteropError&&e.outcomeUnknown===unknown);
 }
});
test('refund proof requires matching original receipt, hold, price and GET journal',()=>{
 assert.equal(verifiedRefundAmount(expected,reply,snapshot),40000);
 for(const patch of [{refundAmount:39999},{refundAmount:undefined},{holdId:'H2'},{offerId:'O2'},{externalRef:'other'},{totalPrice:99999},{payment:undefined},{payment:{...receipt,reference:'wrong'}},{paymentState:'paid'},{reservationState:'reserved'}]){
 assert.throws(()=>verifiedRefundAmount(expected,reply,{...snapshot,...patch}),/CANCEL_EVIDENCE_MISMATCH/);
 }
 for(const [paymentState,refundAmount] of [['refunded',100000],['paid',0]]){
 const result={reservationState:'cancelled',paymentState,refundAmount};
 assert.equal(verifiedRefundAmount(expected,result,{...snapshot,...result}),refundAmount);
 }
 for(const [paymentState,refundAmount] of [['partially_refunded',100000],['refunded',40000],['unpaid',0],['refunded',100001]]){
 const result={reservationState:'cancelled',paymentState,refundAmount};
 assert.throws(()=>verifiedRefundAmount(expected,result,{...snapshot,...result}),/CANCEL_EVIDENCE_MISMATCH/);
 }
});
