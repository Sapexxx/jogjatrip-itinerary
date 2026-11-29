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
 function apply(v,scope){
  if(!scope.length){hint.textContent='Pilih setidaknya satu layanan.';return}
  input('tripDate').value=v.date;input('nights').value=String(v.nights);
  // The legacy home selector supports only 1–4 guests; the builder supports 1–20.
  if(v.people<=4)input('guests').value=String(v.people);
  input('ibDate').value=v.date;input('ibNights').value=String(v.nights);
  input('ibPeople').value=String(v.people);input('ibBudget').value=String(v.budget);
  for(const [kind,id] of [['hotel','v4UseHotel'],['wisata','v4UseWisata'],['transport','v4UseTransport']]){
   const node=input(id);if(node)node.checked=scope.includes(kind);
  }
  for(const id of ['guests','nights','ibPeople','ibNights'])window.JTUXControls?.sync(id);
  integrated.quote=null;integratedResetRental(v.date,endDate(v.date,v.nights));
  integratedRender();page('journey');
  // Scope is a preference, not a destructive mutation of existing activities.
  const first=['hotel','wisata','transport'].find(k=>scope.includes(k));
  document.querySelector('[data-ib-tab="'+first+'"]')?.click();
  const info=input('ibHint');if(info)info.textContent='Preferensi diterapkan. Layanan awal: '+scope.map(k=>({hotel:'Hotel',wisata:'Wisata',transport:'Transportasi'})[k]).join(', ')+'. Agenda yang sudah ada tetap dipertahankan; periksa pilihan sebelum quote.';
  input('integratedBuilder')?.scrollIntoView({block:'start'});
 }
 form.addEventListener('submit',e=>{e.preventDefault();const v=read();if(v)apply(v,selected())});
 form.querySelectorAll('[data-jt-single]').forEach(b=>b.addEventListener('click',()=>{const v=read();if(v)apply(v,[b.dataset.jtSingle])}));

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
