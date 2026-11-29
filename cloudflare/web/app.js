'use strict';
const $=x=>document.querySelector(x), $$=x=>[...document.querySelectorAll(x)];
const TripState={draft:{id:null,accessToken:null,title:'Perjalanan Jogja',startDate:null,endDate:null,activities:[]},legacySelection:[],preferences(){return {date:$('#jtPrefStart').value,nights:Number($('#jtPrefNights').value),people:Number($('#jtPrefPeople').value),budget:Number($('#jtPrefBudget').value),region:$('#region').value,scope:$$('#jtLivePrefForm input[name=scope]:checked').map(x=>x.value),interests:$$('#jtLivePrefForm input[name=interest]:checked').map(x=>x.value),vehicle:$('#jtPrefVehicle').value,arrival:$('#jtPrefArrival').value,ownHotel:$('#jtPrefOwnHotel').value}}};
const state={hotels:[],rooms:[],destinations:[],vehicles:[],rentalLoading:false,rentalError:'',rentalKey:'',rentalSeq:0,rentalLimit:24,catalogSeq:0,catalogLoading:true,catalogResults:{},get cart(){return TripState.legacySelection},set cart(value){TripState.legacySelection=value},tab:'all',quote:null,orders:JSON.parse(localStorage.getItem('jt_orders')||'[]')};
const money=n=>'Rp'+Number(n||0).toLocaleString('id-ID');
const jtFormatTime=value=>typeof value==='string'&&/^\d{2}:\d{2}$/.test(value)?value.replace(':','.'):'Jam belum dipilih';
const jtFormatDate=value=>{const date=new Date(String(value)+'T12:00:00Z');return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'}).format(date):'Tanggal belum dipilih'};
function jtFormatRange(start,end){if(start===end)return jtFormatDate(start);if(typeof start==='string'&&typeof end==='string'&&start.slice(0,7)===end.slice(0,7))return Number(start.slice(8))+'–'+jtFormatDate(end);return jtFormatDate(start)+' – '+jtFormatDate(end)}
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const photoURL=x=>{try{const u=new URL(String(x||''));return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
const uiIcon=name=>'<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#'+(['home','pin','car','bike','arrow','info','close','refresh','download','check','next','spark'].includes(name)?name:'info')+'"></use></svg>';
const jtSkeleton=(label,count=3)=>'<div class="jt-skeleton-status" role="status">'+escapeHTML(label)+'</div>'+Array.from({length:count},()=>'<div class="jt-skeleton" aria-hidden="true"><div></div><span></span><span></span></div>').join('');
const cardMedia=x=>{const src=photoURL(x.image);return `<div class="tile-visual ${x.kind}"><small>${x.kind.toUpperCase()}</small>${src?`<img src="${escapeHTML(src)}" alt="Foto ${escapeHTML(x.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false" width="480" height="320" decoding="async"><span class="media-fallback" hidden>${uiIcon(x.icon)}</span>`:`<span class="media-fallback">${uiIcon(x.icon)}</span>`}</div>`};
const dateStr=d=>new Date(d.getTime()+7*3600000).toISOString().slice(0,10);
const today=new Date();$('#jtPrefStart').min=dateStr(today);$('#jtPrefStart').value=dateStr(new Date(today.getTime()+86400000*7));
function toast(t){const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>el.style.display='none',5500)}
async function request(path,opts={}){let res;try{res=await fetch(path,{headers:{'Content-Type':'application/json',...(opts.headers||{})},...opts})}catch(e){throw Error('Tidak dapat terhubung ke server Itinerary Jogja')};let data;try{data=await res.json()}catch{throw Error('Respons server bukan JSON')};if(!res.ok)throw Error(data.error||`HTTP ${res.status}`);return data}
// Public navigation only: never serialize plan IDs, credentials or customer data.
const jtRoutes=Object.freeze({explore:'beranda',packages:'paket',journey:'itinerary',hotel:'hotel',transport:'kendaraan',orders:'pesanan'});
function jtRouteHash(name,day=null,packageId=null){
 if(name==='orders'&&typeof packageId==='string'&&/^JT-[a-f0-9]{32}$/.test(packageId))return '#/pesanan/'+packageId+(['bukti','perubahan'].includes(day)?'/'+day:'');
 if(name==='buildPackage')return '#/paket/rakit';
 if(name==='checkout')return '#/checkout/'+(packageId?'paket/'+packageId:day==='hotel'?'hotel':day==='transport'?'kendaraan':'itinerary');
 if(name==='packages'&&typeof packageId==='string'&&packageId!=='rakit'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(packageId))return '#/paket/'+packageId;
 if(name==='planner')name='journey';
 const route=Object.prototype.hasOwnProperty.call(jtRoutes,name)?name:'explore';
 return '#/'+jtRoutes[route]+(route==='journey'&&Number.isInteger(day)&&day>=1&&day<=16?'/hari-'+day:'');
}
function jtParseRoute(hash){
 const raw=String(hash||'');
 const order=/^#\/pesanan\/(JT-[a-f0-9]{32})(?:\/(bukti|perubahan))?$/.exec(raw);
 if(order)return {name:'orders',day:order[2]||'detail',packageId:order[1]};
 if(raw==='#/pilihan')return {name:'journey',day:null};
 if(raw==='#/checkout/itinerary')return {name:'checkout',day:'itinerary'};
 if(raw==='#/checkout/hotel')return {name:'checkout',day:'hotel'};
 if(raw==='#/checkout/kendaraan')return {name:'checkout',day:'transport'};
 const pkgCheckout=/^#\/checkout\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(pkgCheckout&&pkgCheckout[1]!=='rakit')return {name:'checkout',day:'package',packageId:pkgCheckout[1]};
 if(raw==='#/paket/rakit')return {name:'buildPackage',day:null};
 const packageMatch=/^#\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(packageMatch)return {name:'packages',day:null,packageId:packageMatch[1]};
 const match=/^#\/(beranda|paket|itinerary|hotel|kendaraan|pesanan)(?:\/hari-([1-9]|1[0-6]))?$/.exec(String(hash||''));
 if(!match||(match[2]&&match[1]!=='itinerary'))return {name:'explore',day:null};
 return {name:Object.keys(jtRoutes).find(key=>jtRoutes[key]===match[1]),day:match[2]?Number(match[2]):null};
}
let jtActiveRoute={name:'explore',day:null},jtAppliedHash='';
function jtSetMenu(open){
 const nav=$('#mainNav'),btn=$('#mobileNavToggle');
 if(!nav||!btn)return;
 nav.dataset.open=String(open);btn.setAttribute('aria-expanded',String(open));
}
function jtGuardRoute(route){
 if(route.name!=='checkout'||window.JTPhase3Checkout?.valid(route))return route;
 toast('Pilih layanan dan periksa harga terlebih dahulu.');
 return route.packageId==='custom'?{name:'buildPackage',day:null}:route.packageId?{name:'packages',day:null,packageId:route.packageId}:{name:route.day==='hotel'?'hotel':route.day==='transport'?'transport':'journey',day:null};
}
function jtApplyRoute(route,{focus=true,scroll=true}={}){
 const previous=jtActiveRoute;
 jtActiveRoute=route;jtAppliedHash=jtRouteHash(route.name,route.day,route.packageId);
 if(previous.name==='packages'&&route.name!=='packages'&&route.name!=='checkout'&&typeof pkgApplyRoute==='function')pkgApplyRoute(null);
 const activePage=['hotel','transport'].includes(route.name)?'services':route.name;
 $$('.page').forEach(x=>x.classList.toggle('active',x.id===activePage));
 if(activePage==='services'){ $('#jtServiceTitle').textContent=route.name==='hotel'?'Pilih hotel':'Pilih kendaraan';selectCatalogTab(route.name); }
 document.documentElement?.removeAttribute?.('data-initial-page');
 $$('.navlink').forEach(x=>{const active=x.dataset.page===route.name||(x.dataset.page==='explore'&&['journey','hotel','transport'].includes(route.name));x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});
 jtSetMenu(false);
 if(route.name==='journey'&&typeof jtRenderLegacyRecovery==='function')jtRenderLegacyRecovery();
 if(route.name==='orders'){renderOrders();window.JTPhase4Orders?.route(route);}else window.JTPhase4Orders?.leave();
 if(route.name==='buildPackage')window.JTPhase3Package?.open();
 if(route.name==='checkout'){window.JTPhase3Checkout?.render(route);window.JTPhase4Orders?.checkout();}
 else if(previous.name==='checkout')window.JTPhase3Checkout?.leave();
 if(route.name==='journey'&&typeof integratedApplyDayRoute==='function')integratedApplyDayRoute();
 const dayHeading=route.name==='journey'&&route.day?$('#ibDayHeading'+route.day):null;
 const target=dayHeading&&!dayHeading.closest('[hidden]')?dayHeading:$('#'+activePage+' h1');
 if(focus)target?.focus({preventScroll:true});
 if(scroll){
  if(dayHeading&&!dayHeading.closest('[hidden]'))dayHeading.scrollIntoView({block:'start'});
  else window.scrollTo({top:0,behavior:'instant'});
 }
 if(route.name==='packages'&&typeof pkgApplyRoute==='function')pkgApplyRoute(route.packageId||null,{scroll});
}
function page(name,day=null,packageId=null){
 const route=jtGuardRoute(jtParseRoute(jtRouteHash(name,day,packageId))),hash=jtRouteHash(route.name,route.day,route.packageId);
 if(window.location.hash!==hash)window.history.pushState(null,'',hash);
 jtApplyRoute(route);
}
// PR-I5 prerequisite: untrusted inbound context, never an order or an automatic cart addition.
function jtParseWisataHandoff(search,nowDate){
 const params=new URLSearchParams(search);
 if(!params.getAll('from').includes('wisata'))return null;
 const ids=params.getAll('destinationId'),dates=params.getAll('visitDate');
 const id=params.getAll('from').length===1&&ids.length===1&&/^[1-9]\d{0,14}$/.test(ids[0])?ids[0]:null;
 const day=dates.length===1?dates[0]:'';
 const epoch=Date.parse(day+'T00:00:00Z'),start=Date.parse(nowDate+'T00:00:00Z');
 const date=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(epoch)&&new Date(epoch).toISOString().slice(0,10)===day&&epoch>=start&&epoch<=start+365*86400000?day:null;
 return {id,date};
}
let jtInboundWisata=null,jtInboundReady=false;
function jtInitWisataHandoff(){
 const url=new URL(window.location.href),parsed=jtParseWisataHandoff(url.search,dateStr(new Date()));
 if(!parsed)return;
 jtInboundWisata=parsed;
 for(const key of ['from','destinationId','visitDate'])url.searchParams.delete(key);
 window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
 jtInboundReady=true;
 jtApplyWisataHandoff();
}
function jtApplyWisataHandoff(){
 if(!jtInboundReady||!jtInboundWisata||state.catalogLoading)return;
 const pending=jtInboundWisata;jtInboundWisata=null;
 if(!pending.id){toast('Tautan Wisata tidak valid. Pilih destinasi dari katalog.');return}
 if(state.catalogResults.destinations!=='ok'){toast('Katalog Wisata belum dapat dimuat. Pilih destinasi setelah memuat ulang katalog.');return}
 const d=state.destinations.find(x=>String(x.id)===pending.id);
 if(!d){toast('Destinasi dari tautan tidak ditemukan dalam katalog Wisata.');return}
 if($('#detailDialog').open){toast('Tautan Wisata tidak dibuka karena dialog lain sedang aktif. Pilih destinasi dari katalog.');return}
 if(pending.date)$('#jtPrefStart').value=pending.date;
 page('explore');selectCatalogTab('wisata');
 openDetail({kind:'wisata',id:String(d.id),name:d.name,desc:d.region||'Yogyakarta',price:Number(d.price||0),data:d});
}
// Final PR: untrusted partner handoffs only prefill catalog context. Never
// create a hold, cart item, provider booking, consent or customer record.
function jtParsePartnerHandoff(search,nowDate){
 const q=new URLSearchParams(search),from=q.getAll('from');
 if(from.length!==1||!['jogjastay','jogjatrans'].includes(from[0]))return null;
 const kind=from[0]==='jogjastay'?'hotel':'transport';
 const ids=kind==='hotel'?q.getAll('hotelId'):q.getAll('vehicleId');
 const altIds=kind==='transport'?q.getAll('vehicle'):[];
 if(kind==='transport'&&ids.length+altIds.length!==1)return {kind,id:null,date:null,endDate:null,roomId:null};
 const rawId=ids.length===1?ids[0]:altIds[0];
 const id=ids.length<=1&&/^[A-Za-z0-9_-]{1,60}$/.test(rawId||'')?rawId:null;
 const room=q.getAll('roomId'),roomId=kind==='hotel'&&room.length===1&&/^[A-Za-z0-9_-]{1,60}$/.test(room[0])?room[0]:null;
 const dateField=kind==='hotel'?'checkIn':'startDate';
 const endField=kind==='hotel'?'checkOut':'endDate';
 const dates=q.getAll(dateField),ends=q.getAll(endField);
 const valid=raw=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw||''))return null;
  const date=Date.parse(raw+'T00:00:00Z'),start=Date.parse(nowDate+'T00:00:00Z');
  return Number.isFinite(date)&&new Date(date).toISOString().slice(0,10)===raw&&date>=start&&date<=start+365*86400000?raw:null;
 };
 const date=dates.length===1?valid(dates[0]):null;
 const end=ends.length===1?valid(ends[0]):null;
 const days=date&&end?Math.round((Date.parse(end)-Date.parse(date))/86400000):null;
 const endDate=days!==null&&days>=(kind==='hotel'?1:0)&&days<=(kind==='hotel'?30:29)?end:null;
 const driver=q.getAll('withDriver');
 const withDriver=kind==='transport'&&driver.length===1&&['true','false'].includes(driver[0])?driver[0]==='true':undefined;
 return {kind,id,date,endDate,roomId,...(withDriver===undefined?{}:{withDriver})};
}
let jtInboundPartner=null;
function jtInitPartnerHandoff(){
 const url=new URL(window.location.href),parsed=jtParsePartnerHandoff(url.search,dateStr(new Date()));
 if(!parsed)return;
 jtInboundPartner=parsed;
 for(const key of ['from','hotelId','roomId','checkIn','checkOut','vehicleId','vehicle','startDate','endDate','withDriver'])url.searchParams.delete(key);
 window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
 jtApplyPartnerHandoff();
}
function jtApplyPartnerHandoff(){
 const p=jtInboundPartner;
 if(!p)return;
 if(!p.id){jtInboundPartner=null;toast('Tautan provider tidak valid. Pilih layanan dari katalog.');return}
 if(p.kind==='hotel'){
  if(state.catalogLoading)return;
  jtInboundPartner=null;
  if(state.catalogResults.hotels!=='ok'||state.catalogResults.rooms!=='ok'){toast('Katalog hotel tidak tersedia. Silakan cari kembali.');return}
  const hotel=state.hotels.find(h=>String(h.hotelId||h.id)===p.id);
  if(!hotel){toast('Hotel dari tautan tidak ditemukan.');return}
  const rooms=state.rooms.filter(r=>String(r.hotelId||r.hotel_id)===p.id);
  if(p.roomId&&!rooms.some(r=>String(r.roomId||r.id)===p.roomId)){toast('Kamar dari tautan tidak tersedia.');return}
  if($('#detailDialog').open){toast('Tutup dialog yang sedang terbuka, lalu pilih hotel dari katalog.');return}
  if(p.date)$('#jtPrefStart').value=p.date;
  page('hotel');
  openDetail({kind:'hotel',id:p.id,name:hotel.name||hotel.hotelName||'Hotel',desc:hotel.city||'Yogyakarta',price:0,data:hotel});
  if(p.roomId&&$('#mRoom'))$('#mRoom').value=p.roomId;
  if(p.date&&$('#mIn'))$('#mIn').value=p.date;
  if(p.endDate&&$('#mOut'))$('#mOut').value=p.endDate;
  return;
 }
 // Transport identity must be reselected from server-fetched catalog. URL data
 // is never authoritative evidence of inventory or a selected rental option.
 jtInboundPartner=null;
 page('transport');
 if(p.withDriver!==undefined){
  $('#exploreRentDriver').value=String(p.withDriver);
   window.JTUXControls?.sync('exploreRentDriver');
  if(p.withDriver&&$('#exploreRentType').value==='motor'){$('#exploreRentType').value='mobil';$('#exploreRentCategory').value='all'}
   window.JTUXControls?.sync('exploreRentDriver');window.JTUXControls?.sync('exploreRentType');
 }
 if(p.date&&p.endDate){$('#exploreRentStart').value=p.date;$('#exploreRentEnd').value=p.endDate;}
 if(p.withDriver!==undefined||(p.date&&p.endDate)){invalidateExploreRental();loadExploreVehicles();}
 toast('Tautan JogjaTrans diterima. Periksa model '+p.id+' dan stok di katalog terbaru sebelum memilih.');
}
function jtReadLocation({initial=false}={}){
 const raw=window.location.hash,route=jtGuardRoute(jtParseRoute(raw));
 // The skip link is an in-page accessibility anchor, not a route.
 if(raw==='#mainContent'&&!initial)return;
 const hash=jtRouteHash(route.name,route.day,route.packageId);
 if(raw!==hash)window.history.replaceState(null,'',hash);
 if(initial||hash!==jtAppliedHash)jtApplyRoute(route,{focus:!initial||route.name!=='explore',scroll:!initial||route.name!=='explore'});
}
function jtHandleNav(e,link){
 if(e&&(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey))return;
 e?.preventDefault();if(link.hasAttribute('data-jt-pref-focus')){jtFocusPreferences();return;}page(link.dataset.page);
}
$$('[data-page]').forEach(x=>x.onclick=e=>jtHandleNav(e,x));
// Both planning CTAs lead to the existing A1 preference form; no draft mutation.
function jtFocusPreferences(){
 page('explore');
 const form=$('#jtLivePrefForm'),target=$('#jtPrefStart');
 form?.scrollIntoView({block:'start',behavior:'instant'});
 target?.focus({preventScroll:true});
}
$('#heroPlan').onclick=jtFocusPreferences;
if($('#heroExplore'))$('#heroExplore').onclick=e=>{e.preventDefault();page('packages')};
// Defer initial routing until all classic deferred scripts have initialized.
document.addEventListener?.('DOMContentLoaded',()=>{
 const menu=$('#mobileNavToggle'),nav=$('#mainNav');
 menu?.addEventListener('click',()=>jtSetMenu(menu.getAttribute('aria-expanded')!=='true'));
 nav?.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.dataset.open==='true'){e.preventDefault();jtSetMenu(false);menu?.focus()}});
 menu?.addEventListener('keydown',e=>{if(e.key==='Escape'){jtSetMenu(false);menu.focus()}});
 $('.skip-link')?.addEventListener('click',e=>{e.preventDefault();$('#mainContent')?.focus({preventScroll:true});$('#mainContent')?.scrollIntoView({block:'start'})});
 window.addEventListener('popstate',()=>jtReadLocation());
 window.addEventListener('hashchange',()=>jtReadLocation());
 jtReadLocation({initial:true});
 jtInitWisataHandoff();
 jtInitPartnerHandoff();
});
$$('[data-tab]').forEach(x=>x.onclick=()=>{if(['hotel','transport'].includes(x.dataset.tab))page(x.dataset.tab);else selectCatalogTab(x.dataset.tab)});
const region=()=>TripState.preferences().region, tripDate=()=>TripState.preferences().date, guests=()=>TripState.preferences().people, nights=()=>TripState.preferences().nights;
function endDate(start,n){const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return Number.isFinite(d.getTime())?d.toISOString().slice(0,10):''}
// Keep the rental selection in the Explore catalog, just like Hotel and Wisata.
function exploreRentalParams(){
 return {startDate:$('#exploreRentStart').value,endDate:$('#exploreRentEnd').value,type:$('#exploreRentType').value,category:$('#exploreRentCategory').value,withDriver:$('#exploreRentDriver').value};
}
function exploreRentalDefaults(){
 $('#exploreRentStart').min=dateStr(new Date());$('#exploreRentStart').value=tripDate();
 $('#exploreRentEnd').value=endDate(tripDate(),nights());$('#exploreRentEnd').min=tripDate();
}
function exploreRentalDays(p){return Math.round((Date.parse(p.endDate+'T00:00:00Z')-Date.parse(p.startDate+'T00:00:00Z'))/86400000)+1}
function selectCatalogTab(tab){
 state.tab=tab;$$('[data-tab]').forEach(x=>{const active=x.dataset.tab===tab;x.classList.toggle('active',active);x.setAttribute?.('aria-pressed',String(active))});
 renderCatalog();
 if(tab==='transport'||tab==='all'){
  if(!$('#exploreRentStart').value)exploreRentalDefaults();
  if(!state.rentalLoading&&state.rentalKey!==new URLSearchParams(exploreRentalParams()).toString())loadExploreVehicles();
 }
}
async function loadExploreVehicles(){
 const p=exploreRentalParams(),seq=++state.rentalSeq,days=exploreRentalDays(p);
 state.vehicles=[];state.rentalError='';state.rentalLimit=24;state.rentalKey='';
 if(!p.startDate||!p.endDate||p.startDate<dateStr(new Date())||p.startDate>endDate(dateStr(new Date()),180)||p.endDate>endDate(dateStr(new Date()),180)||!Number.isInteger(days)||days<1||days>30){state.rentalLoading=false;state.rentalError='Pilih rentang sewa 1–30 hari dalam 180 hari ke depan.';renderCatalog();return}
 if(p.type==='motor'&&p.withDriver==='true'){state.rentalLoading=false;state.rentalError='Motor tidak tersedia dengan sopir. Pilih lepas kunci atau mobil.';renderCatalog();return}
 state.rentalLoading=true;renderCatalog();
 try{
  const query=new URLSearchParams(p).toString();const result=await request('/api/catalog/vehicles?'+query);
  if(seq!==state.rentalSeq)return;
  if(result.provider!=='transport'||!Array.isArray(result.items))throw Error('Format respons JogjaTrans tidak sesuai');
  state.vehicles=result.items;state.rentalKey=query;
 }catch(e){if(seq!==state.rentalSeq)return;state.rentalError=e.message}
 finally{if(seq===state.rentalSeq){state.rentalLoading=false;renderCatalog()}}
}
function invalidateExploreRental(){
 state.rentalSeq++;state.rentalLoading=false;state.rentalKey='';state.vehicles=[];state.rentalError='';state.rentalLimit=24;renderCatalog();
}
for(const id of ['exploreRentStart','exploreRentEnd','exploreRentType','exploreRentDriver','exploreRentCategory']){
 $('#'+id).onchange=()=>{
  if(id==='exploreRentStart')$('#exploreRentEnd').min=$('#exploreRentStart').value;
  if(id==='exploreRentType')$('#exploreRentCategory').value='all';
  window.JTUXControls?.sync('exploreRentDriver');window.JTUXControls?.sync('exploreRentType');
  invalidateExploreRental();loadExploreVehicles();
 };
}
$('#exploreRentSearch').onclick=loadExploreVehicles;
$('#exploreRentMoreButton').onclick=()=>{state.rentalLimit+=24;renderCatalog()};
for(const id of ['jtPrefStart','jtPrefNights'])$('#'+id).addEventListener('change',()=>{exploreRentalDefaults();invalidateExploreRental();if(['all','transport'].includes(state.tab))loadExploreVehicles()});
function updateCatalogNotice(){
 const target=$('#catalogNotice'),results=state.catalogResults;
 const checks=[['Hotel',results.hotels],['Kamar',results.rooms],['Wisata',results.destinations],['Transportasi',state.rentalLoading?'loading':state.rentalError?state.rentalError:state.rentalKey?'ok':undefined]];
 const errors=checks.filter(([,v])=>v&&v!=='ok'&&v!=='loading');
 const pending=checks.some(([,v])=>!v||v==='loading');
 const good=checks.filter(([,v])=>v==='ok').length;
 target.className='notice '+(errors.length?'error':!pending?'ok':'');
 target.textContent=pending?'Mengambil katalog penyedia… '+good+'/4 katalog dimuat.':good===4?'Hotel, Wisata, dan Transportasi terhubung. Katalog berhasil dimuat.':good+'/4 katalog berhasil dimuat.';
 if(errors.length)target.textContent+=' '+errors.map(([name,error])=>name+': '+error).join(' | ');
}
let jtCatalogLastAttempt=0;
async function loadCatalog(){
 jtCatalogLastAttempt=Date.now();const freshness=$('#jtCatalogFreshness');if(freshness)freshness.textContent='Memeriksa katalog penyedia…';
 const seq=++state.catalogSeq;state.catalogLoading=true;
 state.catalogResults={hotels:'loading',rooms:'loading',destinations:'loading'};
 const query=region()?'?region='+encodeURIComponent(region()):'';
 const jobs=['hotels','rooms','destinations'].map(async key=>{
  try{
   const result=await request('/api/catalog/'+key+query);
   if(seq!==state.catalogSeq)return;
   if(!Array.isArray(result.items))throw Error('Format katalog tidak valid');
   state[key]=result.items;state.catalogResults[key]='ok';
  }catch(e){if(seq!==state.catalogSeq)return;state[key]=[];state.catalogResults[key]=e.message}
  renderCatalog();
 });
 if(!$('#exploreRentStart').value)exploreRentalDefaults();
 const rental=loadExploreVehicles();
 await Promise.allSettled([...jobs,rental]);
 if(seq!==state.catalogSeq)return;
 state.catalogLoading=false;const fresh=$('#jtCatalogFreshness');if(fresh){const complete=Object.values(state.catalogResults).every(v=>v==='ok')&&!state.rentalError;fresh.textContent=(complete?'Katalog diperiksa ':'Sebagian data belum dapat diverifikasi · diperiksa ')+new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})+' WIB (waktu perangkat). Stok dan harga per tanggal tetap perlu dicek.';}renderCatalog();if(typeof renderPackages==='function')renderPackages();jtApplyWisataHandoff();jtApplyPartnerHandoff();
}
function renderCatalog(){
 const rental=state.tab==='transport',showVehicles=rental||state.tab==='all';
 $('#exploreRentalFilters').hidden=!rental;
 $('#catalogNotice').hidden=rental;
 $('#exploreRentalNotice').hidden=!rental;
 $('#exploreRentalMore').hidden=!showVehicles||state.vehicles.length<=state.rentalLimit;
 $('#exploreRentSearch').disabled=state.rentalLoading;
 if(rental){
  const n=$('#exploreRentalNotice');n.className='notice '+(state.rentalError?'error':state.rentalKey?'ok':'');
  n.textContent=state.rentalLoading?'Mengambil katalog kendaraan langsung dari JogjaTrans…':state.rentalError?'JogjaTrans: '+state.rentalError:state.rentalKey?state.vehicles.length+' model kendaraan dari API JogjaTrans · harga simulasi':'Pilih tanggal dan cari kendaraan.';
 }
 updateCatalogNotice();
 const items=[];if(state.tab==='all'||state.tab==='hotel')state.hotels.forEach(h=>{const id=String(h.hotelId||h.id||'');const related=state.rooms.filter(r=>String(r.hotelId||r.hotel_id)===id);const minPrice=Math.min(...related.map(r=>Number(r.pricePerNight||r.price_per_night||Infinity)));items.push({kind:'hotel',id,name:h.name||h.hotelName||'Hotel',desc:[h.city,h.area].filter(Boolean).join(' · '),price:Number.isFinite(minPrice)?minPrice:0,icon:'home',image:h.imageUrl||h.image_url||h.photoUrl||'',data:h})});if(state.tab==='all'||state.tab==='wisata')state.destinations.forEach(d=>items.push({kind:'wisata',id:String(d.id),name:d.name,desc:d.region||'Yogyakarta',price:Number(d.price||0),icon:'pin',image:d.imageUrl||d.image_url||(Array.isArray(d.photos)?d.photos[0]:''),data:d}));if(showVehicles)state.vehicles.slice(0,state.rentalLimit).forEach(v=>items.push({kind:'transport',id:String(v.id),name:v.name,desc:[v.type==='motor'?'Motor':'Mobil',v.category,v.transmission,v.seats?String(v.seats)+' kursi':''].filter(Boolean).join(' · '),price:Number(v.dailyPrice),icon:v.type==='motor'?'bike':'car',image:v.imageUrl||'',data:v}));
 if(window.JTPhase3Catalog){const filtered=window.JTPhase3Catalog.filter(items,state.tab);items.splice(0,items.length,...filtered)}
 $('#catalog').setAttribute?.('aria-busy',String(state.catalogLoading||state.rentalLoading));
 $('#catalog').innerHTML=items.length?items.map((x,i)=>`<article class="tile">${cardMedia(x)}<div class="tile-body"><div class="section-tag">${escapeHTML(x.desc)}</div><h3>${escapeHTML(x.name)}</h3><p>${x.kind==='hotel'?'Pilih tipe kamar untuk melanjutkan reservasi.':x.kind==='transport'?escapeHTML(x.data.description||'Sewa kendaraan dari JogjaTrans.'):'Tentukan tanggal dan tiket untuk itinerary.'}</p>${x.kind==='transport'?'<span class="rental-card-total">Total '+money(x.data.totalPrice)+' · '+escapeHTML(String(x.data.days))+' hari · '+escapeHTML(String(x.data.unitsAvailable))+' unit tersedia · '+(x.data.withDriver?'Dengan sopir':'Lepas kunci')+' · simulasi</span>':''}<div class="tile-row"><strong>${x.price?money(x.price):'—'} <small>${x.kind==='hotel'?'/ malam':x.kind==='transport'?'/ hari':''}</small></strong><button data-view="${i}" ${x.kind==='transport'&&(x.data.available!==true||Number(x.data.unitsAvailable)<1)?'disabled':''}>${x.kind==='transport'?(x.data.available===true&&Number(x.data.unitsAvailable)>0?'Pilih kendaraan':'Stok habis'):'Pilih layanan'}</button></div></div></article>`).join(''):((rental?state.rentalLoading:state.catalogLoading)?jtSkeleton('Memuat katalog penyedia…'):(rental?'<div class="empty"><strong>'+escapeHTML(state.rentalLoading?'Memuat kendaraan…':state.rentalError?'Katalog tidak dapat dimuat':'Tidak ada kendaraan sesuai filter')+'</strong>'+escapeHTML(state.rentalError||'Ubah tanggal atau filter, lalu cari kembali.')+'</div>':'<div class="empty"><strong>'+(state.catalogLoading||state.rentalLoading?'Memuat katalog…':'Belum ada katalog')+'</strong>Periksa koneksi API penyedia atau filter wilayah Anda.</div>'));$$('[data-view]').forEach(b=>b.onclick=()=>openDetail(items[Number(b.dataset.view)]));window.JTPhase3Catalog?.decorate(items,state.tab)}
function openDetail(x){if(!x)return;if(x.kind==='transport'){openRentalDetail(x);return;}let html=`<div class="section-tag">${x.kind==='hotel'?'JOGJASTAY HOTEL':'WISATA JOGJA'}</div><h2 class="dialog-title">${escapeHTML(x.name)}</h2><p class="dialog-sub">${escapeHTML(x.desc)}</p><div class="modalfields">`;if(x.kind==='hotel'){const rooms=state.rooms.filter(r=>String(r.hotelId||r.hotel_id)===x.id&&(!window.JTPhase3Catalog||window.JTPhase3Catalog.roomAllowed(r)));if(!rooms.length){toast('Belum ada kamar untuk hotel ini');return}html+=`<label>Pilih kamar<select id="mRoom">${rooms.map(r=>`<option value="${escapeHTML(String(r.roomId||r.id))}">${escapeHTML(r.roomType||r.type||'Kamar')} — ${money(r.pricePerNight||r.price_per_night)}</option>`).join('')}</select></label><label>Check-in<input id="mIn" type="date" min="${dateStr(today)}" value="${tripDate()}"></label><label>Check-out<input id="mOut" type="date" value="${endDate(tripDate(),nights())}"></label><label>Jumlah tamu<input id="mGuests" type="number" min="1" max="20" value="${guests()}"></label>`}else{html+=`<label>Tanggal kunjungan<input id="mDate" type="date" min="${dateStr(today)}" value="${tripDate()}"></label><label>Jumlah tiket<input id="mQty" type="number" min="1" max="20" value="${guests()}"></label><label>Tipe tiket<select id="mTier"><option value="base">Reguler</option><option value="plus">Plus (jika tersedia)</option></select></label>`}html+=`<label>${x.kind==='hotel'?'Perkiraan jam tiba di hotel':'Jam kunjungan yang diinginkan'}<input id="mStartTime" type="time" required></label><label>${x.kind==='hotel'?'Perkiraan akhir proses check-in':'Perkiraan jam selesai kunjungan'}<input id="mEndTime" type="time" required></label><p class="help-text">Jam adalah rencana pribadi di Itinerary Jogja; tiket/kamar tidak otomatis dipesan untuk slot waktu tersebut. Periksa jam operasional dan aturan penyedia.</p></div><button id="addItemSuggested" type="button" class="outlinewide">Gunakan jam contoh & tambahkan (bukan reservasi)</button><button id="addItem" class="primary wide">+ Tambahkan ke itinerary</button>`;$('#detailContent').innerHTML=html;$('#detailDialog').showModal();$('#addItem').onclick=()=>{let item;if(x.kind==='hotel')item={type:'hotel',hotelId:x.id,roomId:$('#mRoom').value,checkIn:$('#mIn').value,checkOut:$('#mOut').value,guests:Number($('#mGuests').value)};else item={type:'wisata',destinationId:Number(x.id),visitDate:$('#mDate').value,quantity:Number($('#mQty').value),tier:$('#mTier').value};if(item.type==='hotel'&&(item.checkOut<=item.checkIn||item.guests<1)){toast('Periksa tanggal dan jumlah tamu');return}if(item.type==='wisata'&&item.quantity<1){toast('Jumlah tiket tidak valid');return}const start=$('#mStartTime').value,end=$('#mEndTime').value;if(!jtValidTimes(start,end)){toast('Pilih jam mulai dan jam selesai yang valid');return}item.plannedStartTime=start;item.plannedEndTime=end;if(!jtAppendService(item,x.name))return;$('#detailDialog').close();toast(x.name+' berhasil ditambahkan ke agenda');page('journey')};$('#addItemSuggested')?.addEventListener('click',()=>{$('#mStartTime').value=x.kind==='hotel'?'14:00':'09:00';$('#mEndTime').value=x.kind==='hotel'?'15:00':'10:00';$('#addItem').click()})}
async function openRentalDetail(x){
 const v=x.data;if(v.available!==true||Number(v.unitsAvailable)<1){toast('Kendaraan tidak tersedia');return}
 const p={startDate:v.startDate,endDate:v.endDate,withDriver:v.withDriver===true};
 if(!p.startDate||!p.endDate){toast('Tanggal dari JogjaTrans tidak lengkap. Muat ulang katalog.');return}
 const slot=await jtChooseSchedule({title:'pengambilan '+v.name,date:p.startDate,minDate:p.startDate,maxDate:p.startDate,info:'Sewa '+p.startDate+' sampai '+p.endDate+' · '+(p.withDriver?'dengan sopir':'lepas kunci')+' · estimasi '+money(v.totalPrice)+'. '+(window.JTPhase3Catalog?.rentalPolicy(v)||'Kebijakan deposit dan SIM perlu dikonfirmasi.')+' Jam pengambilan merupakan rencana pribadi.'});
 if(!slot)return;
 const item={type:'transport',vehicleId:String(v.id),startDate:p.startDate,endDate:p.endDate,withDriver:p.withDriver,plannedStartTime:slot.startTime,plannedEndTime:slot.endTime};
 if(!jtAppendService(item,v.name))return;
 toast(v.name+' ditambahkan ke itinerary. Belum dipesan.');page('journey');
}
$('#closeDialog').onclick=()=>$('#detailDialog').close();
function saveCart(){sessionStorage.setItem('jt_cart',JSON.stringify(state.cart));const n=$('#legacyCount');if(n)n.textContent=state.cart.length}
function jtValidTimes(start,end){return /^([01]\d|2[0-3]):[0-5]\d$/.test(start||'')&&/^([01]\d|2[0-3]):[0-5]\d$/.test(end||'')&&end>start}
function jtItemDate(item){return item.type==='hotel'?item.checkIn:item.type==='transport'?item.startDate:item.visitDate}
function jtCartScheduleLabel(item){return item.plannedStartTime&&item.plannedEndTime?`${jtFormatTime(item.plannedStartTime)}–${jtFormatTime(item.plannedEndTime)} WIB (rencana)`:'Jam belum dipilih'}
// Legacy selections are migration input, never a second checkout. Preserve journal locks.
const jtLockedStates=new Set(['PREPARED','IN_FLIGHT','UNKNOWN','AWAITING_CONFIRMATION','CONFIRMED','PARTIAL']);
function jtJournalLocked(scope){
 try{const raw=localStorage.getItem('jt_i5_draft_'+scope);if(!raw)return false;const record=JSON.parse(raw);return !record||!['DRAFT','BLOCKED','COMPENSATED',...jtLockedStates].includes(record.state)||jtLockedStates.has(record.state)}catch{return true}
}
function jtDraftLocked(){return !!TripState.restoring||!!TripState.restoreFailed||!!TripState.saving||jtJournalLocked('cart')||!!(TripState.draft.id&&jtJournalLocked('plan:'+TripState.draft.id))}
function jtScopeMismatch(){const scope=TripState.preferences().scope;return TripState.draft.activities.some(x=>x.sourceItem&&!x.orderId&&!scope.includes(x.sourceItem.type))}
function jtSelectionKey(item){
 if(!item||!['hotel','wisata','transport'].includes(item.type))return '';
 const fields=item.type==='hotel'?['hotelId','roomId','checkIn','checkOut','guests']:item.type==='wisata'?['destinationId','visitDate','quantity','tier']:['vehicleId','startDate','endDate','withDriver'];
 return JSON.stringify([item.type,...fields.map(k=>item[k]??(k==='tier'?'base':null))]);
}
function jtActivityFromSelection(item,name){
 if(!jtSelectionKey(item)||!jtValidTimes(item.plannedStartTime,item.plannedEndTime)||!/^\d{4}-\d{2}-\d{2}$/.test(jtItemDate(item)||''))throw Error('Pilihan lama tidak memiliki jadwal lengkap.');
 return {type:item.type,title:String(name||'Layanan').slice(0,130),date:jtItemDate(item),startTime:item.plannedStartTime,endTime:item.plannedEndTime,region:region(),notes:'Jam agenda pribadi; belum merupakan reservasi.',sourceItem:{...item}};
}
function jtAppendService(item,name){
 if(jtDraftLocked()){toast('Rencana terkunci atau sedang dipulihkan. Periksa status pesanan dahulu.');return false}
 if(TripState.draft.activities.some(a=>jtSelectionKey(a.sourceItem)===jtSelectionKey(item))){toast('Layanan ini sudah ada pada itinerary.');return false}
 if(TripState.draft.activities.length>=30||TripState.draft.activities.filter(a=>a.sourceItem&&!a.orderId).length>=12){toast('Batas aktivitas atau layanan tercapai.');return false}
 try{TripState.draft.activities.push(jtActivityFromSelection(item,name));window.JTPhase2IncludeScope?.(item.type);jtTimelineRefresh();return true}catch(e){toast(e.message);return false}
}
function jtRenderLegacyRecovery(){
 const box=$('#jtLegacyRecovery');if(!box)return;
 const locked=jtJournalLocked('cart'),pending=!!TripState.legacyPending;
 box.hidden=!state.cart.length&&!locked;
 $('#legacyCount').textContent=state.cart.length;
 $('#jtLegacyItems').replaceChildren(...state.cart.map(c=>{const li=document.createElement('li');li.textContent=String(c.name||'Layanan')+' · '+jtCartScheduleLabel(c.item||{});return li}));
 $('#jtLegacyNotice').textContent=locked?'Referensi lama terkunci. Periksa status melalui jurnal di bawah; jangan membuat checkout ulang.':pending?'Pilihan sudah masuk agenda. Simpan itinerary agar salinan lama dapat dibersihkan.':'Pilihan lama belum dipindahkan. Tidak ada reservasi otomatis.';
 $('#jtMigrateLegacy').disabled=locked||jtDraftLocked()||pending||!state.cart.length;
 $('#jtDiscardLegacy').disabled=locked||jtDraftLocked()||pending||!state.cart.length;
}
async function jtMigrateLegacy(){
 if(jtDraftLocked()||TripState.legacyPending||!state.cart.length)return;
 if(!await window.JTUXDialog.confirm('Pindahkan pilihan lama ke agenda? Tidak ada pemesanan. Salinan lama baru dihapus setelah simpan berhasil.'))return;
 if(jtDraftLocked()||TripState.legacyPending)return;
 try{
  const draft=TripState.draft.activities,keys=new Set(draft.map(a=>jtSelectionKey(a.sourceItem))),next=[];
  for(const c of state.cart){const a=jtActivityFromSelection(c.item,c.name),key=jtSelectionKey(a.sourceItem);if(keys.has(key))continue;keys.add(key);next.push(a)}
  if(draft.length+next.length>30||draft.filter(a=>a.sourceItem&&!a.orderId).length+next.length>12)throw Error('Batas agenda terlampaui. Kurangi pilihan pada itinerary dahulu.');
  draft.push(...next);TripState.legacyPending=JSON.stringify(state.cart);for(const entry of next)window.JTPhase2IncludeScope?.(entry.type);jtTimelineRefresh();jtRenderLegacyRecovery();
 }catch(e){toast(e.message)}
}
function jtCompleteLegacyMigration(saved){
 if(!TripState.legacyPending||jtJournalLocked('cart')||JSON.stringify(state.cart)!==TripState.legacyPending)return;
 const keys=new Set((saved.activities||[]).map(a=>jtSelectionKey(a.sourceItem)));
 if(!state.cart.every(c=>keys.has(jtSelectionKey(c.item)))){TripState.legacyPending=null;jtRenderLegacyRecovery();return}
 state.cart=[];state.quote=null;TripState.legacyPending=null;saveCart();jtRenderLegacyRecovery();
}
function renderOrders(){$('#orderList').innerHTML=state.orders.length?state.orders.map(o=>`<div class="ordercard"><h3>${escapeHTML(o.id)}</h3><p>Token disimpan di browser ini. Pilih untuk memeriksa status dan sinkronkan jika ada perubahan provider.</p><button class="dark" data-order="${escapeHTML(o.id)}">Lihat rincian <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#arrow"></use></svg></button></div>`).join(''):'<div class="empty"><strong>Belum ada pesanan di browser ini</strong>Setelah checkout, data pesanan muncul di sini.</div>';$$('[data-order]').forEach(x=>x.onclick=()=>{const o=state.orders.find(n=>n.id===x.dataset.order);$('#lookupId').value=o.id;$('#lookupToken').value=o.token;lookup()})}
async function lookup(){const id=$('#lookupId').value.trim(),token=$('#lookupToken').value.trim();if(!id||!token){toast('ID dan token akses harus diisi');return}try{const o=await request('/api/orders/'+encodeURIComponent(id),{headers:{'X-Order-Token':token}});$('#lookupResult').innerHTML=`<div class="ordercard"><h3>${escapeHTML(o.id)} <span class="status status-chip ${escapeHTML(o.status)}">${uiIcon(o.status==='CONFIRMED'?'check':'info')}${escapeHTML(o.status)}</span></h3><p>${escapeHTML(o.customer.name)} · ${escapeHTML(o.createdAt)}</p>${o.items.map((x,i)=>`<div class="price-row"><div><strong>${escapeHTML(x.item.type.toUpperCase())}</strong><br><small>${escapeHTML(x.bookingId||x.error||'Belum diproses')}<br><small>${escapeHTML(jtCartScheduleLabel(x.item))}</small>${x.syncError?'<br><em class="sync-error">Gagal verifikasi: '+escapeHTML(x.syncError)+'</em>':''}</small></div><span class="status status-chip ${escapeHTML(x.status)}">${uiIcon(x.status==='CONFIRMED'?'check':'info')}${escapeHTML(x.status)}</span></div>`).join('')}<div class="price-row total">Total terkonfirmasi <strong>${money(o.total)}</strong></div></div>`}catch(e){toast(e.message)}}
$('#lookupBtn').onclick=lookup;$('#findBtn').onclick=loadCatalog;
// Return from another provider: refresh only public catalogs, never submit a reservation.
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&$('#explore')?.classList.contains('active')&&!$('#detailDialog')?.open&&!state.catalogLoading&&Date.now()-jtCatalogLastAttempt>=60000)void loadCatalog();});
try{const old=JSON.parse(sessionStorage.getItem('jt_cart')||'[]');state.cart=Array.isArray(old)?old:[]}catch{state.cart=[]}renderCatalog();saveCart();loadCatalog();

// I5: expose selection-only data to isolated, non-mutating Contract 0.2 preview.
window.JTInteropI5Cart=()=>({items:state.cart.map(c=>({...c.item})),quote:state.quote?{total:state.quote.total,items:state.quote.items,available:state.quote.available}:null});
$('#jtMigrateLegacy').onclick=jtMigrateLegacy;
$('#jtDiscardLegacy').onclick=async()=>{if(jtDraftLocked()||TripState.legacyPending||!state.cart.length)return;if(!await window.JTUXDialog.confirm('Abaikan pilihan draft versi lama? Ini hanya membersihkan pilihan lokal, tidak membatalkan pesanan atau jurnal.'))return;if(jtDraftLocked()||TripState.legacyPending)return;state.cart=[];saveCart();jtRenderLegacyRecovery();window.JTInteropI5Mounted?.refresh('plan')};

window.JTPhase2CheckoutBlocked=()=>jtDraftLocked()||jtScopeMismatch()||!!TripState.quoting||state.cart.length>0;
