'use strict';
(function(root){
 const el=id=>document.getElementById(id),themes={budaya:/budaya|sejarah|candi|keraton|heritage/i,alam:/alam|gunung|bukit|hutan|air|goa/i,pantai:/pantai|beach/i,kuliner:/kuliner|makan|pasar/i,keluarga:/keluarga|taman|zoo/i,museum:/museum|seni|galeri/i};
 let slots=[],history=[],quote=null,quoteAt=0,version=0,busy=false,origin=null;
 const validPrice=x=>Number.isSafeInteger(Number(x))&&x!==null&&x!==undefined&&x!==''&&Number(x)>=0;
 const sorted=(a,b)=>a.estimate-b.estimate||a.key.localeCompare(b.key);
 const service=(type,title,item,estimate,reason)=>({key:JSON.stringify(item),type,title,item,estimate,reason});
 function generate(c,catalog){
  const date=c.date,end=endDate(date,c.nights),regionOk=x=>!c.region||[x.region,x.city,x.area].some(v=>String(v||'').toLowerCase()===c.region.toLowerCase());
  const hotel=[];
  for(const h of catalog.hotels.filter(regionOk)){const id=String(h.hotelId||h.id||'');if(!id)continue;for(const r of catalog.rooms.filter(r=>String(r.hotelId||r.hotel_id)===id)){const rid=String(r.roomId||r.id||''),price=r.pricePerNight??r.price_per_night;if(!rid||!validPrice(price)||Number(r.capacity)<c.people||!Number.isFinite(Number(r.capacity)))continue;hotel.push(service('hotel',h.name+' · '+(r.roomType||r.type||'Kamar'),{type:'hotel',hotelId:id,roomId:rid,checkIn:date,checkOut:end,guests:c.people,plannedStartTime:'14:00',plannedEndTime:'15:00'},Number(price)*c.nights,'Kamar sesuai kapasitas dan wilayah pilihan.'))}}
  const visit=catalog.destinations.filter(d=>regionOk(d)&&Number.isSafeInteger(Number(d.id))&&Number(d.id)>0&&d.name&&validPrice(d.price)&&(!c.theme||themes[c.theme]?.test([d.name,d.category,d.description].join(' ')))).map(d=>service('wisata',d.name,{type:'wisata',destinationId:Number(d.id),visitDate:date,quantity:c.people,tier:'base',plannedStartTime:'09:00',plannedEndTime:'10:00'},Number(d.price)*c.people,'Destinasi sesuai tema dan wilayah.'));
  const rental=c.vehicle==='none'?[]:catalog.vehicles.filter(v=>v.available===true&&Number(v.unitsAvailable)>0&&v.startDate===date&&v.endDate===end&&v.type===(c.vehicle==='motor'?'motor':'mobil')&&v.withDriver===(c.vehicle==='driver')&&validPrice(v.totalPrice)).map(v=>service('transport',v.name,{type:'transport',vehicleId:String(v.id),startDate:date,endDate:end,withDriver:v.withDriver,plannedStartTime:'10:00',plannedEndTime:'11:00'},Number(v.totalPrice),'Kendaraan sesuai tipe dan tanggal yang diperiksa.'));
  const pools=[hotel,visit,rental].map(a=>a.sort(sorted)).filter(a=>a.length);
  return pools.map(pool=>({pool,index:c.tier==='premium'?pool.length-1:c.tier==='standar'?Math.floor((pool.length-1)/2):0}));
 }
 // Open the exact catalog-derived dynamic recipe without replacing the itinerary.
 function openCandidate(p){
  if(!p||p.travelers!==guests()||!Number.isInteger(p.nights)||p.nights<1||p.nights>6)return false;
  const start=tripDate(),end=endDate(start,p.nights),entries=[];
  if(p.hotel){const h=p.hotel.hotel,r=p.hotel.roomInfo.room,price=p.hotel.roomInfo.price,id=String(h.hotelId||h.id||''),rid=String(r.roomId||r.id||'');
   if(!id||!rid||!validPrice(price)||Number(r.capacity)<guests())return false;
   entries.push(service('hotel',h.name,{type:'hotel',hotelId:id,roomId:rid,checkIn:start,checkOut:end,guests:guests(),plannedStartTime:'14:00',plannedEndTime:'15:00'},Number(price)*p.nights,'Hotel dari resep paket.'));
  }
  const days=new Map();
  for(const [i,d] of p.visits.entries()){
   if(!Number.isSafeInteger(Number(d.id))||Number(d.id)<1||!validPrice(d.price??d.priceFrom))return false;
   const offset=Math.min(p.nights-1,Math.floor(i*p.nights/Math.max(1,p.visits.length))),date=endDate(start,offset),n=days.get(date)||0;
   if(n>=5)return false;days.set(date,n+1);
   const hour=[9,10,11,12,13][n],time=h=>String(h).padStart(2,'0')+':00';
   entries.push(service('wisata',d.name,{type:'wisata',destinationId:Number(d.id),visitDate:date,quantity:guests(),tier:'base',plannedStartTime:time(hour),plannedEndTime:time(hour+1)},Number(d.price??d.priceFrom)*guests(),'Wisata dari resep paket.'));
  }
  if(new Set(entries.map(x=>x.type)).size<2||entries.length>12)return false;
  invalidate();history=[];slots=entries.map(x=>({pool:[x],index:0}));
  el('jtBuildNights').value=String(p.nights);el('jtBuildRegion').value=p.regions.length===1?p.regions[0]:'';
  el('jtBuildTheme').value='';el('jtBuildTier').value='standar';el('jtBuildVehicle').value='none';origin=JSON.stringify(criteria());
  page('buildPackage');el('jtBuildNotice').textContent='Resep '+p.name+' dimuat dari katalog. Periksa harga dan stok; belum ada reservasi.';render();return true;
 }
 function selected(){return slots.map(s=>s.pool[s.index])}
 function currentQuote(){const age=Date.now()-quoteAt;return quoteAt>0&&age>=0&&age<300000&&origin===JSON.stringify(criteria())?quote:null}
 function criteria(){return {date:tripDate(),people:guests(),region:el('jtBuildRegion').value,theme:el('jtBuildTheme').value,nights:Number(el('jtBuildNights').value),tier:el('jtBuildTier').value,vehicle:el('jtBuildVehicle').value}}
 function invalidate(){version++;quote=null;quoteAt=0;el('jtBuildCheckout').disabled=true}
 function render(){const entries=selected(),count=new Set(entries.map(x=>x.type)).size,valid=count>=2;el('jtBuildSlots').replaceChildren();for(const [i,s] of slots.entries()){const x=s.pool[s.index],a=document.createElement('article'),h=document.createElement('h3');h.textContent=x.title;const p=document.createElement('p');p.textContent=x.reason+' · '+money(x.estimate)+' (estimasi)';const label=document.createElement('label');label.textContent='Tukar '+x.type;const select=document.createElement('select');for(const [j,item] of s.pool.entries())select.add(new Option(item.title+' · '+money(item.estimate),String(j)));select.value=String(s.index);select.onchange=()=>{history.push(slots.map(v=>({...v})));s.index=Number(select.value);invalidate();render()};label.append(select);const remove=document.createElement('button');remove.type='button';remove.className='btn-secondary';remove.textContent='Hapus slot';remove.onclick=()=>{history.push(slots.map(v=>({...v})));slots.splice(i,1);invalidate();render()};a.append(h,p,label,remove);el('jtBuildSlots').append(a)}
  el('jtBuildUndo').disabled=!history.length;el('jtBuildQuote').disabled=!valid||busy;el('jtBuildDraft').disabled=!valid;el('jtBuildCheckout').disabled=!currentQuote()?.available;
  el('jtBuildSummary').innerHTML=entries.map(x=>'<div class="price-row"><span>'+escapeHTML(x.title)+'</span><strong>'+money(x.estimate)+'</strong></div>').join('')+'<div class="price-row"><span>Diskon bundling</span><strong>'+(quote?'- '+money(quote.pricing.bundleDiscount):'Periksa harga server')+'</strong></div><div class="price-row total"><span>'+(quote?'Total dari server':'Estimasi katalog')+'</span><strong>'+money(quote?quote.pricing.total:entries.reduce((n,x)=>n+x.estimate,0))+'</strong></div>'+(!valid?'<p>Minimal dua jenis layanan. Untuk satu layanan, gunakan katalog Hotel atau Kendaraan.</p>':'')+(quote&&!quote.available?'<p>Setidaknya satu komponen belum tersedia.</p>':'')+'<p class="help-text">Belum ditahan · bukan reservasi.</p>';
 }
 async function build(){const c=criteria();invalidate();const ticket=version;slots=[];history=[];busy=true;render();el('jtBuildGenerate').disabled=true;el('jtBuildNotice').textContent='Memeriksa katalog untuk usulan…';
 try{let vehicles=[];if(c.vehicle!=='none'){const params=new URLSearchParams({startDate:c.date,endDate:endDate(c.date,c.nights),type:c.vehicle==='motor'?'motor':'mobil',withDriver:String(c.vehicle==='driver'),category:'all'});const v=await request('/api/catalog/vehicles?'+params);if(v.provider!=='transport'||!Array.isArray(v.items))throw Error('Katalog kendaraan belum valid');vehicles=v.items}
  if(ticket!==version)return;slots=generate(c,{hotels:state.hotels,rooms:state.rooms,destinations:state.destinations,vehicles});origin=JSON.stringify(c);el('jtBuildNotice').textContent=slots.length>=2?'Usulan deterministik dari katalog yang dimuat. Periksa harga sebelum checkout.':'Belum ada minimal dua jenis layanan yang sesuai. Ubah filter.'}
 catch(e){if(ticket===version)el('jtBuildNotice').textContent=e.message}finally{busy=false;el('jtBuildGenerate').disabled=false;render()}}
 async function check(){if(busy||origin!==JSON.stringify(criteria())||selected().length<2)return;invalidate();const ticket=version;busy=true;render();try{const q=await request('/api/packages/custom/quote',{method:'POST',body:JSON.stringify({items:selected().map(x=>x.item)})});if(ticket===version&&q.packageId==='custom'&&Array.isArray(q.items)&&Number.isSafeInteger(q.pricing?.total)&&q.pricing.total>=0){quote=q;quoteAt=Date.now();el('jtBuildNotice').textContent=q.available?'Harga server diperiksa; stok belum ditahan.':'Komponen tidak tersedia.'}}catch(e){if(ticket===version)el('jtBuildNotice').textContent=e.message}finally{busy=false;render()}}
 async function draft(){if(jtDraftLocked()||TripState.legacyPending||state.cart.length||planState.activities.some(a=>a.orderId)||selected().length<2||origin!==JSON.stringify(criteria()))return;const ticket=version;if((planState.id||planState.activities.length)&&!await root.JTUXDialog.confirm('Ganti tampilan draft itinerary dengan paket ini? Rencana lama harus sudah disimpan.'))return;if(ticket!==version||jtDraftLocked()||TripState.legacyPending||state.cart.length||planState.activities.some(a=>a.orderId))return;const c=criteria();Object.assign(planState,{id:null,accessToken:null,title:'Paket fleksibel Jogja',startDate:c.date,endDate:endDate(c.date,c.nights),activities:selected().map(x=>jtActivityFromSelection(x.item,x.title))});localStorage.removeItem('jt_plan_auth');for(const x of selected())root.JTPhase2IncludeScope?.(x.type);jtTimelineRefresh();page('journey')}
 function reset(){invalidate();slots=[];history=[];origin=null;render()}
 function open(){el('jtBuildPref').textContent=jtFormatDate(tripDate())+' · '+guests()+' wisatawan dari preferensi A1.';if(origin&&origin!==JSON.stringify(criteria()))reset();render()}
 for(const id of ['jtBuildRegion','jtBuildTheme','jtBuildNights','jtBuildTier','jtBuildVehicle','jtPrefStart','jtPrefPeople'])el(id).addEventListener('change',reset);
 el('jtBuildGenerate').onclick=build;el('jtBuildQuote').onclick=check;el('jtBuildUndo').onclick=()=>{if(history.length){slots=history.pop();invalidate();render()}};el('jtBuildDraft').onclick=draft;el('jtBuildCheckout').onclick=()=>{const q=currentQuote();if(!q?.available){el('jtBuildNotice').textContent='Harga kedaluwarsa atau pilihan berubah. Periksa kembali.';el('jtBuildCheckout').disabled=true;return}root.JTPhase3Checkout?.openCustom(q)};
 root.JTPhase3Package=Object.freeze({open,openCandidate,quote:currentQuote,generate});
 root.setInterval(()=>{if(quote&&!currentQuote()){invalidate();render();el('jtBuildNotice').textContent='Harga kedaluwarsa atau pilihan berubah. Periksa kembali; stok belum ditahan.'}},1000);
})(window);
