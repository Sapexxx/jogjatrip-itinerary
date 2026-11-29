'use strict';
// Live preference entry: forwards existing supported fields; never calls booking.
(function(){
 const form=document.getElementById('jtLivePrefForm');if(!form)return;
 const input=id=>document.getElementById(id);
 const start=input('jtPrefStart'),hint=input('jtPrefHint');
 start.min=dateStr(new Date());start.value=tripDate();
 function read(){
  if(!form.reportValidity())return null;
  const values={date:start.value,nights:Number(input('jtPrefNights').value),people:Number(input('jtPrefPeople').value),budget:Number(input('jtPrefBudget').value)};
  if(!values.date||values.date<start.min||![1,2,4,6].includes(values.nights)||!Number.isInteger(values.people)||values.people<1||values.people>20||!Number.isFinite(values.budget)||values.budget<0){hint.textContent='Periksa tanggal, durasi, jumlah wisatawan dan anggaran.';return null}
  return values;
 }
 function selected(){return Array.from(form.querySelectorAll('input[name="scope"]:checked')).map(x=>x.value)}
 function preferences(){return {interests:Array.from(form.querySelectorAll('input[name="interest"]:checked')).map(x=>x.value),ownHotel:input('jtPrefOwnHotel').value.trim(),arrival:input('jtPrefArrival').value.trim(),vehicle:input('jtPrefVehicle').value};}
 function syncPrefs(){const scope=selected();input('jtPrefOwnHotelWrap').hidden=scope.includes('hotel');input('jtPrefVehicleHeading').textContent=scope.includes('transport')?'Kendaraan yang dipesan':'Moda perjalanan sendiri';input('jtPrefBudgetNote').textContent='Anggaran '+money(Number(input('jtPrefBudget').value)||0)+' hanya untuk layanan yang dipesan.';}
 form.addEventListener('change',syncPrefs);input('jtPrefBudget').addEventListener('input',syncPrefs);syncPrefs();
 function apply(v,scope,single=false){
  const pref=preferences();
  input('tripDate').value=v.date;input('nights').value=String(v.nights);
  input('guests').value=String(v.people);
  input('ibDate').value=v.date;input('ibNights').value=String(v.nights);
  input('ibPeople').value=String(v.people);input('ibBudget').value=String(v.budget);
  for(const [kind,id] of [['hotel','v4UseHotel'],['wisata','v4UseWisata'],['transport','v4UseTransport']]){
   const node=input(id);if(node)node.checked=scope.includes(kind);
  }
  for(const id of ['guests','nights','ibPeople','ibNights'])window.JTUXControls?.sync(id);
  integrated.quote=null;integratedResetRental(v.date,endDate(v.date,v.nights));
  if(single){page('explore');if(scope[0]==='transport'){input('exploreRentStart').value=v.date;input('exploreRentEnd').value=endDate(v.date,v.nights);input('exploreRentType').value=pref.vehicle;input('exploreRentDriver').value='false';input('exploreRentCategory').value=pref.vehicle==='motor'?'matic':'all';for(const id of ['exploreRentStart','exploreRentEnd','exploreRentType','exploreRentDriver','exploreRentCategory'])window.JTUXControls?.sync(id);invalidateExploreRental();}selectCatalogTab(scope[0]);document.querySelector('#explore .section-top')?.scrollIntoView({block:'start'});return;}
  // Draft recommendation uses catalog identifiers only. Existing saved/edited plans are never overwritten.
  if(!planState.id&&!planState.activities.length){
   const acts=[],end=endDate(v.date,v.nights);
   const roomList=(state.rooms||[]).filter(r=>Number(r.capacity)>=v.people&&Number(r.pricePerNight||r.price_per_night)>0).sort((a,b)=>Number(a.pricePerNight||a.price_per_night)-Number(b.pricePerNight||b.price_per_night));
   if(scope.includes('hotel')){for(const room of roomList){const hotel=(state.hotels||[]).find(h=>String(h.hotelId||h.id)===String(room.hotelId||room.hotel_id));if(!hotel||!(room.roomId||room.id))continue;acts.push({type:'hotel',title:'Check-in '+String(hotel.name||'Hotel').slice(0,100),date:v.date,startTime:'14:00',endTime:'15:00',region:ihotelRegion(hotel),notes:'Usulan kamar sesuai kapasitas dan harga katalog; cek stok dan jam check-in.',sourceItem:{type:'hotel',hotelId:String(hotel.hotelId||hotel.id),roomId:String(room.roomId||room.id),checkIn:v.date,checkOut:end,guests:v.people,plannedStartTime:'14:00',plannedEndTime:'15:00'}});break}}
   else if(pref.ownHotel)acts.push({type:'custom',title:('Penginapan sendiri: '+pref.ownHotel).slice(0,130),date:v.date,startTime:'14:00',endTime:'15:00',notes:'Hanya rencana; tidak masuk quote.'});
   const terms={budaya:/sejarah|budaya|keraton|candi|heritage/i,alam:/alam|pantai|gunung|bukit|air|goa/i,kuliner:/kuliner|makan|pasar/i,keluarga:/keluarga|zoo|taman/i,museum:/museum|seni|galeri/i};
   const score=d=>pref.interests.filter(k=>terms[k]?.test([d.name,d.category,d.description].join(' '))).length;
   const candidates=(state.destinations||[]).filter(d=>Number.isSafeInteger(Number(d.id))&&Number(d.id)>0&&d.name).slice().sort((a,b)=>score(b)-score(a));
   const chosen=new Set();for(const d of candidates){if(chosen.size>=Math.min(4,v.nights*2))break;const id=Number(d.id);if(chosen.has(id))continue;const idx=chosen.size;chosen.add(id);const date=endDate(v.date,Math.floor(idx/2)),startTime=idx%2?'11:30':'09:00',endTime=idx%2?'12:30':'10:30';const activity={type:'wisata',title:String(d.name).slice(0,130),date,startTime,endTime,region:idestinationRegion(d),notes:(score(d)>0?'Sesuai minat yang dipilih. ':'Pilihan dari katalog. ')+'Jam usulan; periksa jam buka penyedia.'};if(scope.includes('wisata'))activity.sourceItem={type:'wisata',destinationId:id,visitDate:date,quantity:v.people,tier:'base',plannedStartTime:startTime,plannedEndTime:endTime};else activity.notes+=' Hanya rencana; tidak masuk quote.';acts.push(activity);}
   if(pref.arrival)acts.unshift({type:'custom',title:('Tiba: '+pref.arrival).slice(0,130),date:v.date,startTime:'08:00',endTime:'08:30',notes:'Jam usulan; sesuaikan dengan kedatangan sebenarnya.'});
   planState.activities=acts;input('planTitle').value='Perjalanan Jogja';input('planStart').value=v.date;input('planEnd').value=end;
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
 const section=document.createElement('section');section.className='jt-partial-scope';
 section.setAttribute('aria-label','Cakupan pesanan itinerary');
 input('ibSelected').before(section);
 const lock=()=>{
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
   const b=document.createElement('button');b.type='button';b.className='outlinewide';b.disabled=blocked||input('ibQuote').disabled;
   b.textContent=a.sourceItem?'Jadikan pengingat':'Urungkan';
   b.addEventListener('click',async()=>{
    if(lock()||input('ibQuote').disabled||!planState.activities.includes(a)||a.orderId)return;
    if(a.sourceItem){
     if(!await jtConfirmDialog('Keluarkan '+a.title+' dari quote? Jadwal tetap tersimpan sebagai pengingat, tanpa reservasi.'))return;
     if(lock()||input('ibQuote').disabled||!planState.activities.includes(a)||a.orderId||!a.sourceItem)return;
     undo.set(a,{sourceItem:{...a.sourceItem},date:a.date,startTime:a.startTime,endTime:a.endTime,notes:a.notes});
     delete a.sourceItem;a.notes=[a.notes,'Hanya pengingat; tidak termasuk quote atau pemesanan.'].filter(Boolean).join(' ');
    }else{
     const saved=undo.get(a);if(!saved)return;
     if(saved.date!==a.date||saved.startTime!==a.startTime||saved.endTime!==a.endTime){toast('Jadwal berubah. Pilih ulang layanan dari katalog agar tanggal sesuai.');return}
     a.sourceItem=saved.sourceItem;a.notes=saved.notes;undo.delete(a);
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
