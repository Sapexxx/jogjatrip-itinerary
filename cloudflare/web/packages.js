'use strict';
// Package UI never stores partner tokens or provider secrets.
const pkgState={templates:[],selected:null,quote:null,quoteAt:0,order:null,loading:false,loadFailed:false};
let jtCalendarGeneration=0,jtSwapGeneration=0,jtHotelSwap=null;
const pkgQuoteGuard=window.JTHybridPrompt2.createQuoteGuard();
const pkgEl=id=>document.getElementById(id);
function pkgInvalidateQuote(message){
 pkgQuoteGuard.invalidate();pkgState.quote=null;pkgState.quoteAt=0;jtCalendarGeneration++;jtSwapGeneration++;pkgEl('jtPackageSwapRows')?.replaceChildren();pkgEl('jtPackageCalendar')?.replaceChildren();window.JTPhase3Checkout?.invalidatePackage();
 pkgEl('packageBookBtn').disabled=true;
 pkgEl('packageQuoteBtn').disabled=false;
 if(message)pkgEl('packageQuoteResult').textContent=message+' Stok: Belum ditahan.';
}
function pkgApplyRoute(id,{scroll=true}={}){
 const notice=pkgEl('packageRouteNotice'),workspace=pkgEl('packageWorkspace');
 if(!id){
  pkgInvalidateQuote();pkgState.selected=null;workspace.hidden=true;
  if(notice){notice.hidden=true;notice.textContent='';}
  return;
 }
 if(pkgState.loading){
  if(notice){notice.hidden=false;notice.textContent='Memuat detail paket…';}
  return;
 }
 const p=pkgState.templates.find(x=>x.id===id);
 if(!p){
  pkgInvalidateQuote();pkgState.selected=null;workspace.hidden=true;
  if(notice){notice.hidden=false;notice.textContent=pkgState.loadFailed?'Detail paket belum dapat diverifikasi. Muat ulang halaman.':'Paket tidak ditemukan. Pilih paket yang tersedia dalam daftar.';}
  return;
 }
 if(notice){notice.hidden=true;notice.textContent='';}
 if(pkgState.selected?.id!==p.id||workspace.hidden)openPackage(p,{scroll});
}
function packageSelection(){return [...pkgEl('packageAddOns').querySelectorAll('input[data-addon]:checked')].map(n=>({id:n.dataset.addon,qty:1}))}
function packageBody(){return {startDate:tripDate(),guests:guests(),selectedAddOns:packageSelection(),schedules:packageSchedules(),...(jtHotelSwap?{hotelSwap:{hotelId:jtHotelSwap.hotelId,roomId:jtHotelSwap.roomId}}:{})}}
function packageScheduleEntries(){
 const p=pkgState.selected;if(!p)return [];
 const out=p.components.map(c=>({id:c.id,name:c.kind==='hotel'?'Check-in Hotel · Dapat ditukar':c.kind==='transport'?'Sewa Kendaraan · Tetap':'Kunjungan Wisata · Tetap',day:c.dayOffset,kind:c.kind}));
 for(const a of p.addOns){if(a.kind!=='extra_component'||!a.component)continue;const qty=packageSelection().find(x=>x.id===a.id)?.qty||0;for(let j=1;j<=qty;j++)out.push({id:a.id+'-'+j,name:a.name,day:a.component.dayOffset,kind:a.component.kind});}
 return out;
}
function packageSchedules(){const result={};for(const e of packageScheduleEntries()){const st=pkgEl('packageSchedule').querySelector(`[data-pkg-start="${CSS.escape(e.id)}"]`);const en=pkgEl('packageSchedule').querySelector(`[data-pkg-end="${CSS.escape(e.id)}"]`);if(st?.value&&en?.value)result[e.id]={startTime:st.value,endTime:en.value};}return result}
function renderPackageSchedule(){const box=pkgEl('packageSchedule');if(!box)return;const before=packageSchedules();box.innerHTML=`<h4>Atur jam setiap layanan</h4><p class="help-text">Jam adalah rencana perjalanan, bukan slot tiket atau jam check-in yang dikonfirmasi provider.</p>${packageScheduleEntries().map(e=>`<div class="jt-package-time"><strong>${escapeHTML(e.name)} · Hari ${e.day+1}</strong><label>Mulai<input type="time" required data-pkg-start="${escapeHTML(e.id)}" value="${escapeHTML(before[e.id]?.startTime||'')}"></label><label>Selesai<input type="time" required data-pkg-end="${escapeHTML(e.id)}" value="${escapeHTML(before[e.id]?.endTime||'')}"></label></div>`).join('')}`;box.querySelectorAll('input').forEach(input=>input.onchange=()=>{pkgInvalidateQuote('Jam berubah. Periksa ulang harga dan ketersediaan.')})}
function packageScheduleValid(){const entries=packageScheduleEntries(),schedules=packageSchedules();return entries.length>0&&entries.every(e=>{const s=schedules[e.id];return s&&typeof jtValidTimes==='function'&&jtValidTimes(s.startTime,s.endTime)})}
function providerNames(p){return p.components.map(c=>{if(c.kind==='hotel'){const h=state.hotels.find(x=>String(x.hotelId||x.id)===c.hotelId);return h?.name||'Hotel '+c.hotelId}const d=state.destinations.find(x=>Number(x.id)===c.destinationId);return d?.name||'Wisata '+c.destinationId}).join(' + ')}
function providerPhoto(p){const hotel=p.components.find(c=>c.kind==='hotel');const h=state.hotels.find(x=>String(x.hotelId||x.id)===hotel?.hotelId);return photoURL(h?.imageUrl||h?.image_url||'')}
let pkgLoadGeneration=0;
async function loadPackages(){
 const generation=++pkgLoadGeneration,requestedGuests=guests();
 pkgState.loading=true;pkgState.loadFailed=false;pkgState.templates=[];pkgEl('packageCards').setAttribute('aria-busy','true');pkgEl('packageCards').textContent='Memeriksa resep paket terhadap katalog penyedia…';
 try{const data=await request('/api/packages?verified=1&guests='+requestedGuests);if(generation!==pkgLoadGeneration||requestedGuests!==guests())return;
  if(!Array.isArray(data.packages)||data.catalogVerified!==true)throw Error('Katalog terkurasi belum terverifikasi');
  pkgState.templates=data.packages;pkgState.loading=false;renderPackages()
 }catch(e){if(generation!==pkgLoadGeneration)return;pkgState.loading=false;pkgState.loadFailed=true;pkgState.templates=[];pkgEl('packageCards').setAttribute('aria-busy','false');pkgEl('packageCards').textContent='Paket gagal dimuat: '+e.message;window.JTPhase3Facets?.refresh()}
 if(jtActiveRoute.name==='packages'&&jtActiveRoute.packageId)pkgApplyRoute(jtActiveRoute.packageId);
}
function renderPackages(){const cards=pkgEl('packageCards');if(pkgState.loading){cards.setAttribute('aria-busy','true');return}cards.setAttribute('aria-busy','false');if(!pkgState.templates.length){cards.innerHTML='<div class="empty"><strong>Belum ada paket</strong>Belum ada resep terkurasi yang terverifikasi untuk katalog dan jumlah tamu saat ini.</div>';window.JTPhase3Facets?.refresh();return}
 cards.innerHTML=pkgState.templates.map((p,i)=>{const url=providerPhoto(p);return `<article class="tile"><div class="tile-visual hotel">${url?`<img src="${escapeHTML(url)}" alt="Foto ${escapeHTML(p.name)}" loading="lazy" width="480" height="320" decoding="async">`:'<span class="media-fallback"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#spark"></use></svg></span>'}</div><div class="tile-body"><span class="section-tag">${escapeHTML(p.region)} · ${p.nights} MALAM</span><h3>${escapeHTML(p.name)}</h3><p>${escapeHTML(p.description)}</p><p class="pkg-provider">${escapeHTML(providerNames(p))}</p><div class="tile-row"><strong>${p.bundleDiscount.type==='percent'?p.bundleDiscount.value+'%':money(p.bundleDiscount.value)} <small>diskon paket*</small></strong><button data-pkg="${i}">Lihat paket <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#arrow"></use></svg></button></div></div></article>`}).join('');cards.querySelectorAll('[data-pkg]').forEach(b=>b.onclick=()=>{const p=pkgState.templates[Number(b.dataset.pkg)];if(p)page('packages',null,p.id)});window.JTPhase3Facets?.refresh()}
function openPackage(p,{scroll=true}={}){pkgInvalidateQuote();jtHotelSwap=null;pkgEl('jtPackageResetSwap').hidden=true;pkgEl('jtPackageSwapNotice').textContent='Hotel asli dalam template.';pkgState.selected=p;pkgEl('packageWorkspace').hidden=false;pkgEl('packageHeading').textContent=p.name;pkgEl('packageExplanation').textContent=providerNames(p)+' · Harga aktual hanya tersedia setelah pemeriksaan API.';pkgEl('jtPackagePrefSummary').textContent=jtFormatDate(tripDate())+' · '+guests()+' wisatawan';pkgEl('packageAddOns').innerHTML=p.addOns.length?p.addOns.map(a=>`<label class="pkg-addon"><input type="checkbox" data-addon="${escapeHTML(a.id)}"><span><strong>${escapeHTML(a.name)}</strong><small>${a.kind==='native'?'Fitur internal Itinerary Jogja':a.kind==='upgrade'?'Upgrade via quote provider':'Layanan tambahan via API provider'} · ${a.priceSource==='provider_live'?'Harga dicek langsung':a.priceSource==='provider_live_simulated'?'Estimasi simulasi JogjaTrans':money(a.fixedIdr||0)}</small></span></label>`).join(''):'<p>Tidak ada tambahan untuk paket ini.</p>';
 pkgEl('packageSchedule').replaceChildren();renderPackageSchedule();pkgInvalidateQuote('Periksa harga terbaru dan stok dari provider.');if(scroll){pkgEl('packageHeading').focus({preventScroll:true});pkgEl('packageWorkspace').scrollIntoView({block:'start'})}}
function quoteDisplay(q){const lines=q.items.map(x=>`<div class="price-row"><div><strong>${escapeHTML(x.componentId)}</strong>${x.addOnId?`<small> · Add-on ${escapeHTML(x.addOnId)}</small>`:''}<br><small>${escapeHTML(x.item.type)} ${x.available?'':' · TIDAK TERSEDIA: '+escapeHTML(x.error||'')}</small></div><span>${x.available?money(x.amount)+(x.item.type==='transport'?' (simulasi)':''):'—'}</span></div>`).join('');pkgEl('packageQuoteResult').innerHTML=lines+`<div class="divider"></div><div class="price-row"><span>Subtotal komponen</span><strong>${money(q.pricing.componentsSubtotal)}</strong></div><div class="price-row"><span>Subtotal add-on</span><strong>${money(q.pricing.addOnsSubtotal)}</strong></div><div class="price-row"><span>Diskon bundling (bersyarat)</span><strong>- ${money(q.pricing.bundleDiscount)}</strong></div><div class="price-row total"><span>Total quote</span><strong>${money(q.pricing.total)}</strong></div>${q.warnings.length?`<div class="plan-alert">${q.warnings.map(w=>`<p>${escapeHTML(w)}</p>`).join('')}</div>`:''}<small>*Diskon final hanya berlaku bila seluruh komponen wajib terkonfirmasi. Harga dikonfirmasi ulang saat booking. Stok: Belum ditahan. Total mengikuti quote server, tanpa biaya tambahan di frontend.</small>`;pkgEl('packageBookBtn').disabled=!q.available}
pkgEl('packageQuoteBtn').onclick=async()=>{const p=pkgState.selected;if(!p)return;if(!packageScheduleValid()){toast('Pilih jam mulai dan selesai untuk seluruh komponen paket');return}const btn=pkgEl('packageQuoteBtn');pkgInvalidateQuote('Memeriksa harga dan stok.');const ticket=pkgQuoteGuard.begin();btn.disabled=true;try{const {customer,...selection}=packageBody();const q=await request(`/api/packages/${encodeURIComponent(p.id)}/quote`,{method:'POST',body:JSON.stringify(selection)});if(!pkgQuoteGuard.current(ticket)||pkgState.selected?.id!==p.id)return;pkgState.quote=q;pkgState.quoteAt=Date.now();quoteDisplay(q);toast(q.available?'Quote berhasil diperiksa; stok belum ditahan':'Sebagian layanan tidak tersedia')}catch(e){if(!pkgQuoteGuard.current(ticket))return;pkgInvalidateQuote('Harga belum dapat diverifikasi.');toast(e.message)}finally{if(pkgQuoteGuard.current(ticket))btn.disabled=false}};
pkgEl('packageBookBtn').onclick=()=>window.JTPhase3Checkout?.openPackage();
// Extend order UI without changing old order JSON compatibility.
const oldLookup=lookup;
lookup=async function(){await oldLookup();const id=pkgEl('lookupId').value.trim(),secret=pkgEl('lookupToken').value.trim();if(!id||!secret)return;try{const o=await request('/api/orders/'+encodeURIComponent(id),{headers:{'X-Order-Token':secret}});if(!o.packageId)return;const p=o.pricing||{};const el=pkgEl('lookupResult');el.insertAdjacentHTML('beforeend',`<div class="ordercard"><h3>Paket ${escapeHTML(o.packageId)}</h3><p>Harga quote dan hasil reservasi berbeda bila item gagal atau diskon tidak berlaku.</p><div class="price-row"><span>Subtotal komponen</span><strong>${money(p.componentsSubtotal)}</strong></div><div class="price-row"><span>Subtotal add-on</span><strong>${money(p.addOnsSubtotal)}</strong></div><div class="price-row"><span>Diskon berlaku</span><strong>- ${money(p.appliedDiscount)}</strong></div><div class="price-row total"><span>Total terkonfirmasi</span><strong>${money(o.total)}</strong></div>${o.requiresManualAction?'<p class="sync-error">Perlu tindakan manual. Jangan lakukan checkout ulang sebelum verifikasi provider.</p>':''}<button class="dark" id="planFromPackage">Buat itinerary dari paket <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#arrow"></use></svg></button></div>`);pkgEl('planFromPackage').onclick=()=>createFromPackage(id,secret)}catch(e){toast(e.message)}};
async function createFromPackage(id,secret){if(jtDraftLocked()||TripState.legacyPending||planState.activities.some(a=>a.orderId)){toast('Periksa status itinerary aktif terlebih dahulu.');return}if((planState.id||planState.activities.length)&&!await window.JTUXDialog.confirm('Buka itinerary dari paket dan ganti tampilan rencana aktif?'))return;if(jtDraftLocked())return;try{const r=await request('/api/orders/'+encodeURIComponent(id)+'/itinerary',{method:'POST',headers:{'X-Order-Token':secret}});jtApplySavedPlan(r.itinerary,r.accessToken);localStorage.setItem('jt_plan_auth',JSON.stringify({id:planState.id,token:planState.accessToken}));integratedRender();page('journey');toast('Agenda dibuat dari reservasi yang terkonfirmasi')}catch(e){toast(e.message)}}
loadPackages();

pkgEl('jtPackagePrefEdit').onclick=jtFocusPreferences;
for(const id of ['jtPrefStart','jtPrefPeople'])pkgEl(id).addEventListener('change',()=>{jtHotelSwap=null;pkgEl('jtPackageResetSwap').hidden=true;pkgEl('jtPackageSwapNotice').textContent='Tanggal atau tamu berubah; hotel asli dipilih kembali.';pkgEl('jtPackagePrefSummary').textContent=jtFormatDate(tripDate())+' · '+guests()+' wisatawan';pkgInvalidateQuote('Pilihan berubah. Periksa ulang harga dan stok.');if(id==='jtPrefPeople')loadPackages()});
pkgEl('packageAddOns').addEventListener('change',()=>{renderPackageSchedule();pkgInvalidateQuote('Add-on berubah. Periksa ulang harga dan stok.')});

// User-triggered, bounded calendar preview of the exact current recipe. Never infer availability from a price card.
pkgEl('jtPackageCalendarCheck').onclick=async()=>{
 const p=pkgState.selected;if(!p||!packageScheduleValid()){toast('Lengkapi jam rencana paket terlebih dahulu.');return}
 const snapshot=packageBody(),ticket=++jtCalendarGeneration,box=pkgEl('jtPackageCalendar'),button=pkgEl('jtPackageCalendarCheck');box.textContent='Memeriksa tanggal melalui API…';button.disabled=true;
 try{
  const days=Array.from({length:5},(_,i)=>endDate(snapshot.startDate,i));
  const results=await Promise.all(days.map(async date=>{try{const result=await request('/api/packages/'+encodeURIComponent(p.id)+'/calendar',{method:'POST',body:JSON.stringify({...snapshot,startDate:date})});return {date,...result}}catch{return {date,state:'unknown',quote:null}}}));
  if(ticket!==jtCalendarGeneration||pkgState.selected?.id!==p.id)return;
  box.replaceChildren();for(const {date,state,quote:q,replacement} of results){
   const b=document.createElement('button');b.type='button';b.className='btn-secondary';b.disabled=q?.available!==true;
   const text=state==='replacement'?'Hotel pengganti: '+replacement.name+' · '+money(q.pricing.total):state==='available'?money(q.pricing.total)+' · tersedia saat diperiksa':state==='unavailable'?'Tidak tersedia':'Belum terverifikasi';
   b.textContent=jtFormatDate(date)+' · '+text;b.setAttribute('aria-label',b.textContent);b.dataset.calendarState=state;
   b.onclick=async()=>{
    if(ticket!==jtCalendarGeneration)return;
    if(replacement&&!await window.JTUXDialog.confirm('Pilih hotel pengganti '+replacement.name+'? Total saat diperiksa '+money(q.pricing.total)+'. Harga akan diperiksa ulang.'))return;
    if(ticket!==jtCalendarGeneration)return;
    pkgEl('jtPrefStart').value=date;pkgEl('jtPrefStart').dispatchEvent(new Event('change',{bubbles:true}));
    if(replacement){jtHotelSwap={hotelId:replacement.hotelId,roomId:replacement.roomId};pkgEl('jtPackageResetSwap').hidden=false;pkgEl('jtPackageSwapNotice').textContent='Hotel pengganti dipilih: '+replacement.name;}
    toast('Tanggal dipilih. Periksa harga dan stok sekali lagi.');
   };box.append(b)
  }
 }finally{button.disabled=false}
};

pkgEl('jtPackageAlternatives').onclick=async()=>{
 const p=pkgState.selected;if(!p)return;const ticket=++jtSwapGeneration,b=pkgEl('jtPackageAlternatives'),box=pkgEl('jtPackageSwapRows'),notice=pkgEl('jtPackageSwapNotice');b.disabled=true;box.replaceChildren();notice.textContent='Memeriksa kamar dengan tipe dan wilayah yang sama…';
 try{const q=await request('/api/packages/'+encodeURIComponent(p.id)+'/alternatives',{method:'POST',body:JSON.stringify({startDate:tripDate(),guests:guests()})});if(ticket!==jtSwapGeneration||pkgState.selected?.id!==p.id)return;
  notice.textContent=q.alternatives.length?'Pilih alternatif yang sudah diperiksa. Harga paket akan diperiksa ulang.':'Tidak ada alternatif yang dapat diverifikasi dari katalog.';
  for(const row of q.alternatives){const line=document.createElement('div');line.className='price-row';const label=document.createElement('span');label.textContent=row.name+' · '+row.roomType+' · '+(row.available?money(row.amount)+(row.delta===null?' (selisih belum diketahui)':' · selisih '+money(row.delta)):'Tidak tersedia pada tanggal ini');const button=document.createElement('button');button.type='button';button.className='btn-secondary';button.textContent='Pilih';button.disabled=row.available!==true;button.onclick=async()=>{if(ticket!==jtSwapGeneration||!await window.JTUXDialog.confirm('Pakai '+row.name+' sebagai hotel pengganti? Harga akan diperiksa ulang.'))return;if(ticket!==jtSwapGeneration)return;jtHotelSwap={hotelId:row.hotelId,roomId:row.roomId};pkgInvalidateQuote('Hotel berubah. Periksa ulang harga dan ketersediaan.');notice.textContent='Hotel pengganti dipilih: '+row.name+' · '+row.roomType;pkgEl('jtPackageResetSwap').hidden=false};line.append(label,button);box.append(line)}
 }catch(e){if(ticket===jtSwapGeneration)notice.textContent=e.message}finally{b.disabled=false}
};
pkgEl('jtPackageResetSwap').onclick=()=>{jtHotelSwap=null;pkgInvalidateQuote('Hotel asli dipilih kembali. Periksa ulang harga.');pkgEl('jtPackageSwapNotice').textContent='Hotel asli dalam template.';pkgEl('jtPackageResetSwap').hidden=true};
