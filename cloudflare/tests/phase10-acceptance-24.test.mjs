/** 24 distinct origin × scenario simulated acceptance checks.
 * NO three-provider real staging connection and NO origin-app HTTP execution.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ORIGINS,SCENARIOS,runScenario,run24Scenarios,reportCSV} from '../tools/phase10-acceptance-rehearsal.mjs';

const expected={
 E1:{state:'CONFIRMED',vouchersIssued:3,approvedTotal:30000},
 E2:{state:'CONFIRMED_WITH_OPTIONAL_OMISSION',vouchersIssued:2,approvedTotal:20000},
 E3:{state:'PRICE_CONSENT_REQUIRED',vouchersIssued:0,approvedTotal:30000},
 E4:{state:'COMPENSATED',vouchersIssued:0,approvedTotal:30000},
 E5:{state:'PARTIALLY_REFUNDED',vouchersIssued:3,approvedTotal:30000,refundAmount:4000,refundVerified:true},
 E6:{state:'PENDING_CONFIRMATION',vouchersIssued:2,approvedTotal:30000}
};
const prefixes={hotel:'STY-',transport:'TRN-',wisata:'WIS-',itinerary:'TRP-'};
for(const origin of ORIGINS)for(const scenario of SCENARIOS){
 test('Phase 10 simulated '+origin+' / '+scenario+' (not actual provider acceptance)',async()=>{
  const v=await runScenario(origin,scenario);
  assert.equal(v.id,origin+':'+scenario);
  assert.equal(v.origin,origin);assert.equal(v.case,scenario);
  assert.deepEqual(Object.fromEntries(Object.entries(expected[scenario]).map(([k])=>[k,v[k]])),expected[scenario]);
  assert.ok(v.correlationId.startsWith(prefixes[origin]));
  assert.equal(v.orderProviders.length,3);
  assert.equal(new Set(v.orderProviders).size,3);
  assert.equal(v.simulationScope,'LOCAL_MOCKS_ONLY');
  assert.equal(v.execution,'SIMULATED_PASS');
  assert.equal(v.providerStagingCalled,false);
  assert.equal(v.providerProductionCalled,false);
  assert.equal(v.originatingApplicationExecuted,false);
  assert.equal(v.liveProviderMutationCount,0);
  assert.equal(v.acceptanceProvider,'DEFERRED_NOT_RUN');
  assert.equal(v.productionRelease,'NO_GO');
  assert.equal(v.paymentMode,'simulated');
  if(scenario==='E2')assert.equal(v.removedOptionalProviders.length,1);
  if(scenario==='E3')assert.equal(v.syntheticCalls.POST,0);
  if(scenario==='E4')assert.equal(v.syntheticCalls.RELEASE,3);
  if(scenario==='E5')assert.equal(v.syntheticCalls.CANCEL,1);
  if(scenario==='E6'){assert.equal(v.syntheticCalls.CONFIRM,3);assert.ok(v.unresolvedProvider)}
 });
}
test('Phase 10 24 simulation rows are unique, report is explicitly NOT a real acceptance manifest',async()=>{
 const report=await run24Scenarios();
 assert.equal(report.totals.total,24);assert.equal(report.totals.simulatedPassed,24);
 assert.equal(report.totals.realProviderPassed,0);assert.equal(report.totals.realProviderDeferred,24);
 assert.equal(report.totals.providerIndependencePending,3);assert.equal(report.totals.productionRelease,'NO_GO');
 assert.equal(report.totals.featuresEnabled,false);assert.equal(report.reportKind,'PHASE10_INTERNAL_REHEARSAL_NOT_ACCEPTANCE');
 assert.equal(new Set(report.results.map(x=>x.correlationId)).size,24);
 for(const origin of ORIGINS)assert.deepEqual(report.results.filter(x=>x.origin===origin).map(x=>x.case),SCENARIOS);
 const csv=reportCSV(report);assert.equal(csv.trim().split('\r\n').length,25);
 assert.match(csv,/SIMULATED_PASS/);assert.match(csv,/DEFERRED_NOT_RUN/);
 assert.doesNotMatch(csv,/Bearer|Synthetic Test|0800000000|fixture-partner-token/);
});
test('Phase 10 release-gate remains unaltered: 24 real E2E DEFERRED, all runtime flags OFF',()=>{
 const root=new URL('../',import.meta.url);
 const m=JSON.parse(readFileSync(new URL('docs/contract03-release-evidence.json',root)));
 const p=JSON.parse(readFileSync(new URL('wrangler.jsonc',root)));
 const s=JSON.parse(readFileSync(new URL('wrangler.phase3-staging.jsonc',root)));
 assert.equal(m.contract,'0.3.0');assert.equal(m.status,'BLOCKED');
 assert.equal(m.developmentDecision,'ACCEPTANCE_DEFERRED_NOT_PASS');
 assert.equal(m.productionExecutor.status,'PENDING');
 assert.equal(m.e2e.length,24);assert.ok(m.e2e.every(x=>x.status==='DEFERRED'));
 assert.equal(m.independence.length,3);assert.ok(m.independence.every(x=>x.status==='PENDING'));
 assert.equal(p.name,'jogjatrip-itinerary');
 assert.equal(s.name,'jogjatrip-phase3-staging');
 assert.notEqual(p.d1_databases[0].database_id,s.d1_databases[0].database_id);
 for(const [scope,vars] of [['production',p.vars],['production-preview',p.previews.vars],['staging',s.vars]]){
  const flags=Object.entries(vars).filter(([k])=>/ENABLED$|APPROVED$/.test(k)||k==='INTEROP_HOLDS');
  assert.equal(flags.length,18,scope);
  assert.ok(flags.every(([,v])=>v==='false'),scope);
 }
});
test('Phase 10 rejects invented origin or scenario before a single fixture call',async()=>{
 await assert.rejects(runScenario('unknown','E1'),/INVALID_SYNTHETIC_CASE/);
 await assert.rejects(runScenario('hotel','E7'),/INVALID_SYNTHETIC_CASE/);
});
