'use strict';
$$('[data-tab]').forEach(x=>x.onclick=()=>{if(['hotel','transport'].includes(x.dataset.tab))page(x.dataset.tab);else selectCatalogTab(x.dataset.tab)});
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
