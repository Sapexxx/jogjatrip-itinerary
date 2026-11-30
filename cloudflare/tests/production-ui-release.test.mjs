import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/production-ui.ts';
import fs from 'node:fs';
test('production release remains nontransactional even if unsafe environment flags are supplied',async()=>{
 const env={DB:{prepare(){throw Error('Unexpected D1 access')}},ASSETS:{fetch:async()=>new Response('UI')},BOOKING_ENABLED:'true',INTEROP_HOLDS:'true',INTEROP_PREPARE_ENABLED:'true',INTEROP_SIMULATION_EXECUTION_ENABLED:'true',PHASE4_DEMO_ENABLED:'true',BOOKING_EVENT_ENABLED:'true'};
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Unexpected provider call')};
 try{const send=(path,method='GET')=>worker.fetch(new Request('https://production.test'+path,{method,...(method==='POST'?{body:'{}'}:{})}),env);
 const h=await (await send('/api/health')).json();assert.equal(h.release,'phase0-5-ui');for(const k of ['bookingEnabled','interopPreparationEnabled','simulatedPaymentPreparationEnabled','simulationCustomerEnabled','phase4DemoEnabled','bookingEventFeedEnabled'])assert.equal(h[k],false);
 for(const path of ['/api/book','/api/itineraries/PL-TEST/book','/api/packages/jogja-klasik/book'])assert.equal((await send(path,'POST')).status,503);
 for(const path of ['/api/interop/simulation/approval','/api/interop/events/sync','/api/interop/checkouts/JT-TEST/customer-simulation/confirm','/api/phase4/demo-orders'])assert.equal((await send(path,'POST')).status,404);
 assert.equal((await send('/')).status,200);assert.equal((await send('/api/packages')).status,200);
 }finally{globalThis.fetch=original}
});
test('production config pins legacy D1 and distinct preview',()=>{const c=JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));assert.equal(c.main,'src/production-ui.ts');assert.equal(c.d1_databases[0].database_id,'7fa5e947-232d-4cb1-b856-4b194fe16a5b');assert.notEqual(c.previews.d1_databases[0].database_id,c.d1_databases[0].database_id);assert.equal(c.vars.BOOKING_ENABLED,'false');});
