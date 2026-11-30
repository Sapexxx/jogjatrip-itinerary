import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {singleServiceEnabled} from '../src/contract03-checkout.ts';
import {quoteCustomPackage,validateCustomSelection} from '../src/custom-package.ts';
import {validatePackageApproval} from '../src/interop-package-preparation.ts';
const env={INTEROP_CONTRACT03_PRICING_ENABLED:'true',INTEROP_CONTRACT03_CHECKOUT_ENABLED:'true',SINGLE_SERVICE_BUILDER_ENABLED:'true'};
const date='2027-01-12',end='2027-01-14',time={plannedStartTime:'09:00',plannedEndTime:'10:00'};
const hotel={type:'hotel',hotelId:'H1',roomId:'R1',checkIn:date,checkOut:end,guests:2,...time};
const transport={type:'transport',vehicleId:'T1',startDate:date,endDate:end,withDriver:false,...time};
const wisata={type:'wisata',destinationId:1,visitDate:date,quantity:2,tier:'base',...time};
const quote=(items,primaryKind)=>quoteCustomPackage(env,{items,primaryKind},async()=>10000);
function approval(q){return {approvedItems:q.items.map(x=>x.item),approvedPrices:q.items.map(x=>x.amount),approvedTotal:q.pricing.total,approvedDiscount:0}}
test('7.6 flag default off, requires 0.3 checkout and pricing, legacy minimum preserved',async()=>{
 assert.equal(singleServiceEnabled({}),false);
 assert.equal(singleServiceEnabled({...env,INTEROP_CONTRACT03_CHECKOUT_ENABLED:'false'}),false);
 assert.equal(singleServiceEnabled({...env,INTEROP_CONTRACT03_PRICING_ENABLED:'false'}),false);
 assert.equal(singleServiceEnabled(env),true);
 assert.throws(()=>validateCustomSelection({items:[hotel]},true));
 assert.throws(()=>validateCustomSelection({items:[hotel],primaryKind:'hotel'},true,false));
 assert.throws(()=>validateCustomSelection({items:[hotel],primaryKind:'wisata'},true,true));
 assert.throws(()=>validateCustomSelection({items:[hotel,hotel],primaryKind:'hotel'},true,true));
 assert.throws(()=>validateCustomSelection({items:[hotel],primaryKind:'hotel',discount:100},true,true));
});
test('7.6 three single categories use the existing quote and approval, without discounts',async()=>{
 for(const item of [hotel,transport,wisata]){
  const q=await quote([item],item.type);
  assert.equal(q.primaryKind,item.type);assert.equal(q.items[0].required,true);assert.equal(q.items[0].addOnId,undefined);
  assert.equal(q.pricing.total,10000);assert.equal(q.pricing.bundleDiscount,0);
  assert.equal(validatePackageApproval(q,approval(q),true,true,true).payable,10000);
  assert.throws(()=>validatePackageApproval(q,approval(q),true,true,false));
 }
});
test('7.6 main line required, add-ons optional, strict exact prices, limits and availability',async()=>{
 const q=await quote([transport,hotel,wisata],'transport');
 assert.deepEqual(q.items.map(x=>x.required),[true,false,false]);
 assert.deepEqual(q.items.slice(1).map(x=>x.addOnId),['single-addon-1','single-addon-2']);
 assert.equal(q.pricing.componentsSubtotal,10000);assert.equal(q.pricing.addOnsSubtotal,20000);assert.equal(q.pricing.total,30000);
 assert.throws(()=>validatePackageApproval(q,{...approval(q),approvedPrices:[11000,9000,10000]},true,true,true));
 assert.throws(()=>validatePackageApproval({...q,items:[{...q.items[0],required:false},...q.items.slice(1)]},approval(q),true,true,true));
 assert.throws(()=>validateCustomSelection({primaryKind:'hotel',items:[1,2,3,4].map(i=>({...hotel,roomId:'R'+i}))},true,true));
 assert.throws(()=>validateCustomSelection({primaryKind:'wisata',items:Array.from({length:10},(_,i)=>({...wisata,destinationId:i+1}))},true,true));
 const unavailable=await quoteCustomPackage(env,{items:[hotel,wisata],primaryKind:'hotel'},async(_,it)=>{if(it.type==='wisata')throw Error('fixture unavailable');return 10000});
 assert.equal(unavailable.available,false);assert.equal(unavailable.items[1].available,false);assert.throws(()=>validatePackageApproval(unavailable,approval(unavailable),true,true,true));
});
test('7.6 builder actual handlers prefill all three categories, add/remove/quote reuse shared builder',async()=>{
 class Node {
  constructor(value=''){this.value=value;this.children=[];this.options=[];this.disabled=false;this.hidden=false}
  replaceChildren(...v){this.children=v;this.options=v}
  append(...v){this.children.push(...v)}
  add(v){this.options.push(v)}
  addEventListener(){}
 }
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)};
 const window={JTSingleServiceBuilderEnabled:true,JTContract03CheckoutEnabled:true,JTContract03PricingEnabled:true,JTUXDialog:{confirm:async()=>true},setInterval(){},JTPhase3Checkout:{openCustom(q){window.last=q}}};
 const calls=[],state={cart:[],hotels:[{id:'H1',name:'Hotel fixture'}],rooms:[{id:'R1',hotelId:'H1',capacity:2,pricePerNight:10000}],destinations:[{id:1,name:'Wisata fixture',price:10000}]};
 const vehicles=[{id:'T1',name:'Kendaraan fixture',type:'mobil',withDriver:false,available:true,unitsAvailable:2,startDate:date,endDate:end,totalPrice:20000}];
 const context={window,URLSearchParams,document:{getElementById:get,createElement:()=>new Node()},Option:class extends Node{constructor(text,value){super(value);this.text=text}},state,TripState:{legacyPending:false},tripDate:()=>date,guests:()=>2,endDate:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10),jtFormatDate:x=>x,money:x=>String(x),escapeHTML:x=>x,jtDraftLocked:()=>false,toast(){},page:x=>calls.push(x),request:async(path,opts)=>path.startsWith('/api/catalog/vehicles')?{provider:'transport',items:vehicles}:quoteCustomPackage(env,JSON.parse(opts.body),async()=>10000)};
 vm.runInNewContext(readFileSync(new URL('../web/package-builder.js',import.meta.url),'utf8'),context);
 for(const kind of ['hotel','transport','wisata']){
  await window.JTPhase3Package.openSingle(kind,{nights:2,region:''},{vehicle:'mobil'});
  assert.equal(calls.at(-1),'buildPackage');
  assert.equal(get('jtBuildSlots').children.length,1);assert.match(get('jtBuildSlots').children[0].children[0].textContent,/^Utama/);
  assert.equal(get('jtBuildQuote').disabled,false);assert.equal(get('jtBuildSlots').children[0].children.at(-1).hidden,true);
  assert.equal(get('jtBuildAddSlot').options.length,3);
  get('jtBuildAddSlot').value='0';get('jtBuildAdd').onclick();
  assert.equal(get('jtBuildSlots').children.length,2);
  await get('jtBuildQuote').onclick();assert.equal(window.JTPhase3Package.quote().primaryKind,kind);
  get('jtBuildCheckout').onclick();assert.equal(window.last.primaryKind,kind);
  get('jtBuildSlots').children[1].children.at(-1).onclick();
  assert.equal(window.JTPhase3Package.quote(),null);assert.equal(get('jtBuildCheckout').disabled,true);
  await get('jtBuildQuote').onclick();assert.equal(window.JTPhase3Package.quote().items.length,1);
 }
 window.JTSingleServiceBuilderEnabled=false;assert.equal(await window.JTPhase3Package.openSingle('hotel',{nights:2},{vehicle:'mobil'}),false);
 assert.equal(window.JTPhase3Package.quote(),null);
});
