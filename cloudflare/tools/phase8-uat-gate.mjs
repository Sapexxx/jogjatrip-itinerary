/** Fase 8 internal UAT readiness: never authorizes production or provider mutation. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const file=fileURLToPath(import.meta.url);
const root=path.resolve(path.dirname(file),'..');
const systems=['hotel','transport','wisata','itinerary'];
const providers=systems.slice(0,3);
const flags=vars=>Object.entries(vars||{}).filter(([name])=>/ENABLED$|APPROVED$/.test(name)||name==='INTEROP_HOLDS');
export function inspectInternalUat({production,staging,manifest}){
 const failures=[],require=(ok,label)=>{if(!ok)failures.push(label)};
 require(production?.name==='jogjatrip-itinerary','Production Worker name changed');
 require(staging?.name==='jogjatrip-phase3-staging','Staging Worker name changed');
 require(staging?.preview_urls===false,'Staging previews must remain disabled');
 require(!staging?.route&&!staging?.routes&&!staging?.env,'Staging custom routes/environments not allowed');
 require(staging?.vars?.PAYMENT_MODE==='simulated','Staging must use simulated payments');
 require(staging?.vars?.INTEROP_STAGING_APPROVED==='false','Staging mutations must remain disabled');
 require(production?.d1_databases?.[0]?.database_id==='7fa5e947-232d-4cb1-b856-4b194fe16a5b','Production D1 binding changed');
 require(staging?.d1_databases?.[0]?.database_id==='80b97a6c-12d6-4906-940f-09af6b9aa9a8','Staging D1 binding changed');
 require(production?.d1_databases?.[0]?.database_id!==staging?.d1_databases?.[0]?.database_id,'Staging and production D1 must differ');
 for(const [name,vars] of [['production',production?.vars],['production preview',production?.previews?.vars],['staging',staging?.vars]]){
  const found=flags(vars);
  require(found.length===18,name+': exactly 18 gated flags required');
  require(found.every(([,v])=>v==='false'),name+': all mutation and release flags must be OFF');
 }
 require(manifest?.contract==='0.3.0'&&manifest?.schemaVersion===1,'Manifest contract version');
 require(manifest?.status==='BLOCKED'&&manifest?.developmentDecision==='ACCEPTANCE_DEFERRED_NOT_PASS','Actual provider release must remain NO-GO');
 const expected=systems.flatMap(origin=>Array.from({length:6},(_,i)=>origin+':E'+(i+1)));
 const observed=(manifest?.e2e||[]).map(x=>x.origin+':'+x.case);
 require(observed.length===24&&new Set(observed).size===24&&expected.every(x=>observed.includes(x)),'Require exactly 24 distinct real-provider E2E slots');
 require((manifest?.e2e||[]).every(x=>x.status==='DEFERRED'&&!x.correlationId&&!x.logUrl&&!x.screenshotUrl),'Real-provider E2E must not be fabricated as PASS');
 require((manifest?.independence||[]).length===3&&providers.every(origin=>manifest.independence.some(x=>x.origin===origin&&x.case==='E1_TRIP_OFF'&&x.status==='PENDING')),'Three independence tests must remain pending');
 require(providers.every(p=>manifest?.providers?.[p]?.stagingMutation==='PENDING'&&manifest?.providers?.[p]?.partnerTokenInstalled===false),'Provider credentials/acceptance must remain deferred');
 require(manifest?.productionExecutor?.status==='PENDING','Production executor cannot be deemed ready');
 return {schema:'phase8-internal-uat-v1',internalFixtureDemoGate:failures.length===0?'READY':'BLOCKED',actualProviderAcceptance:'DEFERRED_NOT_RUN',productionRelease:'NO_GO',gatedFeatureFlags:18,realProviderE2E:{total:24,passed:0,deferred:24},independence:{total:3,passed:0,pending:3},checksPassed:failures.length===0,failures};
}
export async function readOnlyStagingHealth(origin='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev'){
 const expected='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
 assert.equal(origin,expected,'Only the pinned internal staging origin is permitted');
 let response;
 for(let attempt=0;attempt<3;attempt++){
  try{response=await fetch(expected+'/api/health',{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(response.status===200)break;await response.body?.cancel();
  }catch(error){if(attempt===2)throw error}
 }
 assert.equal(response?.status,200,'Staging GET /api/health must pass');
 const health=await response.json();
 assert.equal(health.service,'JogjaTrip');
 assert.equal(health.status,'ok');
 for(const key of ['bookingEnabled','simulationCustomerEnabled','interopPreparationEnabled','contract03CheckoutEnabled','productionReleaseReady','productionPrerequisitesConfigured'])
  assert.equal(health[key],false,'Staging runtime feature '+key+' must remain OFF');
 return {origin:expected,path:'/api/health',method:'GET',status:200,bookingEnabled:health.bookingEnabled,simulationCustomerEnabled:health.simulationCustomerEnabled,contract03CheckoutEnabled:health.contract03CheckoutEnabled,productionReleaseReady:health.productionReleaseReady};
}
if(process.argv[1]&&path.resolve(process.argv[1])===file){
 const production=JSON.parse(await fs.readFile(path.join(root,'wrangler.jsonc'),'utf8'));
 const staging=JSON.parse(await fs.readFile(path.join(root,'wrangler.phase3-staging.jsonc'),'utf8'));
 const manifest=JSON.parse(await fs.readFile(path.join(root,'docs/contract03-release-evidence.json'),'utf8'));
 const result=inspectInternalUat({production,staging,manifest});
 const report={...result,createdAt:new Date().toISOString(),commit:process.env.GITHUB_SHA||'local',stagingHealth:null};
 if(result.checksPassed&&process.env.PHASE8_VERIFY_STAGING==='true'){
  try{report.stagingHealth=await readOnlyStagingHealth()}
  catch(e){report.checksPassed=false;report.internalFixtureDemoGate='BLOCKED';report.failures.push('Read-only staging health: '+String(e.message||e))}
 }
 const out=path.resolve(process.env.PHASE8_REPORT_FILE||'phase8-report/readiness.json');
 await fs.mkdir(path.dirname(out),{recursive:true});await fs.writeFile(out,JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 if(!report.checksPassed)process.exitCode=1;
}
