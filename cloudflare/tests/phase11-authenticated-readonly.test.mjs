import test from 'node:test';
import assert from 'node:assert/strict';
import {runReadOnly,selectDates,providers} from '../tools/check-phase3-provider-readonly.mjs';
import {mockProvider,TOKEN} from './fixtures/interop-provider.mjs';
const tokens={hotel:'jtr_ro_'+'A'.repeat(48),transport:'jtr_ro_'+'B'.repeat(48),wisata:'jtr_ro_'+'C'.repeat(48)};
const dates={startDate:'2027-04-16',endDate:'2027-04-18'};
function fixture({empty=false,denied=false,paid=false,offerDenied=false}={}){
 const mocks=Object.fromEntries(Object.keys(providers).map(k=>[k,mockProvider(k,3,{simulatedPayment:paid})]));
 let count=0;
 const fetcher=async(url,init)=>{
  count++;const u=new URL(url),kind=Object.keys(providers).find(k=>providers[k]===u.origin);
  assert.ok(kind);assert.equal(init.method,'GET');assert.equal(init.redirect,'error');assert.equal(init.body,undefined);
  assert.ok(['/api/v1/interop/capabilities','/api/v1/interop/offers'].includes(u.pathname));
  const h=new Headers(init.headers),auth=h.get('Authorization');
  if(!auth||denied&&kind==='transport'||offerDenied&&kind==='transport'&&u.pathname.endsWith('/offers'))return Response.json({code:'UNAUTHORIZED'},{status:401});
  assert.equal(auth,'Bearer '+tokens[kind]);
  const r=await mocks[kind].fetcher(url,{...init,headers:{Authorization:'Bearer '+TOKEN}});
  const body=await r.json();
  if(empty&&u.pathname.endsWith('/offers'))body.offers=[];
  return Response.json(body,{status:r.status});
 };
 return {fetcher,count:()=>count};
}
test('closed payment flags do not fail authenticated GET; available offers and transaction readiness separate',async()=>{
 const f=fixture(),r=await runReadOnly({tokens,dates,fetcher:f.fetcher});
 assert.equal(r.passed,true);assert.equal(r.allFixturesAvailable,true);assert.equal(r.allAdvertisedTransactionCapabilitiesReady,false);
 assert.equal(r.transactionReadiness,'NOT_TESTED');assert.equal(r.liveMutationCount,0);assert.equal(f.count(),9);
 assert.ok(Object.values(r.providers).every(x=>x.authenticatedReadOnlyPassed&&x.authenticatedHttp.capabilities===200&&x.authenticatedHttp.offers===200&&!x.transactionReady));
 assert.doesNotMatch(JSON.stringify(r),/jtr_ro_|opaque-fixture-|Bearer /);
});
test('empty offers is a valid GET response, not a transaction-ready fixture',async()=>{
 const f=fixture({empty:true}),r=await runReadOnly({tokens,dates,fetcher:f.fetcher});
 assert.equal(r.passed,true);assert.equal(r.allFixturesAvailable,false);
 assert.ok(Object.values(r.providers).every(x=>x.fixtureBlocker==='NO_AVAILABLE_OFFER_FOR_QUERY'));
});
test('auth rejection or offers rejection fails read-only even if capabilities pass',async()=>{
 for(const mode of [{denied:true},{offerDenied:true}]){
  const f=fixture(mode),r=await runReadOnly({tokens,dates,fetcher:f.fetcher});
  assert.equal(r.passed,false);assert.equal(r.providers.transport.authenticatedReadOnlyPassed,false);
 }
});
test('advertised paid capabilities do not certify actual transaction readiness',async()=>{
 const f=fixture({paid:true}),r=await runReadOnly({tokens,dates,fetcher:f.fetcher});
 assert.equal(r.passed,true);assert.equal(r.allAdvertisedTransactionCapabilitiesReady,true);
 assert.ok(Object.values(r.providers).every(x=>!x.transactionReady));
});
test('invalid or duplicate tokens fail before any provider request; dates validated',async()=>{
 const f=fixture();
 for(const bad of [{...tokens,hotel:'missing'},{...tokens,hotel:tokens.transport}])await assert.rejects(runReadOnly({tokens:bad,dates,fetcher:f.fetcher}),/STAGING_READONLY_SECRETS/);
 assert.equal(f.count(),0);
 assert.deepEqual(selectDates('2027-04-16','',new Date('2026-12-02T00:00:00Z')),dates);
 assert.throws(()=>selectDates('2027-02-30','2027-03-02',new Date('2026-12-02T00:00:00Z')));
});
