import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const file=n=>readFileSync(new URL('../web/'+n,import.meta.url),'utf8');
test('7.6 option B routes each entry into shared itinerary builder, never separate checkout',()=>{
 const source=file('prefs.js'),start=source.indexOf('  if(single&&window.JTSingleServiceBuilderEnabled===true)'),end=source.indexOf("  if(!single&&jtDraftLocked())",start);
 assert.ok(start>=0&&end>start);const fragment=source.slice(start,end);
 for(const kind of ['hotel','wisata','transport']){
  const calls=[],activities=[{title:'Existing'}],scope=[kind],rental={};
  const ctx={window:{JTSingleServiceBuilderEnabled:true},single:true,scope,v:{date:'2026-12-12',nights:2,vehicle:'motor'},jtDraftLocked:()=>false,TripState:{},toast:()=>{},page:x=>calls.push(x),integratedResetRental:()=>calls.push('rental'),endDate:()=> '2026-12-14',integrated:{rental},jtInvalidateQuote:()=>calls.push('invalidate'),integratedRender:()=>calls.push('render'),document:{querySelector:x=>({click:()=>calls.push(x)})},input:()=>({scrollIntoView(){}}),planState:{activities}};
  vm.runInNewContext('(function(){'+fragment+'})()',ctx);
  assert.ok(calls.includes('journey'));assert.ok(calls.includes('[data-ib-tab="'+kind+'"]'));assert.deepEqual(activities,[{title:'Existing'}]);assert.ok(!calls.includes('checkout'));
 }
 assert.match(file('checkout.js'),/JTSingleServiceBuilderEnabled===true&&mode!=='itinerary'/);
 assert.match(file('index.html'),/data-jt-single="wisata" hidden/);
});
