import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../src/index.ts';
import {productionCheckoutAvailable} from '../src/contract03-production-executor.ts';
const origin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
test('production HTTP routes fail closed before any database access, even with flags on',async()=>{
 let calls=0;const DB={prepare(){calls++;throw Error('DB access forbidden')}};
 const env={DB,BOOKING_ENABLED:'true',BOOKING_EVENT_SCOPE:'production',PRODUCTION_RELEASE_APPROVED:'true',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'true',INTEROP_CONTRACT03_CHECKOUT_ENABLED:'true',INTEROP_CONTRACT03_PRICING_ENABLED:'true'};
 assert.equal(productionCheckoutAvailable(env,origin),false);
 for(const path of ['packages/custom/prepare','itineraries/PL-fixture/prepare',...['hold','payment','confirm','pay-and-confirm','fail-payment','status','cancel-line','accept-selection'].map(x=>'checkouts/recover/'+x)]){const r=await worker.fetch(new Request(origin+'/api/interop/production/'+path,{method:'POST',headers:{Origin:origin},body:'{}'}),env);assert.equal(r.status,503,path)}
 const staff=await worker.fetch(new Request(origin+'/api/interop/production/operator/JT-'+'a'.repeat(32)+'/observations'),env);assert.equal(staff.status,503);
 assert.equal(calls,0);
});
test('production UI selects explicit routes only when release and health are verified',()=>{
 const read=n=>readFileSync(new URL('../web/'+n,import.meta.url),'utf8');
 const health=read('cloudflare-status.js'),ui=read('checkout-simulation.js'),plan=read('interop-checkout.js');
 assert.ok(health.includes('health.productionCheckoutEnabled===true&&health.productionReleaseReady===true&&health.bookingEnabled===true'));
 assert.ok(health.includes('setEnabled(true,true)'));
 assert.ok(ui.includes('/api/interop/production/checkouts/'));
 assert.ok(plan.includes('/api/interop/production/itineraries/'));
 assert.ok(plan.includes("executionScope:'production'"));
});
