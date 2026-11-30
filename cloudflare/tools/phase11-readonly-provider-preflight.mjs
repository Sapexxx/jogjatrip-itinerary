/** Phase 11 real-provider HTTP reachability, GET-only and no credentials.
 * This is deliberately NOT an authenticated acceptance test. It never
 * requests HOLD, CONFIRM, RELEASE, CANCEL, payment or booking.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {releaseBlockers} from './check-contract03-release.mjs';

export const ORIGINS=Object.freeze({
 hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',
 transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev',
 wisata:'https://jogjawisata-interop-staging.vercel.app'
});
export const ENDPOINTS=Object.freeze(['/api/health','/api/v1/interop/capabilities']);
export const SYSTEMS=Object.freeze(['hotel','transport','wisata','itinerary']);
export const CASES=Object.freeze(['E1','E2','E3','E4','E5','E6']);
const redactedMessage=e=>e?.name==='TimeoutError'?'TIMEOUT':e?.name==='AbortError'?'ABORTED':'NETWORK_OR_TLS_ERROR';
export function isReadOnlyAllowed(url,method){
 const u=new URL(url);
 return method==='GET'&&u.protocol==='https:'&&u.username===''&&u.password===''&&u.search===''&&u.hash===''&&u.port===''&&
  Object.values(ORIGINS).some(origin=>{const allowed=new URL(origin);return u.origin===allowed.origin&&ENDPOINTS.includes(u.pathname)});
}
export async function probeReadOnly(fetcher=fetch){
 const results=[];
 for(const [provider,origin] of Object.entries(ORIGINS)){
  for(const endpoint of ENDPOINTS){
   const url=origin+endpoint;
   assert.equal(isReadOnlyAllowed(url,'GET'),true);
   let record={provider,endpoint,method:'GET',target:origin,scope:'REAL_ENDPOINT_READONLY_ONLY',httpStatus:null,reachable:false,authenticatedStagingVerified:false,contractCheckerPassed:false,transactionPassed:false,independencePassed:false};
   try{
    const r=await fetcher(url,{
     method:'GET',redirect:'error',cache:'no-store',
     headers:{Accept:'application/json'},
     signal:AbortSignal.timeout(12000)
    });
    record.httpStatus=r.status;
    record.reachable=r.status>=200&&r.status<500;
    record.publicGetOk=r.ok;
    record.access=r.status===401||r.status===403?'AUTH_REQUIRED_OR_DENIED':r.status===404?'ENDPOINT_NOT_FOUND':r.ok?'HTTP_OK_NOT_AUTHENTICATED':'HTTP_ERROR';
    // Do not parse or store any response body, cookies, auth headers or partner data.
    await r.body?.cancel();
   }catch(e){record.errorCode=redactedMessage(e);record.access='UNVERIFIED';}
   results.push(record);
  }
 }
 assert.equal(results.length,6);
 assert.ok(results.every(x=>x.method==='GET'&&!x.transactionPassed&&!x.independencePassed));
 return results;
}
const assertManifest=manifest=>{
 assert.equal(manifest.schemaVersion,1);assert.equal(manifest.contract,'0.3.0');
 assert.equal(manifest.status,'BLOCKED');assert.equal(manifest.developmentDecision,'ACCEPTANCE_DEFERRED_NOT_PASS');
 assert.equal(manifest.e2e.length,24);
 assert.ok(manifest.e2e.every(r=>r.status==='DEFERRED'&&!r.correlationId&&!r.logUrl&&!r.screenshotUrl));
 assert.equal(manifest.independence.length,3);
 assert.ok(manifest.independence.every(r=>r.status==='PENDING'&&!r.correlationId&&!r.logUrl&&!r.screenshotUrl));
 assert.equal(manifest.observation.status,'PENDING');
 assert.equal(manifest.productionExecutor.status,'PENDING');
 assert.equal(manifest.approvals.pm,null);assert.equal(manifest.approvals.owner,null);
 for(const p of Object.values(manifest.providers)){
  assert.equal(p.partnerTokenInstalled,false);
  assert.equal(p.stagingMutation,'PENDING');
  assert.equal(p.durableStorage,'PENDING');
 }
};
export function buildReleaseReport(manifest,probes,legacyI6){
 assertManifest(manifest);
 assert.equal(legacyI6.status,'BLOCKED');
 const blockers=releaseBlockers(manifest);
 assert.ok(blockers.length>0,'Release gate must not pass without actual evidence');
 const e2e=SYSTEMS.flatMap(origin=>CASES.map(caseId=>({
  origin,case:caseId,actualStatus:'DEFERRED_NOT_RUN',source:'RELEASE_MANIFEST',providerMutationPerformed:false,
  screenshotUrl:null,logUrl:null,correlationId:null
 })));
 const independence=Object.keys(ORIGINS).map(origin=>({
  origin,case:'E1_TRIP_OFF',actualStatus:'PENDING_NOT_RUN',
  jogjaTripDisabledForTest:false,providerBookingPerformed:false,
  stockBeforeAfterVerified:false,logUrl:null,correlationId:null
 }));
 return{
  schemaVersion:1,artifactType:'PHASE11_REAL_PROVIDER_READONLY_PREFLIGHT_NOT_ACCEPTANCE',
  createdAt:new Date().toISOString(),
  execution:'GET_ONLY_NO_AUTH_NO_MUTATION',
  providerReachability:probes,
  providerPRReadiness:[
   {provider:'hotel',repository:'FaridAzis/jogjastay-hotel-service',pr:28,atPreflight:'DRAFT_UNMERGED'},
   {provider:'transport',repository:'FaridAzis/jogjatrans-service',pr:27,atPreflight:'DRAFT_UNMERGED'},
   {provider:'wisata',repository:'FaridAzis/jogjawisata-service',pr:8,atPreflight:'DRAFT_UNMERGED'}
  ],
  acceptance:{actualE2ePassed:0,actualE2eDeferred:24,realCases:e2e,consumerDoubleUse:'PENDING'},
  independence:{passed:0,pending:3,cases:independence},
  observation:{hoursVerified:0,requiredHours:24,workersP95Verified:false,wisataActualLagVerified:false},
  release:{contract03:'NO_GO',i6_02:'BLOCKED',production:'BLOCKED',
   unmetContract03Criteria:blockers,providerOwnerApprovalVerified:false,productionDeployAuthorized:false},
  actions:{httpPostCount:0,liveProviderMutationCount:0,cloudflareDeploymentCount:0,featureFlagsChanged:false,d1MigrationsApplied:0}
 };
}
export function assertNoGo(report){
 assert.equal(report.acceptance.actualE2ePassed,0);
 assert.equal(report.acceptance.actualE2eDeferred,24);
 assert.equal(report.independence.passed,0);assert.equal(report.independence.pending,3);
 assert.equal(report.release.contract03,'NO_GO');
 assert.equal(report.release.production,'BLOCKED');
 assert.ok(report.release.unmetContract03Criteria.length>=20);
 assert.equal(report.actions.httpPostCount,0);
 assert.equal(report.actions.liveProviderMutationCount,0);
 assert.equal(report.actions.cloudflareDeploymentCount,0);
 assert.equal(report.actions.featureFlagsChanged,false);
 assert.equal(report.actions.d1MigrationsApplied,0);
 return true;
}
export async function run(){
 const local=fileURLToPath(new URL('../docs/contract03-release-evidence.json',import.meta.url));
 const legacy=fileURLToPath(new URL('../docs/i6-release-evidence.json',import.meta.url));
 const [manifest,i6]=await Promise.all([fs.readFile(local,'utf8').then(JSON.parse),fs.readFile(legacy,'utf8').then(JSON.parse)]);
 const probe=await probeReadOnly();
 const report=buildReleaseReport(manifest,probe,i6);
 assertNoGo(report);
 const dir=path.resolve(process.env.PHASE11_REPORT_DIR||'phase11-report');
 await fs.mkdir(dir,{recursive:true});
 await fs.writeFile(path.join(dir,'readiness.json'),JSON.stringify(report,null,2)+'\n','utf8');
 await fs.writeFile(path.join(dir,'summary.md'),[
 '# Phase 11 read-only staging probe, NOT real provider acceptance','',
 'Date: '+report.createdAt,'',
 '| Provider | Endpoint | HTTP | Access | Actual E2E |',
 '|---|---|---|---|---|',
 ...probe.map(x=>`| ${x.provider} | \`${x.endpoint}\` | ${x.httpStatus??'unavailable'} | ${x.access} | NOT RUN |`),
 '',
 '- 24/24 real E2E: DEFERRED, 0 verified passes',
 '- 3/3 real independence cases: PENDING, 0 verified passes',
 '- Provider owner approval/auth credentials: NOT VERIFIED',
 '- 24-hour event observation: NOT VERIFIED',
 '- I6 / Contract 0.3 production release: **NO-GO**',
 '- All probes were unauthenticated GET only, no provider writes',
 ''
 ].join('\n'),'utf8');
 console.log(JSON.stringify({artifactType:report.artifactType,checks:probe.map(({provider,endpoint,httpStatus,access})=>({provider,endpoint,httpStatus,access})),acceptance:'0/24 REAL PASSED; 24 DEFERRED',independence:'0/3 REAL PASSED; 3 PENDING',i6:'BLOCKED',unmetCriteria:report.release.unmetContract03Criteria.length,output:dir},null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await run();
