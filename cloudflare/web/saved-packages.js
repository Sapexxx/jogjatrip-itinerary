'use strict';
/* Independent saved package references reuse the existing owner-authenticated
 * itinerary store. No quote/payment/booking token, provider credential or guest data.
 * A saved draft never authorizes checkout; event hints never assert availability. */
(function(root){
 const storageKey='jt_saved_package_refs_v1', max=10;
 const panels=['jtSavedTemplatePackages','jtSavedCustomPackages','jtSavedJourneyPackages'];
 const buttons=['jtSaveTemplatePackage','jtSaveCustomPackage'];
 const el=id=>document.getElementById(id);
 let enabled=false,busy=false,refreshing=false,generation=0;
 const states=new Map(),reviews=new Map();let reviewing=false;
 function read(){try{const refs=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(refs)?refs.filter(x=>x&&typeof x.id==='string'&&/^PL-[A-Za-z0-9_-]+$/.test(x.id)&&typeof x.token==='string'&&x.token.length>=16&&typeof x.title==='string').slice(0,max):[]}catch{return []}}
 function write(refs){localStorage.setItem(storageKey,JSON.stringify(refs));}
 function draftFromQuote(q,title){
  if(!q?.available||!Array.isArray(q.items))throw Error('Periksa harga dan ketersediaan paket terlebih dahulu.');
  const rows=q.items.filter(x=>!x.native&&['hotel','wisata','transport'].includes(x.item?.type));
  if(!rows.length||rows.length>9||rows.length!==q.items.filter(x=>!x.native).length||rows.some(x=>x.available!==true))throw Error('Pilihan paket belum lengkap atau melebihi 9 layanan.');
  for(const k of ['hotel','transport'])if(rows.filter(x=>x.item.type===k).length>3)throw Error('Maksimal tiga baris '+k+'.');
  const activities=rows.map(x=>jtActivityFromSelection(x.item,x.title||x.componentId||x.item.type));
  const end=activities.map(a=>a.sourceItem.type==='hotel'?a.sourceItem.checkOut:a.sourceItem.type==='transport'?a.sourceItem.endDate:a.date).sort().at(-1);
  return {title:String(title||'Paket tersimpan').slice(0,100),startDate:activities.map(a=>a.date).sort()[0],endDate:end,activities};
 }
 function render(){
  const refs=read();
  for(const id of panels){
   const panel=el(id);if(!panel)continue;panel.hidden=!enabled;if(!enabled){panel.replaceChildren();continue}
   const heading=document.createElement('h3');heading.textContent='Pilihan Saya · Paket tersimpan';
   const nodes=[heading];
   if(!refs.length){const p=document.createElement('p');p.textContent='Belum ada paket tersimpan.';nodes.push(p)}
   for(const ref of refs){
    const row=document.createElement('article'),name=document.createElement('strong'),status=document.createElement('p'),remove=document.createElement('button');
    name.textContent=ref.title;status.textContent=states.get(ref.id)||'Belum diperiksa; cek harga dan stok sebelum checkout.';
    status.setAttribute('role','status');const review=document.createElement('button');review.type='button';review.className='btn-secondary';review.textContent='Buka dan cek harga terbaru';review.disabled=busy||reviewing;review.onclick=()=>void reviewSaved(ref);remove.type='button';remove.className='btn-secondary';remove.textContent='Hapus dari daftar';
    remove.onclick=()=>{try{write(read().filter(r=>r.id!==ref.id));states.delete(ref.id);reviews.delete(ref.id);generation++;render()}catch{toast('Daftar lokal tidak dapat diperbarui.')}};
    row.append(name,status,review,remove);const reviewed=reviews.get(ref.id);if(reviewed){const title=document.createElement('h4');title.textContent='Rincian harga pemeriksaan terakhir (bukan HOLD)';row.append(title);for(const line of reviewed.quote.items){const a=reviewed.itinerary.activities.find(a=>a.id===line.activityId),p=document.createElement('p');p.textContent=(a?.date||'')+' · '+line.title+' · '+(line.available&&Number.isSafeInteger(line.amount)?money(line.amount):'Belum tersedia / belum terverifikasi');row.append(p)}const total=document.createElement('p');total.textContent=reviewed.quote.available?'Total pemeriksaan '+money(reviewed.quote.total):'Total belum terverifikasi karena ada layanan yang tidak tersedia.';row.append(total);const reopen=document.createElement('button');reopen.type='button';reopen.className='btn-secondary';reopen.textContent='Buka di Itinerary';reopen.disabled=busy||reviewing;reopen.onclick=()=>void reopenSaved(ref,reviewed);row.append(reopen)}nodes.push(row);
   }
   const foot=document.createElement('small');foot.textContent='Rencana saja, bukan reservasi. Periksa ulang harga dan stok di penyedia; menghapus daftar tidak membatalkan pesanan.';nodes.push(foot);panel.replaceChildren(...nodes);
  }
  for(const id of buttons){const b=el(id);if(b){b.hidden=!enabled;b.disabled=busy||refs.length>=max}}
 }
 async function refresh(){
  if(!enabled||refreshing||document.visibilityState!=='visible')return;
  refreshing=true;const ticket=generation;
  try{await Promise.all(read().map(async ref=>{
   let message='Status belum dapat diperiksa. Periksa harga dan stok langsung.';
   try{const r=await fetch('/api/interop/itineraries/'+encodeURIComponent(ref.id)+'/event-hint',{headers:{'X-Plan-Token':ref.token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('unavailable');const hint=await r.json();
    if(!/^[a-f0-9]{64}$/.test(hint.fingerprint)||typeof hint.needsRecheck!=='boolean')throw Error('invalid');
    message=hint.needsRecheck?'Perlu cek ulang: ada perubahan provider sejak paket disimpan.':'Tidak ada perubahan relevan sejak disimpan; stok tetap harus diperiksa.';
   }catch{}
   if(enabled&&ticket===generation){states.set(ref.id,message);if(message.startsWith('Perlu cek ulang'))reviews.delete(ref.id);}
  }));}finally{refreshing=false;if(enabled)render()}
 }
 async function reviewSaved(ref){
  if(!enabled||busy||reviewing)return;reviewing=true;const ticket=generation;reviews.delete(ref.id);states.set(ref.id,'Memeriksa ulang harga dan stok…');render();
  try{const r=await fetch('/api/itineraries/'+encodeURIComponent(ref.id)+'/saved-review',{method:'POST',headers:{'X-Plan-Token':ref.token,'Content-Type':'application/json'},body:'{}',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(120000)});
   if(!r.ok)throw Error('review unavailable');const data=await r.json(),p=data.itinerary,q=data.quote;
   if(p?.id!==ref.id||!Array.isArray(p.activities)||p.activities.some(a=>a.orderId)||q?.itineraryId!==ref.id||!Array.isArray(q.items)||typeof q.available!=='boolean'||!Number.isSafeInteger(q.total)||q.total<0||q.items.some(x=>!p.activities.some(a=>a.id===x.activityId)||x.available===true&&(!Number.isSafeInteger(x.amount)||x.amount<0)))throw Error('invalid review');
   if(enabled&&ticket===generation&&read().some(x=>x.id===ref.id&&x.token===ref.token)){reviews.set(ref.id,data);states.set(ref.id,q.available?'Harga terbaru diperiksa. Stok belum ditahan.':'Ada layanan yang tidak tersedia atau belum dapat diverifikasi.')}
  }catch{if(ticket===generation)states.set(ref.id,'Rencana atau harga belum dapat diperiksa. Jika ada pesanan, buka Pesanan Saya.')}
  finally{reviewing=false;render()}
 }
 async function reopenSaved(ref,data){
  if(!enabled||busy||reviewing||reviews.get(ref.id)!==data||!read().some(x=>x.id===ref.id&&x.token===ref.token))return;
  reviewing=true;render();try{if(!await jtOpenReviewedSavedPlan(data.itinerary,ref.token))toast('Rencana tidak diganti; periksa status rencana aktif.')}catch{toast('Rencana belum dapat dibuka.')}finally{reviewing=false;render()}
 }
 async function save(kind){
  if(!enabled||busy||read().length>=max)return;
  busy=true;render();
  try{
   const q=kind==='template'?(pkgState.quote&&Date.now()-pkgState.quoteAt>=0&&Date.now()-pkgState.quoteAt<300000?pkgState.quote:null):root.JTPhase3Package?.quote();
   const title=kind==='template'?pkgState.selected?.name:'Paket fleksibel Jogja';
   const draft=draftFromQuote(q,title);
   const r=await request('/api/itineraries',{method:'POST',body:JSON.stringify(draft)});
   if(!r?.itinerary?.id||typeof r.accessToken!=='string')throw Error('Paket belum dapat disimpan.');
   write([{id:r.itinerary.id,token:r.accessToken,title:draft.title},...read()].slice(0,max));
   states.set(r.itinerary.id,'Tersimpan; periksa harga dan stok sebelum checkout.');generation++;toast('Paket disimpan sebagai pilihan, belum ada reservasi.');
  }catch(e){toast(e.message||'Paket belum dapat disimpan.')}finally{busy=false;render();void refresh()}
 }
 el(buttons[0])?.addEventListener('click',()=>void save('template'));
 el(buttons[1])?.addEventListener('click',()=>void save('custom'));
 root.setInterval(()=>void refresh(),60000);
 document.addEventListener('visibilitychange',()=>void refresh());
 root.JTSavedPackages=Object.freeze({setEnabled(value){enabled=value===true;generation++;if(!enabled)reviews.clear();render();if(enabled)void refresh()}});
})(window);
