import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
test('single-service routes share live catalog navigation',()=>{
 const html=read('index.html'), js=read('catalog-discovery.js');
 assert.doesNotMatch(html,/03 \/ MOBILITAS/);
 assert.match(html,/data-jt-single="transport"/);assert.match(html,/id="services" class="page"/);
 assert.match(html,/data-tab="transport"/);
 assert.match(read('prefs.js'),/page\(scope\[0\]\)/);
 assert.match(read('app.js'),/selectCatalogTab\(route.name\)/);
 assert.doesNotMatch(js,/transportLink\.onclick=.*page\('journey'\)/);
});
test('Explore rental uses actual provider items, dates and filters',()=>{
 const js=read('catalog.js')+'\n'+read('app.js');
 assert.match(js,/request\('\/api\/catalog\/vehicles\?'\+query\)/);
 assert.match(js,/state\.vehicles=result\.items/);
 assert.match(js,/seq!==state\.rentalSeq/);
 assert.match(js,/vehicleId:String\(v.id\),startDate:p.startDate,endDate:p.endDate,withDriver:p.withDriver/);
 assert.match(js,/jtAppendService\(item,v.name\)/);
});
test('transport selection is carried into the itinerary with rental dates',()=>{
 const js=read('app.js');
 assert.match(js,/item.type==='transport'\?item.startDate/);
 assert.match(js,/sourceItem:\{\.\.\.item\}/);
 assert.match(read('itinerary.js'),/a.sourceItem\?\.endDate/);
});
