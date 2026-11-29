'use strict';
(function(root){
 const el=id=>document.getElementById(id),chosen=new Set();
 const amount=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
 const facilities=h=>Array.isArray(h?.facilities)?h.facilities.filter(x=>typeof x==='string'):Array.isArray(h?.amenities)?h.amenities.filter(x=>typeof x==='string'):[];
 function criteria(){return {region:el('jtHotelRegion').value,max:amount(el('jtHotelMax').value),capacity:amount(el('jtHotelCapacity').value)||1,facility:el('jtHotelFacility').value}}
 function hotelRooms(id){return state.rooms.filter(r=>String(r.hotelId||r.hotel_id)===String(id))}
 function roomMatches(r,c){const price=amount(r.pricePerNight??r.price_per_night),cap=amount(r.capacity);return price!==null&&price>=0&&(c.max===null||price<=c.max)&&cap!==null&&cap>=c.capacity}
 function hotelMatches(x,c){return (!c.region||[x.data.city,x.data.region,x.data.area].some(v=>String(v||'').toLowerCase()===c.region.toLowerCase()))&&(!c.facility||facilities(x.data).includes(c.facility))&&hotelRooms(x.id).some(r=>roomMatches(r,c))}
 function roomAllowed(r){return state.tab!=='hotel'||roomMatches(r,criteria())}
 function filter(items,tab){
  el('jtHotelFilters').hidden=tab!=='hotel';if(tab!=='hotel')chosen.clear();
  if(tab==='hotel'){
   const select=el('jtHotelFacility'),old=select.value,opts=[...new Set(state.hotels.flatMap(facilities))].sort();
   select.replaceChildren(new Option('Semua fasilitas',''),...opts.map(x=>new Option(x,x)));select.value=opts.includes(old)?old:'';
   const c=criteria();const out=items.filter(x=>hotelMatches(x,c)).map(x=>({...x,price:Math.min(...hotelRooms(x.id).filter(r=>roomMatches(r,c)).map(r=>Number(r.pricePerNight??r.price_per_night)))}));
   el('jtHotelCount').textContent=out.length+' hotel cocok'+(!out.length?'. Coba naikkan anggaran atau reset filter.':' · harga katalog, stok per tanggal belum diverifikasi.');return out;
  }
  if(tab==='transport'){const max=amount(el('jtRentalMax').value),seats=amount(el('jtRentalSeats').value);return items.filter(x=>(max===null||amount(x.data.totalPrice)!==null&&Number(x.data.totalPrice)<=max)&&(seats===null||amount(x.data.seats)!==null&&Number(x.data.seats)>=seats))}
  return items;
 }
 function rentalPolicy(v){const dep=amount(v.depositAmount??v.deposit);return 'Deposit: '+(dep===null||dep<0?'belum tersedia dari API':money(dep))+' · SIM: '+(typeof v.licenseRequirement==='string'?v.licenseRequirement:'konfirmasi persyaratan ke JogjaTrans')}
 function decorate(items,tab){
  const panel=el('jtHotelCompare');if(tab!=='hotel'){panel.hidden=true}
  if(tab==='hotel'){const ids=new Set(items.map(x=>x.id));for(const id of chosen)if(!ids.has(id))chosen.delete(id)}
  document.querySelectorAll('#catalog [data-view]').forEach(b=>{
   const x=items[Number(b.dataset.view)];if(!x)return;
   if(tab==='hotel'){const label=document.createElement('label');label.className='jt-compare-check';const check=document.createElement('input');check.type='checkbox';check.checked=chosen.has(x.id);check.setAttribute('aria-label','Bandingkan '+x.name);check.onchange=()=>{if(check.checked&&chosen.size>=3){check.checked=false;toast('Maksimal tiga hotel untuk dibandingkan');return}if(check.checked)chosen.add(x.id);else chosen.delete(x.id);compare(items)};label.append(check,document.createTextNode(' Bandingkan'));b.closest('.tile-body').append(label)}
   if(tab==='transport'){const p=document.createElement('p');p.className='jt-rental-policy';p.textContent=rentalPolicy(x.data);b.closest('.tile-body').append(p)}
  });if(tab==='hotel')compare(items)
 }
 function compare(items){const panel=el('jtHotelCompare'),rows=items.filter(x=>chosen.has(x.id));panel.hidden=rows.length<2;panel.replaceChildren();if(panel.hidden)return;const h=document.createElement('h3');h.textContent='Perbandingan hotel (harga katalog)';const grid=document.createElement('div');grid.className='jt-compare-grid';for(const x of rows){const a=document.createElement('article'),title=document.createElement('h4');title.textContent=x.name;a.append(title);for(const value of [x.desc,money(x.price)+' / malam','Kapasitas kamar: '+hotelRooms(x.id).filter(r=>roomMatches(r,criteria())).map(r=>r.capacity).join(', '),'Fasilitas: '+(facilities(x.data).join(', ')||'Belum tersedia')]){const p=document.createElement('p');p.textContent=value;a.append(p)}grid.append(a)}panel.append(h,grid)}
 const reset=()=>{chosen.clear();renderCatalog()};
 for(const id of ['jtHotelRegion','jtHotelMax','jtHotelCapacity','jtHotelFacility','jtRentalMax','jtRentalSeats'])el(id).addEventListener('change',reset);
 el('jtHotelReset').onclick=()=>{el('jtHotelRegion').value='';el('jtHotelMax').value='';el('jtHotelCapacity').value='1';el('jtHotelFacility').value='';reset()};
 root.JTPhase3Catalog=Object.freeze({filter,decorate,roomAllowed,rentalPolicy,hotelMatches,roomMatches});renderCatalog();
})(window);
