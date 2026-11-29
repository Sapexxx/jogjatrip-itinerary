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
})();
