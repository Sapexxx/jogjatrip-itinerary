import test from 'node:test';
import assert from 'node:assert/strict';
import {assertApprovedPrices,sameApprovedPrices,PriceApprovalError} from '../src/contract03-pricing.ts';
import {quoteCustomPackage,discountFor} from '../src/custom-package.ts';
import {simulationServiceFee} from '../src/plans.ts';
import {validatePackageApproval} from '../src/interop-package-preparation.ts';
import worker from '../src/index.ts';
const hotel={type:'hotel',hotelId:'H1',roomId:'R1',checkIn:'2026-12-12',checkOut:'2026-12-14',guests:2,plannedStartTime:'14:00',plannedEndTime:'15:00'};
const wisata={type:'wisata',destinationId:1,visitDate:'2026-12-12',quantity:2,tier:'base',plannedStartTime:'09:00',plannedEndTime:'10:00'};
const env={INTEROP_CONTRACT03_PRICING_ENABLED:'true',CUSTOM_BUNDLE_DISCOUNT_PERCENT_2:'5',SIMULATED_SERVICE_FEE_IDR:'40000',BOOKING_ENABLED:'false',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true'};
test('0.3 no fee and no discount even when legacy values are configured',async()=>{
 const quote=await quoteCustomPackage(env,{items:[hotel,wisata]},async(_e,x)=>x.type==='hotel'?100000:20000);
 assert.equal(quote.pricing.total,120000);assert.equal(quote.pricing.bundleDiscount,0);assert.equal(discountFor(env,2,120000),0);assert.equal(simulationServiceFee(env,2),0);
 assert.equal(simulationServiceFee({...env,INTEROP_CONTRACT03_PRICING_ENABLED:'false'},2),0);
 const off=await quoteCustomPackage({...env,INTEROP_CONTRACT03_PRICING_ENABLED:'false'},{items:[hotel,wisata]},async(_e,item)=>item.type==='hotel'?100000:20000);assert.equal(off.pricing.bundleDiscount,0);assert.equal(off.pricing.appliedDiscount,0);assert.equal(off.pricing.total,120000);
});
test('every line price must match even if equal total, tiny delta, missing or noninteger price',()=>{
 assert.doesNotThrow(()=>assertApprovedPrices([100,200],[100,200]));
 assert.throws(()=>assertApprovedPrices([100,200],[101,199]),e=>e instanceof PriceApprovalError&&JSON.stringify(e.changes)===JSON.stringify([{line:1,previous:100,current:101},{line:2,previous:200,current:199}]));
 assert.throws(()=>assertApprovedPrices([100,200],[100,201]),PriceApprovalError);
 for(const a of [undefined,[100],['100',200],[-1,301],[100.5,199.5],[Number.MAX_SAFE_INTEGER+1,0]])assert.equal(sameApprovedPrices(a,[100,200]),false);
});
test('package approval under 0.3 rejects netted line changes, missing prices and discounts',async()=>{
 const quote=await quoteCustomPackage(env,{items:[hotel,wisata]},async(_e,x)=>x.type==='hotel'?100000:20000);
 const approval={approvedItems:[hotel,wisata],approvedPrices:[100000,20000],approvedTotal:120000,approvedDiscount:0};
 assert.equal(validatePackageApproval(quote,approval,true).payable,120000);
 assert.throws(()=>validatePackageApproval(quote,{...approval,approvedPrices:[99999,20001]},true),PriceApprovalError);
 assert.throws(()=>validatePackageApproval(quote,{...approval,approvedPrices:undefined},true));
 assert.throws(()=>validatePackageApproval(quote,{...approval,approvedDiscount:1},true));
});
test('strict pricing cannot activate unreviewed legacy booking mutation path',async()=>{
 const e={...env,BOOKING_ENABLED:'true',DB:{},ASSETS:{fetch:()=>{throw Error('not expected')}}};
 for(const path of ['/api/book','/api/itineraries/PL-fixture/book','/api/packages/jogja-klasik/book']){
  const r=await worker.fetch(new Request('https://fixture.invalid'+path,{method:'POST',body:'{}'}),e);
  assert.equal(r.status,503);
 }
});
