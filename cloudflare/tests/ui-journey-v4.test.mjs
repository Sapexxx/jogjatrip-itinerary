import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const r=new URL('../web/',import.meta.url),get=path=>readFileSync(new URL(path,r),'utf8');
test('phase 0: journey overview links only to existing routes; no checkout stepper before checkout exists',()=>{
 const h=get('index.html'),js=get('journey-ux.js');
 for(const route of ['#/beranda','#/paket','#/itinerary','#/pesanan'])assert.ok(h.includes('href="'+route+'"'));
 assert.doesNotMatch(h,/class="ux-steps"|data-ux-step=|src="\/journey-ux\.js"/);
 assert.match(h,/id="uxLiveSummary"/);assert.doesNotMatch(h,/id="planner"/);assert.match(get('app.js'),/raw==='#\/pilihan'/);
 assert.doesNotMatch(js,/fetch\(|POST|bookingEnabled\s*=|location\.search/);
});
