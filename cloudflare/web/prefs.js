'use strict';
// Live preference entry: forwards existing supported fields; never calls booking.
(function(){
 const form=document.getElementById('jtLivePrefForm');if(!form)return;
 const input=id=>document.getElementById(id);
 const start=input('jtPrefStart'),hint=input('jtPrefHint');
 start.min=dateStr(new Date());start.value=tripDate();
 function read(){
  if(!form.reportValidity())return null;
  const values=TripState.preferences();
  if(!values.date||values.date<start.min||![1,2,4,6].includes(values.nights)||!Number.isInteger(values.people)||values.people<1||values.people>20||!Number.isFinite(values.budget)||values.budget<0){hint.textContent='Periksa tanggal, durasi, jumlah wisatawan dan anggaran.';return null}
  return values;
 }
 function selected(){return TripState.preferences().scope}
 function preferences(){const p=TripState.preferences();return {...p,ownHotel:p.ownHotel.trim(),arrival:p.arrival.trim()}}
 function syncPrefs(){const scope=selected();input('jtPrefOwnHotelWrap').hidden=scope.includes('hotel');input('jtPrefVehicleHeading').textContent=scope.includes('transport')?'Kendaraan yang dipesan':'Moda perjalanan sendiri';input('jtPrefBudgetNote').textContent='Anggaran '+money(Number(input('jtPrefBudget').value)||0)+' hanya untuk layanan yang dipesan.';}
 form.addEventListener('change',()=>{syncPrefs();jtInvalidateQuote();window.JTInteropI5Mounted?.refresh('plan')});input('jtPrefBudget').addEventListener('input',()=>{syncPrefs();jtInvalidateQuote();window.JTInteropI5Mounted?.refresh('plan')});syncPrefs();
 window.JTPhase2IncludeScope=kind=>{const node=form.querySelector('input[name=scope][value="'+kind+'"]');if(node&&!node.checked){node.checked=true;syncPrefs()}};
 async function apply(v,scope,single=false){
  if(single&&window.JTSingleServiceBuilderEnabled===true){
   if(!['hotel','transport','wisata'].includes(scope[0]))return;
   if(jtDraftLocked()||TripState.legacyPending||TripState.quoting){toast('Periksa status rencana sebelumnya dahulu.');page('journey');return}
   if(scope[0]==='transport'){integratedResetRental(v.date,endDate(v.date,v.nights));integrated.rental.type=v.vehicle;integrated.rental.category=v.vehicle==='motor'?'matic':'all';integrated.rental.withDriver=false;}
   jtInvalidateQuote();integratedRender();page('journey');document.querySelector('[data-ib-tab="'+scope[0]+'"]')?.click();
   input('ibHint').textContent='Pilih layanan di builder yang sama. Agenda lama tetap ada; periksa harga dan stok sebelum checkout itinerary.';
   input('integratedBuilder')?.scrollIntoView({block:'start'});return;
  }
  if(single&&scope[0]==='wisata')return;
  if(!single&&jtDraftLocked()){toast('Rencana terkunci atau sedang dipulihkan. Periksa status pesanan dahulu.');return}
  const pref=preferences();
  // Shared A1 fields already hold these preferences; do not copy or change scope for single-service browsing.
  jtInvalidateQuote();integratedResetRental(v.date,endDate(v.date,v.nights));
  if(single){page(scope[0]);if(scope[0]==='transport'){input('exploreRentStart').value=v.date;input('exploreRentEnd').value=endDate(v.date,v.nights);input('exploreRentType').value=pref.vehicle;input('exploreRentDriver').value='false';input('exploreRentCategory').value=pref.vehicle==='motor'?'matic':'all';for(const id of ['exploreRentStart','exploreRentEnd','exploreRentType','exploreRentDriver','exploreRentCategory'])window.JTUXControls?.sync(id);invalidateExploreRental();}selectCatalogTab(scope[0]);document.querySelector('#services .section-top')?.scrollIntoView({block:'start'});return;}
  // Change scope explicitly; never remove a booked item or mutate provider data.
  if(TripState.legacyPending){toast('Simpan pemulihan pilihan lama terlebih dahulu.');page('journey');return}
  const exclusions=planState.activities.filter(a=>a.sourceItem&&!a.orderId&&!scope.includes(a.sourceItem.type));
  if(exclusions.length){if(!await jtConfirmDialog('Jadikan '+exclusions.length+' pilihan yang tidak dicakup sebagai pengingat? Jadwal tetap ada dan tidak ada pembatalan reservasi.'))return;if(jtDraftLocked()||exclusions.some(a=>!planState.activities.includes(a)||a.orderId||!a.sourceItem))return;for(const a of exclusions)exclude(a)}
  // Draft recommendation uses catalog identifiers only. Existing saved/edited plans are never overwritten.
  if(!planState.id&&!planState.activities.length&&!state.cart.length){
   const acts=[],end=endDate(v.date,v.nights);
   const roomList=(state.rooms||[]).filter(r=>Number(r.capacity)>=v.people&&Number(r.pricePerNight||r.price_per_night)>0).sort((a,b)=>Number(a.pricePerNight||a.price_per_night)-Number(b.pricePerNight||b.price_per_night));
   if(scope.includes('hotel')){for(const room of roomList){const hotel=(state.hotels||[]).find(h=>String(h.hotelId||h.id)===String(room.hotelId||room.hotel_id));if(!hotel||!(room.roomId||room.id)||(v.region&&ihotelRegion(hotel)!==v4Region(v.region)))continue;acts.push({type:'hotel',title:'Check-in '+String(hotel.name||'Hotel').slice(0,100),date:v.date,startTime:'14:00',endTime:'15:00',region:ihotelRegion(hotel),notes:'Usulan kamar sesuai kapasitas dan harga katalog; cek stok dan jam check-in.',sourceItem:{type:'hotel',hotelId:String(hotel.hotelId||hotel.id),roomId:String(room.roomId||room.id),checkIn:v.date,checkOut:end,guests:v.people,plannedStartTime:'14:00',plannedEndTime:'15:00'}});break}}
   else if(pref.ownHotel)acts.push({type:'custom',title:('Penginapan sendiri: '+pref.ownHotel).slice(0,130),date:v.date,startTime:'14:00',endTime:'15:00',notes:'Hanya rencana; tidak masuk quote.'});
   const terms={budaya:/sejarah|budaya|keraton|candi|heritage/i,alam:/alam|pantai|gunung|bukit|air|goa/i,kuliner:/kuliner|makan|pasar/i,keluarga:/keluarga|zoo|taman/i,museum:/museum|seni|galeri/i};
   const score=d=>pref.interests.filter(k=>terms[k]?.test([d.name,d.category,d.description].join(' '))).length;
   const candidates=(state.destinations||[]).filter(d=>Number.isSafeInteger(Number(d.id))&&Number(d.id)>0&&d.name&&(!v.region||idestinationRegion(d)===v4Region(v.region))).slice().sort((a,b)=>score(b)-score(a));
   const chosen=new Set();for(const d of candidates){if(chosen.size>=Math.min(4,v.nights*2))break;const id=Number(d.id);if(chosen.has(id))continue;const idx=chosen.size;chosen.add(id);const date=endDate(v.date,Math.floor(idx/2)),startTime=idx%2?'11:30':'09:00',endTime=idx%2?'12:30':'10:30';const activity={type:'wisata',title:String(d.name).slice(0,130),date,startTime,endTime,region:idestinationRegion(d),notes:(score(d)>0?'Sesuai minat yang dipilih. ':'Pilihan dari katalog. ')+'Jam usulan; periksa jam buka penyedia.'};if(scope.includes('wisata'))activity.sourceItem={type:'wisata',destinationId:id,visitDate:date,quantity:v.people,tier:'base',plannedStartTime:startTime,plannedEndTime:endTime};else activity.notes+=' Hanya rencana; tidak masuk quote.';acts.push(activity);}
   if(pref.arrival)acts.unshift({type:'custom',title:('Tiba: '+pref.arrival).slice(0,130),date:v.date,startTime:'08:00',endTime:'08:30',notes:'Jam usulan; sesuaikan dengan kedatangan sebenarnya.'});
   planState.activities=acts;planState.title='Perjalanan Jogja';planState.startDate=v.date;planState.endDate=end;
  }
  integrated.rental.type=pref.vehicle;integrated.rental.category=pref.vehicle==='motor'?'matic':'all';integrated.rental.withDriver=false;
  jtInvalidateQuote();integratedRender();page('journey');
  // Scope is a preference, not a destructive mutation of existing activities.
  const first=['hotel','wisata','transport'].find(k=>scope.includes(k));
  if(first)document.querySelector('[data-ib-tab="'+first+'"]')?.click();
  const info=input('ibHint');if(info)info.textContent='Preferensi diterapkan. Layanan awal: '+scope.map(k=>({hotel:'Hotel',wisata:'Wisata',transport:'Transportasi'})[k]).join(', ')+'. Agenda yang sudah ada tetap dipertahankan; jam usulan dan ketersediaan perlu diperiksa. '+(scope.length?'Periksa pilihan sebelum quote.':'Simpan rencana saja tanpa booking.');
  input('integratedBuilder')?.scrollIntoView({block:'start'});
 }
 form.addEventListener('submit',e=>{e.preventDefault();const v=read();if(v)apply(v,selected())});
 form.querySelectorAll('[data-jt-single]').forEach(b=>b.addEventListener('click',()=>{const v=read();if(v)apply(v,[b.dataset.jtSingle],true)}));

 // Explicitly exclude a draft service from quote while keeping its schedule as a reminder.
 // The existing API already treats activities without sourceItem as personal agenda.
 // Undo is intentionally in-memory, only before save; no booking IDs/tokens are copied.
 const undo=new WeakMap();
 function exclude(a){undo.set(a,{sourceItem:{...a.sourceItem},date:a.date,startTime:a.startTime,endTime:a.endTime,notes:a.notes});delete a.sourceItem;a.notes=[a.notes,'Hanya pengingat; tidak termasuk quote atau pemesanan.'].filter(Boolean).join(' ')}
 const section=document.createElement('section');section.className='jt-partial-scope';
 section.setAttribute('aria-label','Cakupan pesanan itinerary');
 input('jtScopeAnchor').replaceChildren(section);
 const lock=()=>{
  if(jtDraftLocked())return true;
  if(!planState.id)return false;
  try{
   const manager=window.JTInteropI5Mounted?.manager;
   const old=manager?.get('plan:'+planState.id);
   return ['PREPARED','IN_FLIGHT','UNKNOWN','AWAITING_CONFIRMATION','CONFIRMED','PARTIAL'].includes(old?.state);
  }catch{return true}
 };
 function refreshScope(){
  const activities=planState.activities,blocked=lock();
  section.replaceChildren();
  const title=document.createElement('h4');title.textContent='Yang ingin dipesan lewat kami';section.append(title);
  const note=document.createElement('p');note.className='help-text';note.textContent='Ubah layanan draft menjadi pengingat tanpa harga, tanpa menghapus jadwal. Urungkan sebelum menyimpan. Reservasi yang sudah terkonfirmasi tidak dapat diubah.';section.append(note);
  const draft=activities.filter(a=>a.sourceItem&&!a.orderId);
  const reminders=activities.filter(a=>!a.sourceItem&&undo.has(a));
  if(!draft.length&&!reminders.length){const p=document.createElement('p');p.textContent='Tidak ada layanan draft yang bisa dipilih. Anda dapat menyimpan agenda tanpa booking.';section.append(p);return}
  for(const a of [...draft,...reminders]){
   const row=document.createElement('div');row.className='jt-scope-row';
   const label=document.createElement('span');label.textContent=a.title+' · '+(a.sourceItem?'Masuk quote':'Hanya rencana');
   const b=document.createElement('button');b.type='button';b.className='outlinewide';b.disabled=blocked||!!TripState.quoting||!!TripState.legacyPending;
   b.textContent=a.sourceItem?'Jadikan pengingat':'Urungkan';
   b.addEventListener('click',async()=>{
    if(lock()||TripState.quoting||TripState.legacyPending||!planState.activities.includes(a)||a.orderId)return;
    if(a.sourceItem){
     if(!await jtConfirmDialog('Keluarkan '+a.title+' dari quote? Jadwal tetap tersimpan sebagai pengingat, tanpa reservasi.'))return;
     if(lock()||TripState.quoting||TripState.legacyPending||!planState.activities.includes(a)||a.orderId||!a.sourceItem)return;
     const kind=a.sourceItem.type;exclude(a);if(!planState.activities.some(x=>x.sourceItem?.type===kind&&!x.orderId)){const node=form.querySelector('input[name=scope][value="'+kind+'"]');if(node)node.checked=false;syncPrefs()}
    }else{
     const saved=undo.get(a);if(!saved)return;
     if(saved.date!==a.date||saved.startTime!==a.startTime||saved.endTime!==a.endTime){toast('Jadwal berubah. Pilih ulang layanan dari katalog agar tanggal sesuai.');return}
     a.sourceItem=saved.sourceItem;a.notes=saved.notes;undo.delete(a);window.JTPhase2IncludeScope(a.sourceItem.type);
    }
    jtTimelineRefresh();refreshScope();
   });
   row.append(label,b);section.append(row);
  }
 }
 const oldRender=integratedRender;
 integratedRender=function(){const result=oldRender.apply(this,arguments);refreshScope();return result};
 const quoteButton=input('ibQuote'),oldQuote=quoteButton.onclick;
 quoteButton.onclick=async function(){const result=oldQuote.apply(this,arguments);refreshScope();try{return await result}finally{refreshScope()}};
 refreshScope();
})();
