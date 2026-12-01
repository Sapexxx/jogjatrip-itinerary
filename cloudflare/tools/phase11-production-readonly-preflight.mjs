/** Phase 11 controlled-production alternative: read-only public reachability ONLY.
 * No credentials, no redirects, no response bodies, no transactions, no deployment.
 * HTTP 200 is NOT Contract 0.3 acceptance and NOT authorization for production mutation.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const TARGETS=Object.freeze({
  hotel:Object.freeze({origin:'https://jogjastay-hotel-service.jogjawisata.workers.dev',endpoints:Object.freeze(['/api/v1/health','/api/v1/interop/capabilities'])}),
  transport:Object.freeze({origin:'https://jogjatrans-service.jogjawisata.workers.dev',endpoints:Object.freeze(['/api/v1/health','/api/v1/interop/capabilities'])}),
  wisata:Object.freeze({origin:'https://jogjawisata-service.vercel.app',endpoints:Object.freeze(['/api/health','/api/v1/interop/capabilities'])}),
  itinerary:Object.freeze({origin:'https://jogjatrip-itinerary.azzahraghania110.workers.dev',endpoints:Object.freeze(['/api/health'])})
});
export function isPermittedGet(value,method){
  if(method!=='GET')return false;
  try {
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash)return false;
    return Object.values(TARGETS).some(t=>u.origin===new URL(t.origin).origin&&t.endpoints.includes(u.pathname));
  }catch{return false}
}
const networkError=e=>e?.name==='TimeoutError'?'TIMEOUT':e?.name==='AbortError'?'ABORTED':'NETWORK_OR_TLS_ERROR';
export async function probeProduction(fetcher=fetch){
  const results=[];
  for(const [system,t] of Object.entries(TARGETS)){
    for(const endpoint of t.endpoints){
      const url=t.origin+endpoint;
      assert.equal(isPermittedGet(url,'GET'),true);
      const record={system,endpoint,scope:'PRODUCTION_READ_ONLY',method:'GET',
        httpStatus:null,access:'UNVERIFIED',codeVersionVerified:false,
        contractVersionVerified:false,authenticationVerified:false,
        mutationTested:false,availabilityVerified:false,checkoutVerified:false};
      try{
        const r=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',
          headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
        record.httpStatus=r.status;
        record.access=r.status===401||r.status===403?'AUTH_REQUIRED_OR_DENIED'
          :r.status===404?'NOT_FOUND':r.ok?'HTTP_SUCCESS_NOT_ACCEPTANCE':'HTTP_ERROR';
        // Never read or persist body, cookies, tokens, redirects or customer data.
        await r.body?.cancel();
      }catch(e){record.networkError=networkError(e);}
      results.push(record);
    }
  }
  assert.equal(results.length,7);
  return results;
}
export function makeReport(manifest,results){
  assert.equal(manifest.status,'BLOCKED','Production probe may not change the release gate');
  assert.equal(manifest.developmentDecision,'ACCEPTANCE_DEFERRED_NOT_PASS');
  assert.equal(manifest.e2e.length,24);
  assert.ok(manifest.e2e.every(x=>x.status==='DEFERRED'));
  assert.equal(manifest.independence.length,3);
  assert.ok(manifest.independence.every(x=>x.status==='PENDING'));
  assert.equal(results.length,7);
  assert.ok(results.every(x=>x.method==='GET'&&!x.mutationTested&&!x.checkoutVerified));
  return {
    schemaVersion:1,
    kind:'PHASE11_PRODUCTION_READ_ONLY_PROBE_NOT_ACCEPTANCE',
    generatedAt:new Date().toISOString(),
    checks:results,
    stage1bA:'PUBLIC_GET_PROBED_ONLY',
    stage1bB:'CONTRACT_SOURCE_AUDIT_SEPARATE_NO_RUNTIME_CERTIFICATION',
    stage1bC:'NOT_RUN_REQUIRES_PROVIDER_OWNER_PERMISSION_AND_ISOLATED_TEST_INVENTORY',
    stage1bD:'NOT_RUN_REQUIRES_AUTHORIZED_CORRELATED_PROVIDER_EVENTS_AND_STOCK_PROOF',
    stage1c:'PENDING_REVIEWED_PRODUCTION_TEST_EXCEPTION_AND_TEST_DATA_GUARDS',
    stage1d:'PENDING_REAL_ACCEPTANCE_EVIDENCE',
    realE2e:{passed:0,deferred:24},
    realIndependence:{passed:0,pending:3},
    eventObservation:'NOT_RUN',
    ownerApprovalsVerified:false,
    httpMutationCount:0,
    productionDeploymentCount:0,
    featureFlagChanges:0,
    releaseGate:'NO_GO'
  };
}
export async function run(){
  const file=fileURLToPath(new URL('../docs/contract03-release-evidence.json',import.meta.url));
  const manifest=JSON.parse(await fs.readFile(file,'utf8'));
  const checks=await probeProduction();
  const report=makeReport(manifest,checks);
  const folder=path.resolve(process.env.PHASE11_PRODUCTION_REPORT_DIR||'phase11-production-report');
  await fs.mkdir(folder,{recursive:true});
  await fs.writeFile(path.join(folder,'readiness.json'),JSON.stringify(report,null,2)+'\n');
  const lines=['# Production read-only preflight (NOT acceptance)','',
    'Only public unauthenticated GET requests; no transaction, no release authorization.','',
    '| System | Endpoint | HTTP | Classification |',
    '|---|---|---|---|'];
  for(const r of checks)lines.push('| '+r.system+' | '+r.endpoint+' | '+(r.httpStatus??'unreachable')+' | '+r.access+' |');
  lines.push('','24 real E1–E6 cases: DEFERRED. Three real independence tests: PENDING.',
    'No owner permission, dedicated fixture inventory, payment verification or event propagation has been established.',
    'Contract 0.3 / I6 release remains NO-GO.','');
  await fs.writeFile(path.join(folder,'summary.md'),lines.join('\n'));
  console.log(JSON.stringify({kind:report.kind,results:checks.map(({system,endpoint,httpStatus,access})=>({system,endpoint,httpStatus,access})),
    realE2e:'0/24',independence:'0/3',productionMutation:0,gate:'NO_GO'}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await run();
