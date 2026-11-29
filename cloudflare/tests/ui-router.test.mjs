import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const js=read('app.js'),html=read('index.html');
const start=js.indexOf('const jtRoutes='),end=js.indexOf('let jtActiveRoute=',start);
const ctx=vm.createContext({});
vm.runInContext(js.slice(start,end),ctx);
const parse=h=>JSON.parse(JSON.stringify(vm.runInContext('jtParseRoute('+JSON.stringify(h)+')',ctx)));
const hash=(name,day)=>vm.runInContext('jtRouteHash('+JSON.stringify(name)+','+JSON.stringify(day)+')',ctx);
test('public route mapping and day bounds are strict',()=>{
 for(const [name,path] of Object.entries({explore:'beranda',packages:'paket',journey:'itinerary',hotel:'hotel',transport:'kendaraan',orders:'pesanan'})){
  assert.equal(hash(name,null),'#/'+path);assert.deepEqual(parse('#/'+path),{name,day:null});
 }
 for(const day of [1,2,16])assert.deepEqual(parse(hash('journey',day)),{name:'journey',day});
 for(const invalid of ['#/itinerary/hari-0','#/itinerary/hari-17','#/itinerary/hari-02','#/pesanan/hari-2','#/itinerary?token=secret','#/unknown',''])assert.deepEqual(parse(invalid),{name:'explore',day:null});
 assert.equal(hash('journey',17),'#/itinerary');assert.equal(hash('orders',2),'#/pesanan');assert.equal(hash('constructor',null),'#/beranda');
});
test('three primary navigation links plus existing recovery and agenda links',()=>{
 for(const [name,path] of Object.entries({explore:'beranda',packages:'paket',orders:'pesanan'}))assert.match(html,new RegExp('<a class="navlink[^"]*" data-page="'+name+'"[^>]*href="#/'+path+'"'));
 assert.equal((html.match(/class="navlink(?: active)?"/g)||[]).length,3);
 assert.match(html,/href="#\/itinerary" data-page="journey"/);
 assert.doesNotMatch(html,/id="planner"|data-page="planner"/);
 assert.match(html,/id="mobileNavToggle"[^>]*aria-controls="mainNav"[^>]*aria-expanded="false"/);
 assert.match(html,/href="#mainContent"/);
 assert.match(read('integrated.js'),/data-ib-day="\$\{i\+1\}"/);
});

test('compatibility, phase 3 checkout guards and first-paint parser agree',()=>{
 assert.deepEqual(parse('#/pilihan'),{name:'journey',day:null});assert.equal(hash('planner',null),'#/itinerary');
 const cases=['#/beranda','#/itinerary/hari-2','#/pilihan','#/hotel','#/kendaraan','#/checkout/itinerary','#/checkout/hotel','#/checkout/kendaraan','#/checkout/paket/jogja-klasik','#/checkout/paket/custom','#/paket/rakit','#/paket/jogja-klasik','#/pesanan','#/unknown','#/itinerary?token=x'];
 for(const h of cases){const document={documentElement:{dataset:{}}};vm.runInNewContext(read('route-bootstrap.js'),{location:{hash:h},document});const r=parse(h),name=r.name==='checkout'?(r.packageId==='custom'?'buildPackage':r.packageId?'packages':r.day==='hotel'?'hotel':r.day==='transport'?'transport':'journey'):r.name;assert.equal(document.documentElement.dataset.initialPage,['hotel','transport'].includes(name)?'services':name,h);}
 assert.equal(parse('#/checkout/itinerary').name,'checkout');assert.equal(parse('#/checkout/paket/jogja-klasik').packageId,'jogja-klasik');assert.equal(parse('#/paket/rakit').packageId,undefined);
});
