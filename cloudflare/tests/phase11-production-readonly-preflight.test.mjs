import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TARGETS,isPermittedGet,probeProduction,makeReport} from '../tools/phase11-production-readonly-preflight.mjs';

const manifest=JSON.parse(fs.readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));
test('allowlist exactly seven production public GET targets and deny methods, paths, query, redirects',()=>{
  let total=0;
  for(const t of Object.values(TARGETS))for(const endpoint of t.endpoints){
    total++;
    const uri=t.origin+endpoint;
    assert.equal(isPermittedGet(uri,'GET'),true);
    for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert.equal(isPermittedGet(uri,method),false);
    for(const suffix of ['?token=foo','#fragment','/hold','/cancel','/release','/payment'])assert.equal(isPermittedGet(uri+suffix,'GET'),false);
  }
  assert.equal(total,7);
  for(const bad of [
    'https://evil.example/api/v1/health',
    'http://jogjastay-hotel-service.jogjawisata.workers.dev/api/v1/health',
    'https://jogjastay-hotel-service.jogjawisata.workers.dev.evil.example/api/v1/health',
    'https://user:pass@jogjatrans-service.jogjawisata.workers.dev/api/v1/health',
    'https://jogjawisata-service.vercel.app:443/api/health'
  ])assert.equal(isPermittedGet(bad,'GET'),false);
});
test('all calls remain unauthenticated GET, never store body or follow redirects',async()=>{
  const invocations=[];
  const records=await probeProduction(async(url,opts)=>{
    invocations.push({url,opts});
    assert.equal(opts.method,'GET');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Accept,'application/json');
    assert.equal(opts.headers.Authorization,undefined);
    assert.equal(opts.body,undefined);
    return new Response(null,{status:url.includes('interop/capabilities')?401:200});
  });
  assert.equal(invocations.length,7);
  assert.equal(records.length,7);
  assert.ok(records.every(x=>!x.mutationTested&&!x.checkoutVerified&&!x.authenticationVerified));
  assert.ok(records.some(x=>x.access==='AUTH_REQUIRED_OR_DENIED'));
});
test('HTTP success never converts the 24 real cases or I6 into accepted',async()=>{
  const r=makeReport(manifest,await probeProduction(async()=>new Response('{}',{status:200})));
  assert.equal(r.stage1c.startsWith('PENDING'),true);
  assert.equal(r.stage1d.startsWith('PENDING'),true);
  assert.equal(r.realE2e.passed,0);
  assert.equal(r.realE2e.deferred,24);
  assert.equal(r.realIndependence.pending,3);
  assert.equal(r.releaseGate,'NO_GO');
  assert.equal(r.httpMutationCount,0);
  assert.equal(r.productionDeploymentCount,0);
});
test('must fail closed on manufactured real-acceptance evidence',()=>{
  const forged=structuredClone(manifest);
  forged.e2e[0].status='PASS';
  assert.throws(()=>makeReport(forged,Array(7).fill({method:'GET',mutationTested:false,checkoutVerified:false})));
});
