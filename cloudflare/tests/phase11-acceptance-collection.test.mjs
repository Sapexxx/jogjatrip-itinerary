import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeEvidencePlan,planCSV} from '../tools/phase11-acceptance-collection.mjs';
const manifest=JSON.parse(fs.readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));
test('acceptance collection has exactly 24 E2E and 3 independence blank rows; no false evidence',()=>{
 const before=JSON.stringify(manifest),p=makeEvidencePlan(manifest);
 assert.equal(p.cases.length,27);assert.equal(new Set(p.cases.map(x=>x.id)).size,27);
 assert.equal(p.cases.filter(x=>x.scenario==='E1_TRIP_OFF').length,3);
 assert.equal(p.release,'NO_GO');assert.equal(p.actualPassed,0);assert.equal(p.providerRequests,0);
 assert.ok(p.cases.every(x=>x.status==='NOT_RUN'&&x.requiredChecks.length>=4&&Object.values(x.collection).every(v=>v===null)));
 assert.equal(p.observation.minimumHours,24);assert.equal(p.observation.workersP95MaximumMinutes,5);
 assert.equal(planCSV(p).trim().split('\r\n').length,28);assert.equal(JSON.stringify(manifest),before);
});
test('offline plan generator rejects partial, duplicate, or falsely passed manifest',()=>{
 for(const change of [m=>m.e2e.pop(),m=>m.e2e[0]=m.e2e[1],m=>m.e2e[0].status='PASS',m=>m.independence[0].correlationId='STY-FAKE',m=>m.status='GO',m=>m.approvals.pm='https://example.invalid']){
  const bad=structuredClone(manifest);change(bad);assert.throws(()=>makeEvidencePlan(bad));
 }
});
