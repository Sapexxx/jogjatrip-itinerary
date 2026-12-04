/** Closed staging refresh. No provider requests, schema changes or release decisions. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import path from 'node:path';
export const STAGING='jogjatrip-phase3-staging';
export const ORIGIN='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
export const DB='80b97a6c-12d6-4906-940f-09af6b9aa9a8';
const PEERS={HOTEL_API_URL:'https://jogjastay-interop-02.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-interop-staging.vercel.app',TRANSPORT_API_URL:'https://jogjatrans-interop-02.jogjawisata.workers.dev'};
const FLAG_NAMES=['BOOKING_ENABLED','BOOKING_EVENT_ENABLED','INTEROP_CONTRACT03_CANCEL_ENABLED','INTEROP_CONTRACT03_CHECKOUT_ENABLED','INTEROP_CONTRACT03_MAINTENANCE_ENABLED','INTEROP_CONTRACT03_PRICING_ENABLED','INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED','INTEROP_HOLDS','INTEROP_LOG_ENABLED','INTEROP_MONITOR_ENABLED','INTEROP_PREPARE_ENABLED','INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED','INTEROP_SIMULATION_CUSTOMER_ENABLED','INTEROP_SIMULATION_EXECUTION_ENABLED','INTEROP_STAGING_APPROVED','PHASE4_DEMO_ENABLED','PRODUCTION_RELEASE_APPROVED','SINGLE_SERVICE_BUILDER_ENABLED'].sort();
export function closedFlags(vars){
 const entries=Object.entries(vars).filter(([k])=>/ENABLED$|APPROVED$|^INTEROP_HOLDS$/.test(k));
 assert.deepEqual(entries.map(([k])=>k).sort(),FLAG_NAMES);
 assert.ok(entries.every(([,v])=>v==='false'),'All 18 flags must remain literal false');
}
export function verifySource(staging,prod,evidence,migrations){
 assert.equal(staging.name,STAGING);assert.equal(prod.name,'jogjatrip-itinerary');
 assert.deepEqual(staging.d1_databases,[{binding:'DB',database_name:'jogjatrip-phase3-staging-db',database_id:DB,migrations_dir:'migrations'}]);
 assert.ok(![...prod.d1_databases,...prod.previews.d1_databases].some(x=>x.database_id===DB));
 assert.equal(staging.main,'src/index.ts');assert.deepEqual(staging.assets,{directory:'./web',binding:'ASSETS',run_worker_first:['/api/*']});
 assert.equal(staging.preview_urls,false);assert.equal(staging.workers_dev,true);assert.ok(!staging.route&&!staging.routes&&!staging.env);
 assert.equal(staging.vars.INTEROP_STAGING_WORKER_ORIGIN,ORIGIN);assert.equal(staging.vars.PAYMENT_MODE,'simulated');assert.equal(staging.vars.BOOKING_EVENT_SCOPE,'staging');
 for(const [key,value] of Object.entries(PEERS))assert.equal(staging.vars[key],value,key);
 for(const vars of [staging.vars,prod.vars,prod.previews.vars]){closedFlags(vars);assert.equal(vars.BOOKING_EVENT_POLL_MODE,'manual');}
 assert.deepEqual(staging.triggers,{crons:['*/2 * * * *']});
 assert.equal(evidence.status,'BLOCKED');assert.equal(evidence.developmentDecision,'ACCEPTANCE_DEFERRED_NOT_PASS');
 assert.equal(evidence.e2e.length,24);assert.ok(evidence.e2e.every(x=>x.status==='DEFERRED'));
 assert.equal(evidence.independence.length,3);assert.ok(evidence.independence.every(x=>x.status==='PENDING'));
 assert.equal(migrations.length,13);
 return {kind:'CLOSED_STAGING_SOURCE_ONLY',flags:18,migrations:13,release:'NO_GO'};
}
export function verifyRuntime(bindings,deployment,dbRows,migrations){
 const vars=Object.fromEntries(bindings.filter(x=>x.type==='plain_text').map(x=>[x.name,x.text]));
 closedFlags(vars);assert.ok(vars.BOOKING_EVENT_POLL_MODE===undefined||vars.BOOKING_EVENT_POLL_MODE==='manual','Closed runtime must not opt in to scheduled event polling');assert.equal(vars.BOOKING_EVENT_SCOPE,'staging');assert.equal(vars.INTEROP_STAGING_WORKER_ORIGIN,ORIGIN);assert.equal(vars.PAYMENT_MODE,'simulated');
 for(const [key,value] of Object.entries(PEERS))assert.equal(vars[key],value,key);
 const db=bindings.filter(x=>x.type==='d1');assert.equal(db.length,1);assert.equal(db[0].name,'DB');assert.equal(db[0].id,DB);
 assert.deepEqual(dbRows[0].map(x=>x.name),migrations);assert.deepEqual(dbRows[1],[{checkouts:0,orders:0,active_locks:0,simulated_payments:0,uncertain_ops:0}]);
 assert.ok(deployment?.versions?.length===1&&deployment.versions[0].percentage===100&&typeof deployment.versions[0].version_id==='string');
 return {kind:'CLOSED_STAGING_RUNTIME_READONLY',version:deployment.versions[0].version_id,flags:18,migrations:migrations.length,counts:dbRows[1][0],providerRequests:0};
}
const root=fileURLToPath(new URL('../',import.meta.url));
const readJson=async name=>JSON.parse(await fs.readFile(path.join(root,name),'utf8'));
const local=async()=>{const [s,p,e,files]=await Promise.all([readJson('wrangler.phase3-staging.jsonc'),readJson('wrangler.jsonc'),readJson('docs/contract03-release-evidence.json'),fs.readdir(path.join(root,'migrations'))]);const migrations=files.filter(x=>x.endsWith('.sql')).sort();return {report:verifySource(s,p,e,migrations),migrations}};
async function runtime(migrations){
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
 assert.equal(account,'50c5789f4e6e123745c2fbf3004e1c44');assert.ok(token,'Dedicated staging deployment credential required');
 const api='https://api.cloudflare.com/client/v4/accounts/'+account;
 async function request(suffix,body){
  const r=await fetch(api+suffix,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.ok(r.ok,'Cloudflare staging preflight HTTP '+r.status);
  const j=await r.json();assert.equal(j.success,true,'Cloudflare staging request failed');return j.result;
 }
 const [s,d,q]=await Promise.all([request('/workers/scripts/'+STAGING+'/settings'),request('/workers/scripts/'+STAGING+'/deployments?per_page=1'),request('/d1/database/'+DB+'/query',{batch:[{sql:'SELECT name FROM d1_migrations ORDER BY name'},{sql:"SELECT (SELECT COUNT(*) FROM jt_checkout_requests) AS checkouts,(SELECT COUNT(*) FROM jt_orders) AS orders,(SELECT COUNT(*) FROM jt_order_locks WHERE owner_hash IS NOT NULL) AS active_locks,(SELECT COUNT(*) FROM jt_simulated_payments) AS simulated_payments,(SELECT COUNT(*) FROM jt_interop_operations WHERE state IN ('UNKNOWN','IN_FLIGHT')) AS uncertain_ops"}]})]);
 assert.ok(q.length===2&&q.every(x=>x.success===true));
 const deployment=d.deployments[0];
 const settingsReport=verifyRuntime(s.bindings,deployment,q.map(x=>x.results),migrations);
 const active=await request('/workers/scripts/'+STAGING+'/versions/'+settingsReport.version);
 const activeReport=verifyRuntime(active.resources.bindings,deployment,q.map(x=>x.results),migrations);
 assert.equal(activeReport.version,settingsReport.version);
 return activeReport;
}
export function verifyHealth(h){
 assert.equal(h.service,'JogjaTrip');assert.equal(h.status,'ok');
 for(const k of ['bookingEnabled','bookingEventFeedEnabled','simulationCustomerEnabled','interopPreparationEnabled','simulatedPaymentPreparationEnabled','phase4DemoEnabled','contract03PricingEnabled','contract03CheckoutEnabled','contract03CancelEnabled','productionReleaseReady','productionCheckoutEnabled','productionPrerequisitesConfigured','interopMonitorEnabled','singleServiceBuilderEnabled'])assert.equal(h[k],false,k);
}
// Cloudflare Static Assets' HTML clean-URL handling redirects /index.html to /.
// Fetch the canonical root directly. Every response must still be HTTP 200 and
// match the exact local SHA-256; other redirects must not be followed.
export function smokeAssetPath(file){
 if(file==='index.html')return '/';
 assert.match(file,/^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|css)$/,'Unexpected smoke asset path');
 return '/'+file;
}
async function smoke(){
 const get=async suffix=>{
  const r=await fetch(ORIGIN+suffix,{method:'GET',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,200,'Smoke GET '+suffix+' returned HTTP '+r.status+' (redirects not accepted)');
  return r;
 };
 verifyHealth(await(await get('/api/health')).json());
 const assets=['index.html','checkout.js','checkout-experience.js','checkout-simulation.js','interop-checkout.js','order-details.js','order-status.js','cloudflare-status.js','style.css','pages/checkout-experience.css','pages/footer.css'];
 const hash=x=>createHash('sha256').update(x).digest('hex');
 for(const file of assets){const actual=Buffer.from(await(await get(smokeAssetPath(file)+'?closedRefresh='+encodeURIComponent(process.env.GITHUB_SHA||'manual'))).arrayBuffer());const expected=await fs.readFile(path.join(root,'web',file));assert.equal(hash(actual),hash(expected),file+' deployment content mismatch')}
 return {kind:'STAGING_OWN_HEALTH_ASSET_GET_ONLY',assetCount:assets.length,providerRequests:0,release:'NO_GO'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {report,migrations}=await local();
 const mode=process.argv[2]||'source';
 assert.ok(['source','runtime','smoke'].includes(mode));
 const result=mode==='runtime'?await runtime(migrations):mode==='smoke'?await smoke():report;
 console.log(JSON.stringify(result,null,2));
}
