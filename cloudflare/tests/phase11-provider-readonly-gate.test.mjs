import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ORIGINS,ENDPOINTS,isReadOnlyAllowed,probeReadOnly,buildReleaseReport,assertNoGo} from '../tools/phase11-readonly-provider-preflight.mjs';
const actual=JSON.parse(fs.readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url)));
const i6=JSON.parse(fs.readFileSync(new URL('../docs/i6-release-evidence.json',import.meta.url)));

test('only GET on exactly six pinned provider staging URLs is possible',()=>{
 for(const base of Object.values(ORIGINS))for(const endpoint of ENDPOINTS){
  assert.ok(isReadOnlyAllowed(base+endpoint,'GET'));
  for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal(isReadOnlyAllowed(base+endpoint,method),false);
  for(const x of ['?token=test','/../holds','/hold','/confirm','/cancel','/release','/payment'])assert.equal(isReadOnlyAllowed(base+endpoint+x,'GET'),false);
 }
 for(const bad of ['http://jogjatrans-interop-02.jogjawisata.workers.dev/api/health','https://evil.example/api/health','https://jogjastay-interop-02.jogjawisata.workers.dev.evil.com/api/health'])assert.equal(isReadOnlyAllowed(bad,'GET'),false);
});
test('run exactly six GETs without redirect, cookie, bearer, POST or mutation',async()=>{
 const calls=[];
 const fetcher=async(url,init)=>{
  calls.push({url,init});
  assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
  assert.equal(init.headers.Accept,'application/json');
  assert.equal(init.headers.Authorization,undefined);
  return new Response(null,{status:url.includes('wisata')?404:401});
 };
 const records=await probeReadOnly(fetcher);
 assert.equal(calls.length,6);
 assert.equal(records.length,6);
 assert.ok(records.every(x=>x.transactionPassed===false&&x.authenticatedStagingVerified===false));
 assert.ok(records.every(x=>x.httpStatus===401||x.httpStatus===404));
 assert.equal(calls.filter(x=>x.init.method!=='GET').length,0);
});
test('actual negative release gate reports precisely 24 deferred, three pending, I6 blocked',async()=>{
 const data=await probeReadOnly(async()=>new Response(null,{status:200}));
 const report=buildReleaseReport(actual,data,i6);
 assert.equal(assertNoGo(report),true);
 assert.equal(report.acceptance.realCases.length,24);
 assert.equal(new Set(report.acceptance.realCases.map(r=>r.origin+':'+r.case)).size,24);
 assert.equal(report.independence.cases.length,3);
 assert.ok(report.release.unmetContract03Criteria.includes('Actual acceptance not approved'));
 assert.equal(report.actions.featureFlagsChanged,false);
});
test('provider GET 200 does not mean acceptance passed or token verified',async()=>{
 const probes=await probeReadOnly(async()=>new Response('{}',{status:200,headers:{'content-type':'application/json'}}));
 const report=buildReleaseReport(actual,probes,i6);
 assert.equal(report.acceptance.actualE2ePassed,0);
 assert.equal(report.independence.passed,0);
 assert.equal(report.release.production,'BLOCKED');
});
test('reject forged acceptance PASS without evidence and owner approval',()=>{
 const copy=structuredClone(actual);copy.e2e[0].status='PASS';
 assert.throws(()=>buildReleaseReport(copy,[],i6));
});
