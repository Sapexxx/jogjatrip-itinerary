/** Phase 10 deterministic, LOCAL-ONLY acceptance rehearsal.
 * This is NOT an E2E test of the three provider apps. It uses the real
 * JogjaTrip interoperability consumer and pricing/refund validators against
 * synthetic provider responses at .invalid origins. No network is performed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInteropClient,InteropError} from '../src/interop.ts';
import {assertApprovedPrices,PriceApprovalError} from '../src/contract03-pricing.ts';
import {verifiedRefundAmount} from '../src/contract03-cancel-proof.ts';
import {mockProvider,TOKEN} from '../tests/fixtures/interop-provider.mjs';

export const ORIGINS=Object.freeze(['hotel','transport','wisata','itinerary']);
export const SCENARIOS=Object.freeze(['E1','E2','E3','E4','E5','E6']);
const PROVIDERS=['hotel','transport','wisata'];
const PREFIX={hotel:'STY',transport:'TRN',wisata:'WIS',itinerary:'TRP'};
const LABELS={
 E1:'Three-provider booking success (synthetic)',
 E2:'Optional add-on sold out at HOLD (synthetic)',
 E3:'Price difference requires user consent (synthetic)',
 E4:'Payment fails; release all held inventory (synthetic)',
 E5:'Cancellation with provider-proven partial refund (synthetic)',
 E6:'Provider drops confirm reply; GET also unavailable (synthetic)'
};
const fail=(x,message)=>assert.ok(x,message);
function orderFor(origin){return origin==='itinerary'?['hotel','transport','wisata']:[origin,...PROVIDERS.filter(x=>x!==origin)]}
const isRoot=(v)=>v==='hotel'||v==='transport'||v==='wisata'||v==='itinerary';
const isScenario=(v)=>SCENARIOS.includes(v);
const queryFor=k=>k==='wisata'?{startDate:'2026-12-13',quantity:1}:{startDate:'2026-12-12',endDate:'2026-12-14',quantity:1};

/** Simulates one originating-system context using three ONLY in-memory provider mocks. */
export async function runScenario(origin,scenario){
 if(!isRoot(origin)||!isScenario(scenario))throw Error('INVALID_SYNTHETIC_CASE');
 const ordered=orderFor(origin),correlationId=PREFIX[origin]+'-P10-'+scenario+'-01',
  paymentReference='PAY-'+correlationId;
 const providers=Object.fromEntries(PROVIDERS.map(k=>[k,mockProvider(k,3,{simulatedPayment:true})]));
 const calls=[],cancelled=new Map();
 let uncertainConfirm=false,uncertainGets=0;
 const neverExternalFetch=async(url,init)=>{
  const u=new URL(url),match=/^(hotel|transport|wisata)\.fixture\.invalid$/.exec(u.hostname);
  fail(match&&u.protocol==='https:'&&u.port===''&&u.origin==='https://'+match[1]+'.fixture.invalid','Non-fixture destination forbidden');
  const kind=match[1],headers=new Headers(init.headers),method=init.method||'GET';
  assert.equal(headers.get('Authorization'),'Bearer '+TOKEN);
  assert.equal(init.redirect,'manual');fail(method==='GET'||method==='POST','Invalid fixture method');
  const key=headers.get('Idempotency-Key');
  if(method==='POST'){fail(key&&key.startsWith(correlationId+'-L'),'Missing origin-scoped idempotency');}
  const op=u.pathname.endsWith('/holds')?'HOLD':u.pathname.endsWith('/confirm')?'CONFIRM':u.pathname.endsWith('/release')?'RELEASE':u.pathname.endsWith('/cancel')?'CANCEL':u.pathname.includes('/holds/')?'GET_HOLD':u.pathname.endsWith('/offers')?'OFFERS':'CAPABILITIES';
  calls.push({system:kind,operation:op,method,idempotencyKey:key||null});
  // These conditions are synthetic HTTP responses, never network calls.
  if(scenario==='E2'&&kind===ordered[1]&&op==='HOLD')return Response.json({code:'NOT_AVAILABLE'},{status:409});
  if(scenario==='E6'&&kind===ordered[2]&&op==='GET_HOLD'){uncertainGets++;throw Error('synthetic peer unavailable during readback')}
  if(scenario==='E6'&&kind===ordered[2]&&op==='CONFIRM'&&!uncertainConfirm){
   uncertainConfirm=true;
   const accepted=await providers[kind].fetcher(url,init);
   assert.equal(accepted.status,200,'Remote fixture must have accepted before dropped reply');
   throw Error('synthetic CONFIRM reply lost after remote write');
  }
  const cancelMatch=/^\/api\/v1\/interop\/holds\/([^/]+)\/cancel$/.exec(u.pathname);
  if(cancelMatch&&scenario==='E5'){
   const holdId=decodeURIComponent(cancelMatch[1]);
   const before=await providers[kind].fetcher('https://'+kind+'.fixture.invalid/api/v1/interop/holds/'+encodeURIComponent(holdId),{method:'GET',headers:init.headers,redirect:'manual'});
   assert.equal(before.status,200);
   const snapshot=await before.json();
   assert.equal(snapshot.reservationState,'reserved');assert.equal(snapshot.paymentState,'paid');
   const body=JSON.parse(init.body);
   assert.equal(body.reason,'customer_request');assert.equal(body.refund.method,'simulated');
   assert.equal(body.refund.reference,paymentReference);
   const answer={reservationState:'cancelled',paymentState:'partially_refunded',refundAmount:4000};
   cancelled.set(kind+':'+holdId,{...snapshot,...answer});
   return Response.json(answer);
  }
  if(op==='GET_HOLD'&&scenario==='E5'){
   const holdId=decodeURIComponent(u.pathname.split('/').at(-1));
   if(cancelled.has(kind+':'+holdId))return Response.json(cancelled.get(kind+':'+holdId));
  }
  const response=await providers[kind].fetcher(url,init);
  return response;
 };
 const clients=Object.fromEntries(PROVIDERS.map(k=>[k,createInteropClient({provider:k,baseUrl:'https://'+k+'.fixture.invalid',token:TOKEN,fetcher:neverExternalFetch})]));
 const offers=Object.fromEntries(await Promise.all(PROVIDERS.map(async k=>{
  const result=await clients[k].offers(queryFor(k));
  assert.equal(result.offers.length,1);assert.equal(result.offers[0].available,true);
  assert.equal(result.offers[0].totalPrice,10000);
  return [k,result.offers[0]];
 })));
 const initialStock=Object.fromEntries(PROVIDERS.map(k=>[k,providers[k].remaining()]));
 const lines=ordered.map((provider,index)=>({provider,index,offer:offers[provider],externalRef:correlationId+'-L'+(index+1)}));
 const hold=async line=>clients[line.provider].hold({offerId:line.offer.offerId,quantity:1,customer:{name:'Synthetic Test',phone:'0800000000'},externalRef:line.externalRef,consent:true},line.externalRef+'-HOLD');
 const confirm=async line=>clients[line.provider].confirmSimulated(line.holdId,line.externalRef+'-CONF',{method:'simulated',reference:paymentReference,amount:line.offer.totalPrice});
 const release=async line=>clients[line.provider].release(line.holdId,line.externalRef+'-REL');
 const vouchers=[],active=[],removed=[],errors=[],events=[];
 let state,approvedTotal=30000,refundAmount=0,refundVerified=false,paymentPrepared=false,unresolved=null,changedPrices=[];
 if(scenario==='E3'){
  try{assertApprovedPrices(lines.map(x=>x.offer.totalPrice),[10000,10001,10000]);throw Error('PRICE_CHANGE_IGNORED')}
  catch(error){
   assert.ok(error instanceof PriceApprovalError);
   changedPrices=error.changes;
   assert.equal(changedPrices.length,1);
   assert.equal(changedPrices[0].previous,10000);
   assert.equal(changedPrices[0].current,10001);
  }
  state='PRICE_CONSENT_REQUIRED';errors.push('PRICE_DIFFERENCE_DECLINED');events.push('price_approval_blocked');
 }else{
  for(const line of lines){
   try{
    const response=await hold(line);
    line.holdId=response.holdId;active.push(line);
    events.push(line.provider+':hold_accepted');
   }catch(error){
    if(scenario==='E2'&&line===lines[1]){
     assert.ok(error instanceof InteropError&&!error.outcomeUnknown&&error.code==='NOT_AVAILABLE');
     removed.push(line.provider);events.push(line.provider+':addon_unavailable');
     continue;
    }
    throw error;
   }
  }
  if(scenario==='E2'){
   assert.deepEqual(removed,[ordered[1]]);assert.equal(active.length,2);
   approvedTotal=20000; // user explicitly accepts revised synthetic total after omission
   assertApprovedPrices(active.map(x=>x.offer.totalPrice),[10000,10000]);
   events.push('explicit_continuation_consent_for_revised_total');
  }
  if(scenario==='E4'){
   events.push('payment_failed');
   for(const line of active){await release(line);events.push(line.provider+':released')}
   state='COMPENSATED';
  }else{
   paymentPrepared=true; // local payment simulation only: one reference, no money transfer
   for(const line of active){
    try{
     const answer=await confirm(line);line.confirmed=answer;vouchers.push({provider:line.provider,code:answer.voucher.code});
     assert.equal(answer.paymentState,'paid');assert.equal(answer.payment.reference,paymentReference);
     events.push(line.provider+':confirmed');
    }catch(error){
     if(scenario==='E6'&&line===lines[2]){
      assert.ok(error instanceof InteropError&&error.outcomeUnknown);
      unresolved=line.provider;errors.push('UPSTREAM_UNREACHABLE');
      try{await clients[line.provider].getHold(line.holdId);throw Error('UNEXPECTED_GET_SUCCESS')}
      catch(readError){assert.ok(readError instanceof InteropError);assert.equal(readError.operation,'getHold')}
      events.push(line.provider+':pending_confirmation_no_retry');break;
     }
     throw error;
    }
   }
   if(scenario==='E6'){
    state='PENDING_CONFIRMATION';assert.equal(unresolved,ordered[2]);assert.equal(vouchers.length,2);
   }else if(scenario==='E5'){
    assert.equal(vouchers.length,3);
    const main=active[0],reply=await clients[main.provider].cancel(main.holdId,main.externalRef+'-CANC',paymentReference);
    const snapshot=await clients[main.provider].getHold(main.holdId);
    refundAmount=verifiedRefundAmount({holdId:main.holdId,offerId:main.offer.offerId,externalRef:main.externalRef,totalPrice:main.offer.totalPrice,currency:'IDR',payment:main.confirmed.payment},reply,snapshot);
    refundVerified=true;assert.equal(refundAmount,4000);
    state='PARTIALLY_REFUNDED';events.push(main.provider+':cancelled_and_refund_proven');
   }else{
    assert.equal(vouchers.length,active.length);
    state=scenario==='E2'?'CONFIRMED_WITH_OPTIONAL_OMISSION':'CONFIRMED';
   }
  }
 }
 const afterStock=Object.fromEntries(PROVIDERS.map(k=>[k,providers[k].remaining()]));
 const posts=calls.filter(x=>x.method==='POST');
 const mutationCounts=Object.fromEntries(['HOLD','CONFIRM','RELEASE','CANCEL'].map(op=>[op,posts.filter(x=>x.operation===op).length]));
 if(scenario==='E1'){
  assert.deepEqual(afterStock,{hotel:2,transport:2,wisata:2});
  assert.deepEqual(mutationCounts,{HOLD:3,CONFIRM:3,RELEASE:0,CANCEL:0});assert.equal(vouchers.length,3);
 }else if(scenario==='E2'){
  assert.equal(mutationCounts.HOLD,3);assert.equal(mutationCounts.CONFIRM,2);
  assert.equal(afterStock[removed[0]],3);assert.equal(vouchers.length,2);
 }else if(scenario==='E3'){
  assert.equal(posts.length,0);assert.deepEqual(afterStock,initialStock);assert.equal(vouchers.length,0);assert.equal(paymentPrepared,false);
 }else if(scenario==='E4'){
  assert.deepEqual(afterStock,initialStock);assert.equal(mutationCounts.RELEASE,3);assert.equal(mutationCounts.CONFIRM,0);
  assert.equal(paymentPrepared,false);assert.equal(vouchers.length,0);
 }else if(scenario==='E5'){
  assert.equal(mutationCounts.CANCEL,1);assert.equal(vouchers.length,3);assert.equal(refundVerified,true);assert.equal(approvedTotal-refundAmount,26000);
 }else{
  assert.equal(mutationCounts.HOLD,3);assert.equal(mutationCounts.CONFIRM,3);
  assert.equal(uncertainGets,1);assert.equal(vouchers.length,2);
  assert.equal(posts.filter(x=>x.system===unresolved&&x.operation==='CONFIRM').length,1);
  assert.equal(posts.filter(x=>x.operation==='CANCEL'||x.operation==='RELEASE').length,0);
 }
 fail(posts.every(x=>typeof x.idempotencyKey==='string'&&x.idempotencyKey.startsWith(correlationId+'-L')),'Every synthetic write needs origin-scoped idempotency');
 const result={
  id:origin+':'+scenario,origin,case:scenario,description:LABELS[scenario],
  execution:'SIMULATED_PASS',simulationScope:'LOCAL_MOCKS_ONLY',
  originatingApplicationExecuted:false,providerStagingCalled:false,providerProductionCalled:false,liveProviderMutationCount:0,
  correlationId,orderProviders:ordered,state,approvedTotal,refundAmount,refundVerified,
  paymentMode:'simulated',paymentReference:paymentPrepared?paymentReference:null,
  vouchersIssued:vouchers.length,removedOptionalProviders:removed,unresolvedProvider:unresolved,
  observedPriceChanges:changedPrices,syntheticEvents:events,
  initialStock,afterStock,syntheticCalls:{total:calls.length,GET:calls.filter(x=>x.method==='GET').length,POST:posts.length,...mutationCounts},
  acceptanceProvider:'DEFERRED_NOT_RUN',productionRelease:'NO_GO',errors
 };
 fail(!JSON.stringify(result).includes('0800000000')&&!JSON.stringify(result).includes(TOKEN),'Sensitive fixture data in report');
 return result;
}
export async function run24Scenarios(){
 const results=[];
 for(const origin of ORIGINS)for(const scenario of SCENARIOS)results.push(await runScenario(origin,scenario));
 assert.equal(results.length,24);assert.equal(new Set(results.map(x=>x.id)).size,24);
 assert.ok(results.every(x=>x.execution==='SIMULATED_PASS'&&x.liveProviderMutationCount===0&&x.acceptanceProvider==='DEFERRED_NOT_RUN'));
 const totals={total:24,simulatedPassed:24,simulatedFailed:0,realProviderPassed:0,realProviderDeferred:24,
  providerIndependencePending:3,productionRelease:'NO_GO',featuresEnabled:false};
 return {schemaVersion:1,reportKind:'PHASE10_INTERNAL_REHEARSAL_NOT_ACCEPTANCE',scenarioIds:SCENARIOS,origins:ORIGINS,totals,results};
}
function cell(x){let s=x===null||x===undefined?'':String(x);if(/^[\s]*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function reportCSV(report){
 const columns=['origin','case','execution','state','correlationId','approvedTotal','refundAmount','vouchersIssued','liveProviderMutationCount','acceptanceProvider','productionRelease'];
 return [columns.join(','),...report.results.map(r=>columns.map(k=>cell(r[k])).join(','))].join('\r\n')+'\r\n';
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const report=await run24Scenarios();
 const dir=path.resolve(process.env.PHASE10_REPORT_DIR||'phase10-report');
 await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'simulation-results.json'),JSON.stringify(report,null,2)+'\n');
 await fs.writeFile(path.join(dir,'simulation-matrix.csv'),reportCSV(report));
 console.log(JSON.stringify({reportKind:report.reportKind,totals:report.totals,byOrigin:Object.fromEntries(ORIGINS.map(origin=>[origin,report.results.filter(r=>r.origin===origin).map(r=>r.case+':'+r.state)])),output:dir},null,2));
}
