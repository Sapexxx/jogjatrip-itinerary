import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {verifySource,verifyRuntime,verifyHealth,smokeAssetPath,DB} from '../tools/phase11-closed-staging-refresh.mjs';
const json=n=>JSON.parse(fs.readFileSync(new URL('../'+n,import.meta.url),'utf8'));
const s=json('wrangler.phase3-staging.jsonc'),p=json('wrangler.jsonc'),e=json('docs/contract03-release-evidence.json');
const m=fs.readdirSync(new URL('../migrations/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort();
test('closed staging refresh is isolated and cannot enable feature flags or fake evidence',()=>{
 assert.equal(verifySource(s,p,e,m).release,'NO_GO');
 for(const mutate of [x=>x.name=p.name,x=>x.d1_databases[0].database_id=p.d1_databases[0].database_id,x=>x.vars.INTEROP_HOLDS='true',x=>x.vars.BOOKING_EVENT_POLL_MODE='scheduled',x=>delete x.vars.BOOKING_ENABLED,x=>x.vars.WISATA_API_URL=p.vars.WISATA_API_URL,x=>x.routes=['example.com/*']]){
  const bad=structuredClone(s);mutate(bad);assert.throws(()=>verifySource(bad,p,e,m));
 }
 const forged=structuredClone(e);forged.e2e[0].status='PASS';assert.throws(()=>verifySource(s,p,forged,m));
});
test('runtime preflight rejects live gates, mismatched binding, pending transaction and incomplete schema',()=>{
 const bindings=[...Object.entries(s.vars).map(([name,text])=>({type:'plain_text',name,text})),{type:'d1',name:'DB',id:DB}];
 const d={versions:[{version_id:'fixture-version',percentage:100}]},rows=[m.map(name=>({name})),[{checkouts:0,orders:0,active_locks:0,simulated_payments:0,uncertain_ops:0}]];
 assert.equal(verifyRuntime(bindings,d,rows,m).providerRequests,0);
 const bad=structuredClone(bindings);bad.find(x=>x.name==='INTEROP_HOLDS').text='true';assert.throws(()=>verifyRuntime(bad,d,rows,m));
 const scheduled=structuredClone(bindings);scheduled.find(x=>x.name==='BOOKING_EVENT_POLL_MODE').text='scheduled';assert.throws(()=>verifyRuntime(scheduled,d,rows,m));
 const wrong=structuredClone(bindings);wrong.find(x=>x.type==='d1').id=p.d1_databases[0].database_id;assert.throws(()=>verifyRuntime(wrong,d,rows,m));
 const busy=structuredClone(rows);busy[1][0].active_locks=1;assert.throws(()=>verifyRuntime(bindings,d,busy,m));
 assert.throws(()=>verifyRuntime(bindings,d,[rows[0].slice(1),rows[1]],m));
});
test('staging health requires explicit false flags including new production checkout gate',()=>{
 const keys=['bookingEnabled','bookingEventFeedEnabled','simulationCustomerEnabled','interopPreparationEnabled','simulatedPaymentPreparationEnabled','phase4DemoEnabled','contract03PricingEnabled','contract03CheckoutEnabled','contract03CancelEnabled','productionReleaseReady','productionCheckoutEnabled','productionPrerequisitesConfigured','interopMonitorEnabled','singleServiceBuilderEnabled'];
 const h={service:'JogjaTrip',status:'ok',...Object.fromEntries(keys.map(k=>[k,false]))};verifyHealth(h);
 for(const k of keys){assert.throws(()=>verifyHealth({...h,[k]:true}));assert.throws(()=>verifyHealth({...h,[k]:undefined}))}
});

test('smoke requests canonical HTML root while preserving strict asset paths',()=>{
 assert.equal(smokeAssetPath('index.html'),'/');
 for(const file of ['checkout.js','checkout-experience.js','checkout-simulation.js','pages/checkout-experience.css','pages/footer.css']){
  assert.equal(smokeAssetPath(file),'/'+file);
 }
 for(const bad of ['other.html','../index.html','/checkout.js','//foreign.css','https://example.com/x.js','x.js?redirect=1']){
  assert.throws(()=>smokeAssetPath(bad),bad);
 }
});
