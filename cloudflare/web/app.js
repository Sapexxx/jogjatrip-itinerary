'use strict';
// Public navigation only: never serialize plan IDs, credentials or customer data.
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
 if(route.name==='orders'){if(typeof renderOrders==='function')renderOrders();window.JTPhase4Orders?.route(route);}else window.JTPhase4Orders?.leave();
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
$('#findBtn').onclick=loadCatalog;
// Return from another provider: refresh only public catalogs, never submit a reservation.
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&$('#explore')?.classList.contains('active')&&!$('#detailDialog')?.open&&!state.catalogLoading&&Date.now()-jtCatalogLastAttempt>=60000)void loadCatalog();});
try{const old=JSON.parse(sessionStorage.getItem('jt_cart')||'[]');state.cart=Array.isArray(old)?old:[]}catch{state.cart=[]}renderCatalog();saveCart();loadCatalog();

// I5: expose selection-only data to isolated, non-mutating Contract 0.2 preview.
window.JTInteropI5Cart=()=>({items:state.cart.map(c=>({...c.item})),quote:state.quote?{total:state.quote.total,items:state.quote.items,available:state.quote.available}:null});
$('#jtMigrateLegacy').onclick=jtMigrateLegacy;
$('#jtDiscardLegacy').onclick=async()=>{if(jtDraftLocked()||TripState.legacyPending||!state.cart.length)return;if(!await window.JTUXDialog.confirm('Abaikan pilihan draft versi lama? Ini hanya membersihkan pilihan lokal, tidak membatalkan pesanan atau jurnal.'))return;if(jtDraftLocked()||TripState.legacyPending)return;state.cart=[];saveCart();jtRenderLegacyRecovery();window.JTInteropI5Mounted?.refresh('plan')};

window.JTPhase2CheckoutBlocked=()=>jtDraftLocked()||jtScopeMismatch()||!!TripState.quoting||state.cart.length>0;
