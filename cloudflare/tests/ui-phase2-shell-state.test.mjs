import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const read=p=>readFileSync(new URL('../web/'+p,import.meta.url),'utf8');
test('one canonical A1 preference form, one scope, header and A2 read-only summary',()=>{
 const h=read('index.html');assert.ok(h.indexOf('<h1 tabindex="-1">Dari rencana')<h.indexOf('id="jtLivePrefForm"'));assert.equal((h.match(/id="jtLivePrefForm"/g)||[]).length,1);
 for(const id of ['jtPrefStart','jtPrefNights','jtPrefPeople','jtPrefBudget','region','scopeHotel','scopeWisata','scopeTransport'])assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.doesNotMatch(h,/class="filter v4-search"|class="ib-toolbar"|class="ux-journey"|id="(?:tripDate|guests|nights|ibDate|ibNights|ibPeople|ibBudget|v4UseHotel|v4UseWisata|v4UseTransport)"/);
 assert.equal((h.match(/name="scope"/g)||[]).length,3);assert.match(h,/id="jtTripPrefSummary"/);assert.match(h,/id="jtChangePreferences"/);
});
test('TripState owns preference access, itinerary draft and legacy cart without copying PII',()=>{
 const a=read('app.js'),start=a.indexOf('const TripState='),end=a.indexOf('const state=',start);assert.ok(start>=0&&end>start);
 const values={jtPrefStart:'2026-12-12',jtPrefNights:'2',jtPrefPeople:'3',jtPrefBudget:'1500000',region:'Sleman',jtPrefVehicle:'motor',jtPrefArrival:'Tugu',jtPrefOwnHotel:''};
 const ctx=vm.createContext({$:x=>({value:values[x.slice(1)]}),$$:x=>[{value:x.includes('scope')?'hotel':'alam'}]});
 vm.runInContext(a.slice(start,end),ctx);const get=()=>JSON.parse(vm.runInContext('JSON.stringify(TripState.preferences())',ctx));assert.equal(get().people,3);values.jtPrefPeople='4';assert.equal(get().people,4);assert.deepEqual(get().scope,['hotel']);
 assert.match(read('v2.js'),/const planState=TripState.draft/);assert.match(a,/get cart\(\)\{return TripState.legacySelection\}/);
 assert.doesNotMatch(read('hybrid-prompt2-live.js'),/input\('ibDate'\)|input\('tripDate'\)/);
});

test('phase 2 removal list, one editor, package preference and central summary',()=>{
 const h=read('index.html');for(const id of ['planner','cartItems','quoteBtn','bookBtn','customerName','customerEmail','customerPhone','planTitle','planStart','planEnd','planActivities','planSave','planAnalyze','planNew','planAdd','planImport','ibManual','packageStart','packageGuests'])assert.ok(!h.includes('id="'+id+'"'),id);
 assert.doesNotMatch(h,/class="integrated-advanced"|class="v4-services"|class="hero-facts"|class="jt-pref-steps"|class="ib-step-tag"/);
 assert.match(read('integrated.js'),/function jtAgendaDialog/);assert.match(read('packages.js'),/startDate:tripDate\(\),guests:guests\(\)/);assert.match(read('integrated.js'),/Ringkasan harga/);
});
test('legacy selection migration preserves source fields, protects locks and clears only after successful persisted matching rows',async()=>{
 const source=read('app.js'),start=source.indexOf('const jtLockedStates='),end=source.indexOf('function renderOrders()',start);const store=new Map(),messages=[],draft={id:null,activities:[]},item={type:'transport',vehicleId:'V1',startDate:'2026-12-12',endDate:'2026-12-14',withDriver:false,plannedStartTime:'10:00',plannedEndTime:'11:00'};
 const ctx=vm.createContext({TripState:{draft},state:{cart:[{item,name:'Rental'}]},localStorage:{getItem:k=>store.get(k)||null},jtItemDate:x=>x.startDate,jtValidTimes:(a,b)=>a<b,region:()=>'Sleman',toast:x=>messages.push(x),$:()=>null,jtTimelineRefresh(){},saveCart(){},window:{JTUXDialog:{confirm:async()=>true}}});vm.runInContext(source.slice(start,end),ctx);
 store.set('jt_i5_draft_cart',JSON.stringify({state:'UNKNOWN'}));await vm.runInContext('jtMigrateLegacy()',ctx);assert.equal(draft.activities.length,0);assert.equal(vm.runInContext('jtDraftLocked()',ctx),true);store.delete('jt_i5_draft_cart');
 await vm.runInContext('jtMigrateLegacy()',ctx);assert.equal(draft.activities.length,1);assert.equal(draft.activities[0].sourceItem.endDate,item.endDate);assert.equal(vm.runInContext('state.cart.length',ctx),1);await vm.runInContext('jtMigrateLegacy()',ctx);assert.equal(draft.activities.length,1);
 vm.runInContext('jtCompleteLegacyMigration({activities:[]})',ctx);assert.equal(vm.runInContext('state.cart.length',ctx),1);
 vm.runInContext('jtCompleteLegacyMigration({activities:TripState.draft.activities})',ctx);assert.equal(vm.runInContext('state.cart.length',ctx),0);
});
test('rupiah, time and date range use Indonesian display helpers',()=>{
 const a=read('app.js');const ctx=vm.createContext({});vm.runInContext(a.slice(a.indexOf('const money='),a.indexOf('const escapeHTML=')),ctx);
 assert.equal(vm.runInContext('money(1340000)',ctx),'Rp1.340.000');assert.equal(vm.runInContext('jtFormatTime("08:00")',ctx),'08.00');assert.match(vm.runInContext('jtFormatRange("2026-12-12","2026-12-14")',ctx),/12–14 Des 2026/);
});
