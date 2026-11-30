import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inspectInternalUat} from '../tools/phase8-uat-gate.mjs';
const production=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url)));
const staging=JSON.parse(fs.readFileSync(new URL('../wrangler.phase3-staging.jsonc',import.meta.url)));
const manifest=JSON.parse(fs.readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url)));
const copy=x=>structuredClone(x),evalGate=(p=production,s=staging,m=manifest)=>inspectInternalUat({production:p,staging:s,manifest:m});
test('8.1 isolated UAT fixture may be READY but real provider acceptance and production must remain NO-GO',()=>{
 const r=evalGate();assert.equal(r.checksPassed,true,JSON.stringify(r.failures));assert.equal(r.internalFixtureDemoGate,'READY');assert.equal(r.productionRelease,'NO_GO');assert.equal(r.actualProviderAcceptance,'DEFERRED_NOT_RUN');assert.equal(r.realProviderE2E.deferred,24);assert.equal(r.realProviderE2E.passed,0);
});
test('8.1 rejects any booking, payment, event or staging transaction gate toggled ON',()=>{
 for(const name of ['BOOKING_ENABLED','INTEROP_HOLDS','INTEROP_SIMULATION_CUSTOMER_ENABLED','PRODUCTION_RELEASE_APPROVED']){
  const p=copy(production);p.vars[name]='true';
  assert.equal(evalGate(p).checksPassed,false,name);
  const s=copy(staging);s.vars[name]='true';
  assert.equal(evalGate(production,s).checksPassed,false,name);
 }
});
test('8.1 refuses staging that shares production D1 or gains custom route or changed origin',()=>{
 const s=copy(staging);s.d1_databases[0].database_id=production.d1_databases[0].database_id;
 assert.equal(evalGate(production,s).checksPassed,false);
 const routed=copy(staging);routed.routes=['example.com/*'];assert.equal(evalGate(production,routed).checksPassed,false);
 const changed=copy(staging);changed.name='production-worker';assert.equal(evalGate(production,changed).checksPassed,false);
});
test('8.1 rejects invented provider PASS and fabricated E2E evidence',()=>{
 for(const mut of [m=>m.e2e[0].status='PASS',m=>m.e2e[0].correlationId='STY-fake',m=>m.status='GO',m=>m.productionExecutor.status='PASS',m=>m.providers.hotel.stagingMutation='PASS']){
  const m=copy(manifest);mut(m);assert.equal(evalGate(production,staging,m).checksPassed,false);
 }
});
test('8.1 enforces complete and unique 24-case matrix with three independent provider checks',()=>{
 const one=copy(manifest);one.e2e.pop();assert.equal(evalGate(production,staging,one).checksPassed,false);
 const duplicate=copy(manifest);duplicate.e2e[0]={...duplicate.e2e[1]};assert.equal(evalGate(production,staging,duplicate).checksPassed,false);
 const missing=copy(manifest);missing.independence=[];assert.equal(evalGate(production,staging,missing).checksPassed,false);
});
