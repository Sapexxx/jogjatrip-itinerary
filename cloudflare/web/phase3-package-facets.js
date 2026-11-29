'use strict';
// One facet controller for curated and catalog-derived recipe cards; no new provider IDs.
(function(root){
 const dims={region:'Wilayah',theme:'Tema',audience:'Untuk siapa',duration:'Durasi',tier:'Tingkat',vehicle:'Kendaraan'};
 const themeRules={ 'Budaya & sejarah':/budaya|sejarah|candi|keraton|heritage/i,'Alam & pemandangan':/alam|gunung|bukit|hutan|air|goa/i,'Pantai':/pantai|beach/i,'Kota & kuliner':/kuliner|makan|pasar/i,'Keluarga':/keluarga|taman|zoo/i,'Seni & museum':/museum|seni|galeri/i,'Petualangan':/petualangan|adventure|rafting/i };
 const chosen={},controls={},ids=x=>String(x??'');
 const price=x=>x!==null&&x!==undefined&&x!==''&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;
 const themes=visits=>Object.entries(themeRules).filter(([,re])=>visits.some(d=>re.test([d.name,d.category,d.description].join(' ')))).map(([label])=>label);
 const audiences=cap=>[['Solo',1],['Pasangan',2],['Keluarga',3],['Rombongan (5+)',5]].filter(([,min])=>Number(cap)>=min).map(([label])=>label);
 const regionTags=regions=>[...new Set([...regions,...(regions.length>1?['Lintas wilayah']:[])])];
 const match=(entry,filters,except)=>Object.keys(dims).every(k=>k===except||!filters[k]||entry[k].includes(filters[k]))&&(!filters.max||entry.estimate!==null&&entry.estimate<=Number(filters.max))&&(!filters.discount||entry.discount===true);
 function facetOptions(entries,filters,dimension){
  const counts=new Map();for(const e of entries.filter(e=>match(e,filters,dimension)))for(const val of new Set(e[dimension]))counts.set(val,(counts.get(val)||0)+1);
  return [...counts.entries()].sort(([a],[b])=>String(a).localeCompare(String(b),'id'));
 }
 function dynamicEntry(p,card){
  const cap=p.hotel?.roomInfo?.room?.capacity;
  return {card,region:regionTags(p.regions),theme:themes(p.visits),audience:audiences(cap),duration:[p.nights+1+' hari'],tier:['Hemat'],vehicle:['Tanpa kendaraan'],estimate:price(p.estimate),discount:false};
 }
 function curatedEntry(p,card){
  const regions=[p.region].filter(Boolean),visits=[];let estimate=0,complete=true,capacity=Infinity;
  for(const c of p.components){
   if(c.kind==='hotel'){const r=state.rooms.find(x=>ids(x.hotelId??x.hotel_id)===ids(c.hotelId)&&ids(x.roomId??x.id)===ids(c.roomId));
    const h=state.hotels.find(x=>ids(x.hotelId??x.id)===ids(c.hotelId));
    const amount=price(r?.pricePerNight??r?.price_per_night);if(!h||!r||amount===null||!Number.isFinite(Number(r.capacity))||Number(r.capacity)<guests()){complete=false;continue}
    capacity=Math.min(capacity,Number(r.capacity));estimate+=amount*c.nights;
   }else if(c.kind==='wisata'){const d=state.destinations.find(x=>Number(x.id)===Number(c.destinationId));const amount=price(d?.price??d?.priceFrom);if(!d||amount===null){complete=false;continue}visits.push(d);estimate+=amount*(c.qty||guests())}
   else complete=false;
  }
  const tier=({hemat:'Hemat',standar:'Standar',premium:'Premium'})[p.tier]||(p.id==='jogja-premium'?'Premium':p.id==='jogja-klasik'?'Standar':'');
  const discounts=price(p.bundleDiscount?.value)>0;
  return {card,region:regionTags(regions),theme:themes(visits),audience:complete&&Number.isFinite(capacity)?audiences(capacity):[],duration:[p.nights+1+' hari'],tier:tier?[tier]:[],vehicle:p.components.some(x=>x.kind==='transport')?[]:['Tanpa kendaraan'],estimate:complete&&Number.isSafeInteger(estimate)?estimate:null,discount:discounts};
 }
 const page=document.getElementById('packages'),dynamic=document.getElementById('allSmartPackages'),curated=document.getElementById('packageCards');
 if(!page||!dynamic||!curated)return;
 // Existing IDs remain mounted for backward compatibility; the shared facet controller replaces their visible controls.
 for(const x of page.querySelectorAll('.v4-theme-tabs,.v4-controls'))x.hidden=true;
 const panel=document.createElement('section');panel.className='panel';panel.setAttribute('aria-label','Filter semua paket');
 panel.innerHTML='<h3>Jelajahi paket</h3><p class="help-text">Filter berlaku pada paket dinamis dan terkurasi. Harga katalog adalah estimasi sebelum diskon dan tambahan; stok diperiksa saat memilih.</p><div class="fields" id="jtFacetFields"></div><div class="fields"><label>Anggaran maksimum (Rp)<input id="jtFacetMax" type="number" min="0" step="10000" placeholder="Tanpa batas"></label><label><input id="jtFacetDiscount" type="checkbox"> Hanya paket dengan diskon terkonfigurasi</label></div><button class="btn-secondary" type="button" id="jtFacetReset">Reset filter</button><p id="jtFacetCount" role="status"></p>';
 dynamic.before(panel);
 for(const [k,name] of Object.entries(dims)){const label=document.createElement('label');label.textContent=name;const select=document.createElement('select');select.id='jtFacet-'+k;label.append(select);panel.querySelector('#jtFacetFields').append(label);controls[k]=select;select.onchange=()=>{chosen[k]=select.value;refresh()}}
 const max=panel.querySelector('#jtFacetMax'),discount=panel.querySelector('#jtFacetDiscount');
 max.onchange=()=>{chosen.max=Number(max.value)>0?max.value:'';refresh()};discount.onchange=()=>{chosen.discount=discount.checked;refresh()};
 panel.querySelector('#jtFacetReset').onclick=()=>{for(const k of Object.keys(chosen))delete chosen[k];max.value='';discount.checked=false;refresh()};
 function refresh(){
  const entries=[];
  for(const b of dynamic.querySelectorAll('[data-v4-package]')){const p=v4PackageCandidates[Number(b.dataset.v4Package)];if(p)entries.push(dynamicEntry(p,b.closest('article')))}
  for(const b of curated.querySelectorAll('[data-pkg]')){const p=pkgState.templates[Number(b.dataset.pkg)];if(p)entries.push(curatedEntry(p,b.closest('article')))}
  for(const k of Object.keys(dims)){
   const opts=facetOptions(entries,chosen,k),select=controls[k],current=chosen[k]||'';
   select.replaceChildren(new Option('Semua '+dims[k].toLowerCase(),''),...opts.map(([v,n])=>new Option(v+' ('+n+')',v)));
   // Keep an active zero-result filter visible so a user can remove it.
   if(current&&!opts.some(([v])=>v===current))select.add(new Option(current+' (0)',current));
   select.value=current;
  }
  let shown=0;for(const e of entries){const visible=match(e,chosen);if(e.card)e.card.hidden=!visible;if(visible)shown++}
  panel.querySelector('#jtFacetCount').textContent=shown+' dari '+entries.length+' paket cocok'+(!shown?'. Ubah filter atau rakit paket sendiri.':'. Harga dan stok belum ditahan.');
 }
 root.JTPhase3Facets=Object.freeze({refresh,facetOptions,match});refresh();
})(window);
