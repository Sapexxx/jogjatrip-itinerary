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
