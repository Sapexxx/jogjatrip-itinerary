import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import '../web/hybrid-prompt2-rules.js';
const rules=globalThis.JTHybridPrompt2;

test('custom example matches PDF and Prompt 2 with one service fee',()=>{
 const total=rules.priceSummary({selected:{hotel:true,transport:true,wisata:true},prices:{hotel:850000,transport:270000,wisata:180000}});
 assert.equal(total.total,1340000);assert.equal(total.feeAdded,40000);
});
test('partial scope removes price and keeps one fee; empty scope has no fee',()=>{
 const only=rules.priceSummary({selected:{hotel:false,transport:true,wisata:false},prices:{hotel:850000,transport:270000,wisata:180000}});
 assert.equal(only.total,310000);assert.equal(only.lines.hotel,null);assert.equal(only.lines.wisata,null);
 const empty=rules.priceSummary({selected:{hotel:false,transport:false,wisata:false}});
 assert.equal(empty.total,0);assert.equal(empty.feeAdded,0);
});
test('package displayed price already includes service fee',()=>{
 const pack=rules.priceSummary({mode:'package',packagePrice:2890000});
 assert.equal(pack.total,2890000);assert.equal(pack.feeAdded,0);
});
test('countdown never starts from the checkout page alone',()=>{
 assert.equal(rules.holdDisplay(null).state,'NOT_HELD');
 assert.equal(rules.holdDisplay({state:'HELD',expiresAt:200000},100000).state,'NOT_HELD');
 assert.equal(rules.holdDisplay({state:'HELD',confirmedByServer:true,expiresAt:160000},100000).label,'Stok ditahan oleh penyedia: 01:00');
 assert.equal(rules.holdDisplay({state:'HELD',confirmedByServer:true,expiresAt:100000},100000).state,'EXPIRED');
});
test('significant changes require consent; small time change requires undo',()=>{
 const a={provider:'wisata',id:'breksi',price:20000,date:'2026-12-13',time:'11:00'};
 assert.equal(rules.changeRequest({before:a,after:{...a,id:'ratu-boko',price:150000}}).allowed,false);
 assert.equal(rules.changeRequest({before:a,after:{...a,time:'11:15'}}).undoRequired,true);
 assert.equal(rules.changeRequest({before:a,after:{...a,time:'12:15'}}).allowed,false);
});
test('partial failure does not cancel siblings or claim refund completed',()=>{
 const result=rules.resolution({failedComponent:'hotel',choice:'REFUND',confirmedOthers:['wisata','transport']});
 assert.deepEqual(result.preserved,['wisata','transport']);assert.equal(result.settled,false);
 assert.match(rules.componentState({state:'UNKNOWN'}).action,/jangan ulangi checkout/);
});
test('each package uses its own route, not fixed Heritage detail',()=>{
 assert.equal(rules.routeForPackage('heritage-merapi'),'#/paket/heritage-merapi');
 assert.equal(rules.routeForPackage('keluarga-santai'),'#/paket/keluarga-santai');
 assert.throws(()=>rules.routeForPackage('../admin'),/INVALID_PACKAGE_ID/);
});

test('package route helper rejects non-package routes and unsafe ids',()=>{
 assert.equal(rules.parsePackageRoute('#/paket/jogja-klasik'),'jogja-klasik');
 assert.equal(rules.parsePackageRoute('#/paket/jogja-premium'),'jogja-premium');
 for(const hash of ['#/paket','#/paket/../admin','#/paket/a%2Fb','#/paket/a?token=secret','#/itinerary/hari-1'])assert.equal(rules.parsePackageRoute(hash),null);
});
test('late quotes cannot replace a newer package selection or a changed schedule',()=>{
 const guard=rules.createQuoteGuard(),first=guard.begin();
 assert.equal(guard.current(first),true);
 guard.invalidate();assert.equal(guard.current(first),false);
 const second=guard.begin(),third=guard.begin();
 assert.equal(guard.current(second),false);assert.equal(guard.current(third),true);
});
test('actual SPA router preserves package id, legacy hashes and day routes',()=>{
 const app=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
 const begin=app.indexOf('const jtRoutes='),end=app.indexOf('let jtActiveRoute=',begin);
 assert.ok(begin>=0&&end>begin,'route definitions must exist');
 const router=runInNewContext(app.slice(begin,end)+';({jtParseRoute,jtRouteHash})');
 for(const id of ['jogja-klasik','jogja-premium']){
  const route=router.jtParseRoute('#/paket/'+id);
  assert.equal(route.name,'packages');assert.equal(route.packageId,id);
  assert.equal(router.jtRouteHash(route.name,route.day,route.packageId),'#/paket/'+id);
 }
 assert.equal(router.jtParseRoute('#/paket').name,'packages');
 assert.equal(router.jtParseRoute('#/itinerary/hari-3').day,3);
 assert.equal(router.jtParseRoute('#/paket/a%2Fb').name,'explore');
 assert.equal(router.jtRouteHash('packages',null,'../admin'),'#/paket');
});
test('initial page bootstrap renders correct package screen before deferred app',()=>{
 const source=readFileSync(new URL('../web/route-bootstrap.js',import.meta.url),'utf8');
 for(const [hash,expected] of [['#/paket/jogja-klasik','packages'],['#/paket/jogja-premium','packages'],['#/itinerary/hari-3','journey'],['#/paket/../admin','explore']]){
  const context={location:{hash},document:{documentElement:{dataset:{}}}};
  runInNewContext(source,context);
  assert.equal(context.document.documentElement.dataset.initialPage,expected);
 }
});
