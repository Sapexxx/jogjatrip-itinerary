'use strict';
// Integrated trip builder: plans are Itinerary Jogja-owned, bookings provider-owned.
const integrated={hotelId:'',roomId:'',date:'',people:2,quote:null,rec:[],recLoaded:false,source:'catalog',vehicles:[],vehicleError:'',vehicleLoaded:false,vehicleLoading:false,vehicleRequest:0,rental:{startDate:'',endDate:'',withDriver:false,type:'all',category:'all'}};
const ie=id=>document.getElementById(id);
const irup=n=>money(n);
const idate=()=>ie('jtPrefStart').value||tripDate();
const inights=()=>Math.max(1,Number(ie('jtPrefNights').value)||2);
const ipeople=()=>Math.max(1,Number(ie('jtPrefPeople').value)||2);
// Schedule is always chosen by the traveler. This is a local activity time, NOT a provider-confirmed slot.
function jtChooseSchedule({title,date,minDate,maxDate,startTime='',endTime='',info=''}){
 return new Promise(resolve=>{
  const modal=document.createElement('dialog');modal.className='jt-schedule-dialog';modal.setAttribute('aria-label','Atur jadwal kegiatan');const priorFocus=document.activeElement;
  const wrap=document.createElement('div');wrap.className='jt-schedule-content';
  const name=String(title).toLowerCase();
  const suggestStart=name.includes('check-in')?'14:00':name.includes('pengambilan')?'10:00':'09:00';
  const suggestEnd=name.includes('check-in')?'15:00':name.includes('pengambilan')?'11:00':'10:00';
  wrap.innerHTML=`<h3>Atur jadwal ${escapeHTML(title)}</h3><p>Jam contoh hanya untuk agenda pribadi, bukan slot atau jam buka penyedia yang telah dikonfirmasi. Anda dapat memilih sendiri jam lain sebelum menyimpan.</p><form method="dialog" class="jt-schedule-form"><label>Tanggal kegiatan<input name="date" type="date" required min="${escapeHTML(minDate)}" max="${escapeHTML(maxDate)}" value="${escapeHTML(date)}"></label><label>Mulai<input name="start" type="time" required value="${escapeHTML(startTime)}"></label><label>Selesai<input name="end" type="time" required value="${escapeHTML(endTime)}"></label><p class="jt-schedule-note">${escapeHTML(info||'Jam operasional belum terverifikasi dari API. Periksa ketentuan penyedia sebelum berkunjung.')}</p><div class="jt-schedule-actions"><button type="button" class="secondary" data-cancel>Batal</button><button type="button" class="outlinewide" data-suggested-time>Gunakan jam contoh (${escapeHTML(suggestStart)}–${escapeHTML(suggestEnd)}) dan simpan</button><button type="submit" class="dark">Simpan jadwal</button></div><p class="jt-schedule-error" role="alert"></p></form>`;
  modal.append(wrap);document.body.append(modal);
  const form=wrap.querySelector('form');let finished=false;
  const finish=value=>{if(finished)return;finished=true;modal.close();modal.remove();priorFocus?.focus();resolve(value)};
  form.querySelector('[data-cancel]').onclick=()=>finish(null);
  form.querySelector('[data-suggested-time]').onclick=()=>{form.elements.start.value=suggestStart;form.elements.end.value=suggestEnd;form.requestSubmit()};
  modal.addEventListener('cancel',e=>{e.preventDefault();finish(null)});
  form.onsubmit=e=>{e.preventDefault();const d=form.elements.date.value,st=form.elements.start.value,en=form.elements.end.value;if(!d||!st||!en||en<=st){form.querySelector('.jt-schedule-error').textContent='Pilih tanggal dan pastikan jam selesai lebih besar daripada jam mulai.';return}finish({date:d,startTime:st,endTime:en})};
  modal.showModal();
 });
}
function jtHoursInfo(obj){const v=obj?.openingHours||obj?.opening_hours||obj?.hours||obj?.operatingHours;return typeof v==='string'&&v.trim()?('Informasi jam dari katalog penyedia: '+v):'Jam buka/tutup tidak tersedia dalam data yang telah diverifikasi. Pilihan jam perlu diperiksa terhadap informasi resmi penyedia.'}
// Personal agenda editor is a single dialog, using the existing draft.
function jtAgendaDialog({title='',date=tripDate(),startTime='',endTime='',notes=''}={}){
 return new Promise(resolve=>{
 const d=document.createElement('dialog'),prior=document.activeElement;d.className='jt-schedule-dialog';d.setAttribute('aria-label','Tambah atau ubah agenda pribadi');
 d.innerHTML='<div class="jt-schedule-content"><h3>Agenda pribadi</h3><form class="jt-schedule-form"><label>Nama kegiatan<input name="title" required maxlength="130" value="'+escapeHTML(title)+'"></label><label>Tanggal<input name="date" type="date" required value="'+escapeHTML(date)+'"></label><label>Jam mulai<input name="start" type="time" required value="'+escapeHTML(startTime)+'"></label><label>Jam selesai<input name="end" type="time" required value="'+escapeHTML(endTime)+'"></label><label>Catatan (opsional)<textarea name="notes" maxlength="500">'+escapeHTML(notes)+'</textarea></label><p class="help-text">Agenda pribadi tidak masuk quote atau reservasi.</p><p role="alert" data-error></p><div class="jt-schedule-actions"><button type="button" data-cancel>Batal</button><button type="submit" class="btn-primary">Simpan agenda</button></div></form></div>';
 document.body.append(d);const form=d.querySelector('form');let done=false;const finish=value=>{if(done)return;done=true;d.close();d.remove();prior?.focus();resolve(value)};
 d.querySelector('[data-cancel]').onclick=()=>finish(null);d.addEventListener('cancel',e=>{e.preventDefault();finish(null)});
 form.onsubmit=e=>{e.preventDefault();const v=form.elements;if(!v.title.value.trim()||!jtValidTimes(v.start.value,v.end.value)){d.querySelector('[data-error]').textContent='Isi nama dan rentang jam yang valid.';return}finish({title:v.title.value.trim(),date:v.date.value,startTime:v.start.value,endTime:v.end.value,notes:v.notes.value.trim()})};d.showModal();
 });
}
async function jtEditPersonalAgenda(index=null){
 if(jtDraftLocked())return;const old=index===null?null:planState.activities[index];if(old&&(old.orderId||old.sourceItem))return;
 if(!old&&planState.activities.length>=30){toast('Maksimal 30 aktivitas');return}
 const entry=await jtAgendaDialog(old||{date:integrated.preferredDay||tripDate()});if(!entry||jtDraftLocked())return;
 if(old){if(planState.activities[index]!==old||old.orderId||old.sourceItem)return;Object.assign(old,entry)}else planState.activities.push({type:'custom',...entry,region:region()});
 jtTimelineRefresh();
}
async function jtRenameDraft(){
 if(jtDraftLocked())return;const d=document.createElement('dialog');d.className='jt-schedule-dialog';d.setAttribute('aria-label','Nama perjalanan');d.innerHTML='<form class="jt-schedule-content"><label>Nama perjalanan<input required maxlength="100" value="'+escapeHTML(planState.title)+'"></label><button type="button" data-cancel>Batal</button><button type="submit" class="btn-primary">Simpan nama</button></form>';const prior=document.activeElement;document.body.append(d);const finish=()=>{d.close();d.remove();prior?.focus()};d.querySelector('[data-cancel]').onclick=finish;d.addEventListener('cancel',e=>{e.preventDefault();finish()});d.querySelector('form').onsubmit=e=>{e.preventDefault();const value=d.querySelector('input').value.trim();if(value&&!jtDraftLocked()){planState.title=value;jtTimelineRefresh()}finish()};d.showModal();
}
async function jtNewDraft(){
 if(jtDraftLocked()||TripState.legacyPending||planState.activities.some(a=>a.orderId)){toast('Selesaikan rencana atau status sebelumnya terlebih dahulu.');return}
 if(!await jtConfirmDialog('Buat rencana baru? Perubahan yang belum disimpan akan hilang dari tampilan.'))return;
 if(jtDraftLocked())return;Object.assign(planState,{id:null,accessToken:null,title:'Perjalanan Jogja',startDate:null,endDate:null,activities:[]});localStorage.removeItem('jt_plan_auth');ie('planInfo').textContent='Rencana baru belum disimpan';jtTimelineRefresh();
}
function integratedInit(){
 const box=ie('integratedBuilder');if(!box)return;
 // Static builder markup lives in index.html, so first paint has the correct structure.
 if(!ie('jtPrefStart'))return;
 // A1 owns preference controls. A2 renders a read-only summary.
 ie('jtChangePreferences').onclick=jtFocusPreferences;
 ['jtPrefStart','jtPrefNights','jtPrefPeople','jtPrefBudget','region'].forEach(id=>ie(id).addEventListener('change',()=>{jtInvalidateQuote();if(id==='jtPrefStart'||id==='jtPrefNights'){integratedResetRental();if(!ie('ibTransportOptions').hidden)integratedLoadVehicles()}integratedRender()}));
 document.querySelectorAll('[data-ib-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-ib-tab]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});ie('ibHotelOptions').hidden=b.dataset.ibTab!=='hotel';ie('ibWisataOptions').hidden=b.dataset.ibTab!=='wisata';ie('ibTransportOptions').hidden=b.dataset.ibTab!=='transport';if(b.dataset.ibTab==='transport'&&!integrated.vehicleLoaded&&!integrated.vehicleLoading){if(!integrated.rental.startDate)integratedResetRental();integratedLoadVehicles()}});
 ie('ibSave').onclick=async()=>{const b=ie('ibSave');b.disabled=true;try{await integratedSave()}catch(e){toast(e.message)}finally{b.disabled=false}};
 ie('jtAddAgenda').onclick=()=>jtEditPersonalAgenda();
 ie('jtRenameTrip').onclick=()=>jtRenameDraft();
 ie('jtNewTrip').onclick=jtNewDraft;
 ie('ibAnalyze').onclick=()=>{jtRenderWarnings(jtLocalAnalysis(planState.activities));toast('Analisis jadwal lokal selesai')};
 ie('ibCopy').onclick=async()=>{const url=new URL(location.origin+location.pathname);url.hash=jtRouteHash('journey',jtActiveRoute.day);try{await navigator.clipboard.writeText(url.href);toast('Tautan tampilan disalin (tanpa data reservasi)')}catch{toast('Salin URL dari bilah alamat browser')}};
 ie('ibPrint').onclick=()=>window.print();
 ie('ibQuote').onclick=integratedQuote;
 ie('ibBook').onclick=integratedBook;
 ie('ibSync').onclick=integratedSync;
 integratedRender();
}
function integratedResetRental(start=idate(),end=endDate(start,inights())){
 Object.assign(integrated.rental,{startDate:start,endDate:end});
 integrated.vehicleRequest++;integrated.vehicleLoaded=false;integrated.vehicleLoading=false;integrated.vehicleError='';integrated.vehicles=[];
}
function integratedOpenTransport({fromHome=false,startDate,endDate:finish,people}={}){
 page('journey');
 if(fromHome){
  const start=startDate||tripDate();
  ie('jtPrefStart').value=start;
  if(people)ie('jtPrefPeople').value=people;
  else ie('jtPrefPeople').value=guests();
  if(!startDate)ie('jtPrefNights').value=String(nights());
  window.JTUXControls?.sync('jtPrefPeople');window.JTUXControls?.sync('jtPrefNights');
  integratedResetRental(start,finish||endDate(start,inights()));
 }
 document.querySelector('[data-ib-tab="transport"]')?.click();
 ie('integratedBuilder')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function integratedRentalDays(r=integrated.rental){return Math.round((Date.parse(r.endDate+'T00:00:00Z')-Date.parse(r.startDate+'T00:00:00Z'))/86400000)+1}
async function integratedLoadVehicles(){
 const r={...integrated.rental},seq=++integrated.vehicleRequest;
 integrated.vehicles=[];integrated.vehicleError='';integrated.vehicleLoaded=false;
 if(!r.startDate||!r.endDate||r.startDate<dateStr(new Date())||!Number.isInteger(integratedRentalDays(r))||integratedRentalDays(r)<1||integratedRentalDays(r)>30){integrated.vehicleLoading=false;integrated.vehicleError='Pilih tanggal sewa mulai hari ini dengan durasi 1–30 hari.';integratedRender();return}
 integrated.vehicleLoading=true;integratedRender();
 try{
  const params=new URLSearchParams({startDate:r.startDate,endDate:r.endDate,withDriver:String(r.withDriver),type:r.type,category:r.category});
  const result=await request('/api/catalog/vehicles?'+params);
  if(seq!==integrated.vehicleRequest)return;
  if(result.provider!=='transport'||!Array.isArray(result.items))throw Error('Format respons JogjaTrans tidak sesuai');
  integrated.vehicles=result.items;
  integrated.vehicleLoaded=true;
 }catch(e){if(seq!==integrated.vehicleRequest)return;integrated.vehicles=[];integrated.vehicleError=e.message;}
 finally{if(seq===integrated.vehicleRequest){integrated.vehicleLoading=false;integratedRender()}}
}
function ihotelRegion(h){return v4HotelRegion(h)}
function idestinationRegion(d){return v4DestinationRegion(d)}
// A day link selects a local agenda view, not a shared or public reservation.
function integratedApplyDayRoute(){
 const days=ie('ibDays'),nav=ie('ibDayNav'),notice=ie('ibDayNotice');
 if(!days||!nav||!notice)return;
 const day=jtActiveRoute.name==='journey'?jtActiveRoute.day:null;
 const cards=[...days.querySelectorAll('[data-ib-day]')];
 const available=day===null||cards.some(c=>Number(c.dataset.ibDay)===day);
 cards.forEach(c=>{c.hidden=day!==null&&available&&Number(c.dataset.ibDay)!==day});
 nav.querySelectorAll('a').forEach(a=>{
  const active=available&&(a.dataset.ibDayLink?Number(a.dataset.ibDayLink)===day:day===null);
  if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
 });
 notice.hidden=available;
 notice.textContent=available?'':'Hari '+day+' belum tersedia pada itinerary lokal. Tambahkan durasi atau aktivitas untuk membukanya. Semua hari yang tersedia ditampilkan.';
}
// Pure timeline helpers: no network, fabricated prices, or provider mutations.
function jtPlanDays(acts,start,end){
 const dates=acts.flatMap(a=>[a.date,a.sourceItem?.checkIn,a.sourceItem?.checkOut,a.sourceItem?.startDate,a.sourceItem?.endDate]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')).concat([start,end]).sort();
 const days=[];for(let d=dates[0];d<=dates.at(-1)&&days.length<16;d=endDate(d,1))days.push({date:d,items:acts.filter(a=>a.date===d),boundaries:acts.filter(a=>a.sourceItem?.type==='hotel'&&a.sourceItem.checkOut===d||a.sourceItem?.type==='transport'&&a.sourceItem.endDate===d)});
 return days;
}
function jtConflicts(acts,a){
 if(!jtValidTimes(a.startTime,a.endTime))return [];
 return acts.filter(b=>b!==a&&b.date===a.date&&jtValidTimes(b.startTime,b.endTime)&&a.startTime<b.endTime&&b.startTime<a.endTime);
}
function jtMoveDate(a,date){
 if(a.orderId)return false;
 const s=a.sourceItem;
 if(s?.type==='hotel'){const nights=Math.round((Date.parse(s.checkOut)-Date.parse(s.checkIn))/86400000);if(!(nights>0))return false;s.checkIn=date;s.checkOut=endDate(date,nights)}
 else if(s?.type==='transport'){const n=Math.round((Date.parse(s.endDate)-Date.parse(s.startDate))/86400000);if(!(n>=0))return false;s.startDate=date;s.endDate=endDate(date,n)}
 else if(s?.type==='wisata')s.visitDate=date;
 a.date=date;return true;
}
function jtSwapDay(acts,index,delta){
 const a=acts[index];if(!a||a.orderId)return false;
 const indices=acts.map((x,i)=>x.date===a.date?i:-1).filter(i=>i>=0),pos=indices.indexOf(index),other=indices[pos+delta];
 if(other===undefined||acts[other].orderId)return false;
 [acts[index],acts[other]]=[acts[other],acts[index]];return true;
}
function jtTravelMinutes(a){const m=String(a.notes||'').match(/(?:^|\n)Estimasi perjalanan pengguna: (\d{1,4}) menit(?:\n|$)/);return m?Number(m[1]):null}
function jtSetTravelMinutes(a,value){
 if(a.orderId)return;
 const notes=String(a.notes||'').replace(/(?:^|\n)Estimasi perjalanan pengguna: \d{1,4} menit(?=\n|$)/g,'').trim();
 a.notes=notes+(value===''?'':(notes?'\n':'')+'Estimasi perjalanan pengguna: '+Number(value)+' menit');
}
function jtActivityMeta(a){
 const s=a.sourceItem||{},type=s.type||a.type;
 const hotel=(state.hotels||[]).find(h=>String(h.hotelId||h.id)===String(s.hotelId));
 const room=(state.rooms||[]).find(r=>String(r.roomId||r.id)===String(s.roomId)&&String(r.hotelId||r.hotel_id)===String(s.hotelId));
 const dest=(state.destinations||[]).concat(integrated.rec||[]).find(d=>String(d.id)===String(s.destinationId));
 const vehicle=(integrated.vehicles||[]).concat(state.vehicles||[]).find(v=>String(v.id)===String(s.vehicleId));
 const obj=type==='hotel'?hotel:type==='wisata'?dest:type==='transport'?vehicle:null;
 return {type,room:room?.roomType||room?.type||'',region:a.region||obj?.city||obj?.region||'',src:photoURL(obj?.imageUrl||obj?.image_url||(Array.isArray(obj?.photos)?obj.photos[0]:'')),obj,rate:type==='hotel'?(room?.pricePerNight??room?.price_per_night):type==='wisata'?dest?.price:type==='transport'?vehicle?.dailyPrice:null,driverRate:vehicle?.driverDailyPrice};
}
function jtDayEstimate(acts,date){
 let amount=0,unknown=0,booked=0;
 for(const a of acts){const s=a.sourceItem;if(!s)continue;const applies=s.type==='hotel'?date>=s.checkIn&&date<s.checkOut:s.type==='transport'?date>=s.startDate&&date<=s.endDate:date===s.visitDate;if(!applies)continue;
  if(a.orderId){booked++;continue}const m=jtActivityMeta(a);
  const valid=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))&&Number(x)>=0;
  if(!valid(m.rate)||(s.type==='transport'&&s.withDriver&&!valid(m.driverRate))||(s.type==='wisata'&&!valid(s.quantity))){unknown++;continue}
  amount+=s.type==='wisata'?Number(m.rate)*Number(s.quantity):Number(m.rate)+(s.type==='transport'&&s.withDriver?Number(m.driverRate):0);
 }
 return {amount,unknown,booked};
}
let jtPlanQuoteGeneration=0;
function jtInvalidateQuote(){
 jtPlanQuoteGeneration++;
 integrated.quote=null;const out=ie('ibQuoteResult');if(out)out.textContent='Pilihan berubah. Periksa harga & stok kembali.';const customer=ie('ibCustomer');if(customer)customer.hidden=true;
}
function jtTimelineRefresh(){jtInvalidateQuote();integratedRender()}
// Only checks owner-scoped hints for a quote actually issued with feed enabled.
let jtHintBusy=false;
async function jtCheckBookingEventHint(){
 const q=integrated.quote,id=planState.id,token=planState.accessToken;
 if(jtHintBusy||!q?.eventFingerprint||!id||!token||document.visibilityState!=='visible'||!document.getElementById('journey')?.classList.contains('active'))return;
 jtHintBusy=true;const status=ie('jtEventHint');
 try{const r=await fetch('/api/interop/itineraries/'+encodeURIComponent(id)+'/event-hint',{headers:{'X-Plan-Token':token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('hint unavailable');const d=await r.json();if(!/^[a-f0-9]{64}$/.test(d.fingerprint))throw Error('invalid hint');if(planState.id!==id||integrated.quote!==q)return;
 if(d.fingerprint!==q.eventFingerprint){jtInvalidateQuote();jtI5QuoteRevision++;window.JTInteropI5Mounted?.refresh('plan');if(status)status.textContent='Ada perubahan provider yang relevan. Periksa ulang harga dan ketersediaan; itinerary tidak diubah otomatis.';}
 else if(status)status.textContent='Tidak ada perubahan baru pada inbox. Ketersediaan tetap mengikuti API provider.';
 }catch{if(planState.id===id&&integrated.quote===q&&status)status.textContent='Informasi event belum dapat diperiksa. Periksa harga dan stok langsung sebelum checkout.';}
 finally{jtHintBusy=false;}
}
if(typeof window.setInterval==='function')window.setInterval(()=>void jtCheckBookingEventHint(),60000);
if(typeof document.addEventListener==='function')document.addEventListener('visibilitychange',()=>void jtCheckBookingEventHint());
function jtLocalAnalysis(acts){
 return acts.flatMap((a,i)=>[...(a.type==='wisata'&&!acts.some(h=>h.type==='hotel'&&h.date<=a.date)?['Wisata '+a.title+' belum memiliki rencana check-in sebelumnya (bukan bukti hotel tidak dibooking).']:[]),...jtConflicts(acts.slice(i+1),a).map(b=>'Jadwal '+a.title+' dan '+b.title+' bertabrakan pada '+a.date)]);
}
function jtRenderWarnings(warnings){
 const node=ie('planWarnings');if(node)node.innerHTML=warnings.length?'<div class="plan-alert"><strong>'+warnings.length+' catatan jadwal</strong>'+warnings.map(x=>'<p>'+escapeHTML(x)+'</p>').join('')+'</div>':'<div class="plan-good">'+uiIcon('check')+' Tidak ditemukan benturan berdasarkan aturan jadwal lokal.</div>';
}
function jtConfirmDialog(message){
 return new Promise(resolve=>{
  const prev=document.activeElement,d=document.createElement('dialog');d.className='jt-schedule-dialog';d.setAttribute('aria-label','Konfirmasi tindakan');
  d.innerHTML='<div class="jt-schedule-content"><h3>Konfirmasi</h3><p>'+escapeHTML(message)+'</p><div class="jt-schedule-actions"><button type="button" data-cancel>Batal</button><button type="button" class="dark" data-accept>Lanjutkan</button></div></div>';
  document.body.append(d);let done=false;const finish=value=>{if(done)return;done=true;d.close();d.remove();prev?.focus();resolve(value)};
  d.querySelector('[data-cancel]').onclick=()=>finish(false);d.querySelector('[data-accept]').onclick=()=>finish(true);d.addEventListener('cancel',e=>{e.preventDefault();finish(false)});d.showModal();d.querySelector('[data-cancel]').focus();
 });
}
function jtTimelineCard(a,acts,days){
 const i=acts.indexOf(a),m=jtActivityMeta(a),pos=days.find(d=>d.date===a.date)?.items.indexOf(a)??0,dayItems=days.find(d=>d.date===a.date)?.items||[];
 const icon=m.type==='hotel'?'home':m.type==='transport'?'car':m.type==='wisata'?'pin':'spark';
 const label=m.type==='hotel'?'Check-in':m.type==='transport'?'Pengambilan kendaraan':m.type==='wisata'?'Wisata':'Agenda pribadi';
 const conflicts=jtConflicts(acts,a).filter(b=>acts.indexOf(b)<i);
 const travel=jtTravelMinutes(a),status=a.orderId?(a.bookingStatus==='CONFIRMED'?'Dipesan di sini':a.bookingStatus||'Perlu keputusan'):(a.sourceItem?'Akan dipesan lewat kami':'Hanya rencana');
 return (conflicts.length?'<div class="ib-conflict" role="alert">'+uiIcon('info')+' Benturan dengan '+escapeHTML(conflicts.map(b=>b.title).join(', '))+' (jadwal lokal)</div>':'')+
 '<article class="ib-day-line ib-timeline-card"><div class="ib-time">'+escapeHTML(jtFormatTime(a.startTime))+(a.endTime?' – '+escapeHTML(jtFormatTime(a.endTime)):'')+'<small>WIB · rencana</small></div><div class="ib-card-content"><div class="ib-card-top">'+(m.src?'<img class="ib-thumb" src="'+escapeHTML(m.src)+'" width="72" height="72" loading="lazy" decoding="async" alt="'+escapeHTML(a.title)+'" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="ib-thumb ib-thumb-icon" hidden>'+uiIcon(icon)+'</span>':'<span class="ib-thumb ib-thumb-icon">'+uiIcon(icon)+'</span>')+'<div><span class="section-tag">'+label+'</span><strong>'+escapeHTML(a.title||'Agenda tanpa judul')+'</strong><small>'+escapeHTML([m.room,m.region].filter(Boolean).join(' · ')||'Wilayah belum tersedia')+'</small><small class="ib-activity-status status-chip">'+uiIcon(a.orderId?'info':'check')+' '+escapeHTML(status)+'</small>'+(a.syncError?'<small class="sync-error">'+escapeHTML(a.syncError)+'</small>':'')+'</div></div>'+
 (a.notes?'<p class="help-text">Kenapa dipilih: '+escapeHTML(a.notes)+'</p>':'')+(a.orderId?'<p class="help-text">Terkunci: perubahan reservasi melalui penyedia.</p>':'<div class="ib-card-actions"><button type="button" class="btn-quiet" data-jt-agenda-remove="'+i+'">Hapus</button>'+(a.sourceItem?'':'<button type="button" class="btn-quiet" data-jt-agenda-edit="'+i+'">Ubah agenda</button>')+'<button type="button" class="ib-edit-time" data-ib-edit="'+i+'">Atur jam</button><label class="ib-move-field">Pindah ke hari <select data-ib-move="'+i+'" aria-label="Pindah '+escapeHTML(a.title||'agenda')+' ke hari lain">'+days.map((d,j)=>'<option value="'+escapeHTML(d.date)+'" '+(d.date===a.date?'selected':'')+'>Hari '+(j+1)+'</option>').join('')+'</select></label><button type="button" class="ib-edit-time" data-ib-order="'+i+'" data-delta="-1" '+(pos<=0||dayItems[pos-1]?.orderId?'disabled':'')+'>Naik</button><button type="button" class="ib-edit-time" data-ib-order="'+i+'" data-delta="1" '+(pos>=dayItems.length-1||dayItems[pos+1]?.orderId?'disabled':'')+'>Turun</button><label class="ib-travel-field">Estimasi menuju aktivitas (menit, opsional)<input type="number" min="0" max="1440" step="1" data-ib-travel="'+i+'" value="'+(travel??'')+'"></label></div>')+(travel!==null?'<p class="help-text">± '+travel+' menit (estimasi Anda)</p>':'')+'</div></article>';
}
function jtBoundaryCard(a){
 const m=jtActivityMeta(a),hotel=m.type==='hotel';
 return '<article class="ib-boundary"><span class="ib-thumb ib-thumb-icon">'+uiIcon(hotel?'home':'car')+'</span><div><span class="section-tag">'+(hotel?'Check-out':'Pengembalian kendaraan')+'</span><strong>'+escapeHTML(a.title.replace(/^Check-in |^Sewa /,''))+'</strong><small>'+escapeHTML(m.room||'')+'</small><small>Jam belum ditentukan · ikuti ketentuan provider</small></div></article>';
}
function jtRenderTimeline(acts,days){
 const fullEnd=acts.flatMap(a=>[a.date,a.sourceItem?.checkOut,a.sourceItem?.endDate]).filter(Boolean).concat([planState.endDate||endDate(idate(),inights())]).sort().at(-1);
 const regions=[...new Set(acts.map(a=>jtActivityMeta(a).region).filter(Boolean))];
 const title=planState.title||'Perjalanan Yogyakarta';
 ie('ibTitle').textContent=title;
 ie('ibTripMeta').innerHTML='<p>'+escapeHTML(jtFormatRange(days[0]?.date||idate(),fullEnd))+' · '+Math.max(0,Math.round((Date.parse(fullEnd)-Date.parse(days[0]?.date||idate()))/86400000))+' malam · '+ipeople()+' wisatawan (rencana)</p><div class="ib-region-chips">'+regions.map(r=>'<span class="chip">'+escapeHTML(r)+'</span>').join('')+'</div>';
 ie('ibDays').innerHTML=days.map((d,i)=>`<section class="ib-day" data-ib-day="${i+1}"><div><b id="ibDayHeading${i+1}" tabindex="-1">Hari ${i+1}</b><small>${escapeHTML(jtFormatDate(d.date))}</small></div>${d.items.map(a=>jtTimelineCard(a,acts,days)).join("")}${d.boundaries.map(jtBoundaryCard).join("")}${!d.items.length&&!d.boundaries.length?`<div class="ib-free">${uiIcon("spark")} <strong>Waktu bebas</strong><p>Tambahkan kegiatan jika diperlukan.</p><button type="button" class="outlinewide" data-ib-add-day="${i+1}">Tambah wisata</button></div>`:""}</section>`).join('');
 const costs=days.map(d=>({date:d.date,...jtDayEstimate(acts,d.date)})),total=costs.reduce((n,d)=>n+d.amount,0),unknown=costs.reduce((n,d)=>n+d.unknown,0),booked=costs.some(d=>d.booked),budget=Number(ie('jtPrefBudget').value)||0,truncated=days.at(-1)?.date!==fullEnd;
 const categoryRows=[['hotel','Hotel'],['transport','Transportasi'],['wisata','Tiket wisata']].map(([type,label])=>{const selected=acts.filter(a=>a.sourceItem?.type===type&&!a.orderId),booked=acts.some(a=>a.sourceItem?.type===type&&a.orderId);const c=days.map(d=>jtDayEstimate(selected,d.date)),amount=c.reduce((n,d)=>n+d.amount,0),missing=c.some(d=>d.unknown);return '<div class="price-row"><span>'+label+'</span><strong>'+(!selected.length?(booked?'Sudah tercatat di pesanan':'Tidak dipesan'):money(amount)+(missing?' + belum diketahui':''))+'</strong></div>'}).join('');
 ie('ibEstimate').innerHTML='<h4>Ringkasan harga</h4>'+categoryRows+'<div class="price-row"><span>Biaya layanan</span><strong>'+(acts.some(a=>a.sourceItem&&!a.orderId)?'Mengikuti total server':'Rp0')+'</strong></div>'+'<div class="price-row total"><span>'+((unknown||truncated)?'Subtotal diketahui':'Total estimasi layanan baru')+'</span><strong>'+money(total)+'</strong></div>'+(budget>0?'<label>Anggaran '+money(budget)+' · '+Math.round(total/budget*100)+'% (nilai diketahui)<progress max="'+budget+'" value="'+Math.min(total,budget)+'"></progress></label>'+(total>budget?'<p class="sync-error">Estimasi diketahui melebihi anggaran.</p>':''):'')+'<p class="help-text">Estimasi katalog, bukan quote final. '+(unknown?'Sebagian harga belum tersedia. ':'')+(booked?'Layanan yang telah dipesan tidak dihitung ulang. ':'')+(truncated?'Agenda ditampilkan maksimal 16 hari; estimasi hanya mencakup hari yang tampil. ':'')+'Transportasi merupakan simulasi.</p>';
 ie('ibTicket').innerHTML='<h3>Tiket perjalanan</h3><p><strong>'+escapeHTML(title)+'</strong> · '+escapeHTML(days[0]?.date||idate())+' – '+escapeHTML(fullEnd)+'</p><p>Kode simpan: '+escapeHTML(planState.id||'Belum disimpan')+'</p>'+days.map((d,i)=>'<h4>Hari '+(i+1)+' · '+escapeHTML(d.date)+'</h4><ul>'+d.items.map(a=>'<li>'+escapeHTML((a.startTime||'Jam belum dipilih')+' '+a.title)+'</li>').join('')+d.boundaries.map(a=>'<li>'+escapeHTML((a.sourceItem.type==='hotel'?'Check-out: ':'Pengembalian: ')+a.title)+'</li>').join('')+(!d.items.length&&!d.boundaries.length?'<li>Waktu bebas</li>':'')+'</ul>').join('')+'<p>Agenda rencana, bukan tiket reservasi. Tidak ada pembayaran riil.</p>';
 jtRenderWarnings(jtLocalAnalysis(acts));
}
function integratedRender(){
 if(!ie('ibHotelOptions'))return;
 const p=TripState.preferences(),summary=ie('jtTripPrefSummary');if(summary)summary.textContent=jtFormatRange(p.date,endDate(p.date,p.nights))+' · '+(p.nights+1)+' hari · '+p.people+' wisatawan · '+money(p.budget)+' · '+(p.region||'Seluruh DIY');
 const hotels=state.hotels||[],rooms=state.rooms||[],destinations=state.destinations||[];
 const area=($('#region').value||'').trim();const match=area?v4Region(area):'';
 const selectedHotel=planState.activities.find(a=>a.sourceItem?.type==='hotel');
 const hotelFiltered=hotels.filter(h=>!match||ihotelRegion(h)===match);
 ie('ibHotelOptions').setAttribute('aria-busy',String(state.catalogLoading));
 ie('ibHotelOptions').innerHTML=state.catalogLoading&&!hotelFiltered.length?jtSkeleton('Memuat hotel…',2):`<p class="ib-caption">Pilih hotel dan kamar melalui katalog JogjaStay.</p>${hotelFiltered.slice(0,30).map(h=>{const id=String(h.hotelId||h.id),related=rooms.filter(r=>String(r.hotelId||r.hotel_id)===id);const src=photoURL(h.imageUrl||h.image_url||'');return `<div class="ib-hotel"><div class="ib-hotel-top">${src?`<img loading="lazy" src="${escapeHTML(src)}" alt="Foto ${escapeHTML(h.name||'hotel')}" width="480" height="320" decoding="async">`:''}<div><strong>${escapeHTML(h.name)}</strong><small>${escapeHTML(ihotelRegion(h)||'Wilayah belum terpetakan')}</small><span>${related.length} tipe kamar</span></div></div><div class="ib-hotel-controls"><select data-ib-room="${escapeHTML(id)}" aria-label="Pilihan kamar">${related.map(r=>`<option value="${escapeHTML(String(r.roomId||r.id))}">${escapeHTML(r.roomType||r.type||'Kamar')} · ${money(r.pricePerNight||r.price_per_night)} / malam</option>`).join('')}</select><button data-ib-hotel="${escapeHTML(id)}" ${!related.length?'disabled':''}>${selectedHotel?.sourceItem?.hotelId===id?'Ganti kamar':'Pilih hotel'}</button></div></div>`}).join('')||'<p>Belum ada hotel. Periksa koneksi API atau filter wilayah.</p>'}`;
 ie('ibHotelOptions').querySelectorAll('[data-ib-hotel]').forEach(b=>b.onclick=async()=>{const id=b.dataset.ibHotel,h=hotels.find(x=>String(x.hotelId||x.id)===id),roomId=ie('ibHotelOptions').querySelector(`[data-ib-room="${CSS.escape(id)}"]`).value;if(!h||jtDraftLocked())return;const current=planState.activities.find(a=>a.sourceItem?.type==='hotel'&&!a.orderId);const slot=await jtChooseSchedule({title:'check-in '+(h.name||'Hotel'),date:current?.date||idate(),minDate:idate(),maxDate:endDate(idate(),inights()),startTime:current?.startTime||'',endTime:current?.endTime||'',info:'Jam kedatangan yang Anda rencanakan; konfirmasi kebijakan check-in kepada JogjaStay.'});if(!slot||jtDraftLocked())return;const entry={type:'hotel',title:'Check-in '+(h.name||'Hotel'),date:slot.date,startTime:slot.startTime,endTime:slot.endTime,region:ihotelRegion(h),notes:'Jam agenda pilihan wisatawan; kebijakan check-in tetap milik JogjaStay',sourceItem:{type:'hotel',hotelId:id,roomId,checkIn:slot.date,checkOut:endDate(slot.date,inights()),guests:ipeople(),plannedStartTime:slot.startTime,plannedEndTime:slot.endTime}};const existing=planState.activities.findIndex(a=>a.sourceItem?.type==='hotel'&&!a.orderId);if(existing<0&&(planState.activities.length>=30||planState.activities.filter(a=>a.sourceItem&&!a.orderId).length>=12)){toast('Batas aktivitas atau layanan tercapai.');return}if(existing>=0)planState.activities.splice(existing,1,entry);else planState.activities.unshift(entry);window.JTPhase2IncludeScope?.('hotel');jtTimelineRefresh();await integratedRecommend(id)});
 const recommendations=integrated.recLoaded?integrated.rec:destinations.filter(d=>!match||idestinationRegion(d)===match);
 const budget=Number(ie('jtPrefBudget').value)||0;
 ie('ibWisataOptions').setAttribute('aria-busy',String(state.catalogLoading));
 ie('ibWisataOptions').innerHTML=state.catalogLoading&&!recommendations.length?jtSkeleton('Memuat wisata…',2):`<p class="ib-caption">${integrated.recLoaded?'Rekomendasi dari API Wisata berdasarkan wilayah hotel (bukan jarak tempuh).':'Pilihan destinasi dari katalog Wisata. Pilih hotel untuk rekomendasi wilayah.'}</p>${recommendations.slice(0,50).map(d=>{const src=photoURL(d.imageUrl||d.image_url||(Array.isArray(d.photos)?d.photos[0]:''));const price=Number(d.price||0);return `<div class="ib-attraction">${src?`<img loading="lazy" src="${escapeHTML(src)}" alt="${escapeHTML(d.name)}" width="480" height="320" decoding="async">`:''}<div><strong>${escapeHTML(d.name)}</strong><small>${escapeHTML(idestinationRegion(d)||d.region||'Wilayah tidak diketahui')}</small><span>${price?`${money(price)} / tiket (katalog)`:'Harga dicek saat quote'}</span></div><button data-ib-wisata="${escapeHTML(String(d.id))}">Tambah</button></div>`}).join('')||'<p>Tidak ada destinasi pada wilayah yang dipilih.</p>'}`;
 ie('ibWisataOptions').querySelectorAll('[data-ib-wisata]').forEach(b=>b.onclick=async()=>{const d=recommendations.find(x=>String(x.id)===b.dataset.ibWisata);if(!d||jtDraftLocked())return;const taken=planState.activities.filter(a=>a.sourceItem?.type==='wisata').length;const suggestedDay=Math.min(inights(),Math.floor(taken/2));const slot=await jtChooseSchedule({title:'wisata '+d.name,date:integrated.preferredDay||endDate(idate(),suggestedDay),minDate:jtPlanDays(planState.activities,idate(),endDate(idate(),inights()))[0].date,maxDate:jtPlanDays(planState.activities,idate(),endDate(idate(),inights())).at(-1).date,info:jtHoursInfo(d)});if(!slot||jtDraftLocked())return;integrated.preferredDay=null;const a={type:'wisata',title:d.name,date:slot.date,startTime:slot.startTime,endTime:slot.endTime,region:idestinationRegion(d),notes:'Jam agenda dipilih pengguna; bukan slot provider yang terkonfirmasi',sourceItem:{type:'wisata',destinationId:Number(d.id),visitDate:slot.date,quantity:ipeople(),tier:'base',plannedStartTime:slot.startTime,plannedEndTime:slot.endTime}};if(planState.activities.length>=30||planState.activities.filter(a=>a.sourceItem&&!a.orderId).length>=12){toast('Batas aktivitas atau layanan tercapai.');return}planState.activities.push(a);window.JTPhase2IncludeScope?.('wisata');jtTimelineRefresh();toast('Wisata ditambahkan ke itinerary — belum dipesan')});
 const transportBox=ie('ibTransportOptions');
 if(transportBox){
  const r=integrated.rental,opts=(list,current)=>list.map(([value,label])=>'<option value="'+escapeHTML(value)+'" '+(value===current?'selected':'')+'>'+escapeHTML(label)+'</option>').join('');
  const types=[['all','Semua kendaraan'],['motor','Motor'],['mobil','Mobil']];
  const categories=[['all','Semua kategori'],['matic','Matic'],['maxi','Maxi'],['retro','Retro'],['city-car','City car'],['hatchback','Hatchback'],['sedan','Sedan'],['mpv','MPV'],['suv','SUV'],['premium','Premium'],['van','Van']];
  transportBox.innerHTML='<p class="ib-caption">Katalog langsung JogjaTrans. Tanggal akhir termasuk hari sewa. Tarif dan stok merupakan simulasi akademik.</p>'+
   '<div class="ib-rental-filters"><label>Mulai sewa<input type="date" id="ibRentStart" min="'+dateStr(new Date())+'" value="'+escapeHTML(r.startDate||idate())+'"></label><label>Selesai sewa<input type="date" id="ibRentEnd" min="'+escapeHTML(r.startDate||idate())+'" value="'+escapeHTML(r.endDate||endDate(idate(),inights()))+'"></label><label>Jenis kendaraan<select id="ibRentType">'+opts(types,r.type)+'</select></label><label>Sopir<select id="ibRentDriver">'+opts([['false','Lepas kunci'],['true','Dengan sopir']],String(r.withDriver))+'</select></label><label>Kategori<select id="ibRentCategory">'+opts(categories,r.category)+'</select></label><button type="button" class="outlinewide ib-rental-submit" id="ibReloadVehicles" '+(integrated.vehicleLoading?'disabled':'')+'>Cari kendaraan & periksa stok</button></div>'+
   '<p class="ib-rental-status '+(integrated.vehicleError?'error':'')+'" role="status">'+escapeHTML(integrated.vehicleLoading?'Mengambil katalog JogjaTrans…':integrated.vehicleError|| (integrated.vehicleLoaded?integrated.vehicles.length+' model kendaraan ditemukan.':'Tentukan filter, lalu cari kendaraan.'))+'</p>'+
   '<div class="ib-rental-results">'+integrated.vehicles.map(v=>{
    const name=v.name||v.id,id=String(v.id),selected=planState.activities.some(a=>a.sourceItem?.type==='transport'&&a.sourceItem.vehicleId===id&&a.sourceItem.startDate===r.startDate&&a.sourceItem.endDate===r.endDate&&a.sourceItem.withDriver===r.withDriver);
    const disabled=selected||v.available!==true||Number(v.unitsAvailable)<1;
    return '<div class="ib-attraction"><div><strong>'+escapeHTML(name)+'</strong><small>'+escapeHTML([v.type,v.category,v.transmission,v.seats?String(v.seats)+' kursi':''].filter(Boolean).join(' · '))+'</small><span>'+money(v.dailyPrice)+' / hari'+(r.withDriver?' + sopir '+money(v.driverDailyPrice)+' / hari':'')+'</span><span><b>'+money(v.totalPrice)+'</b> · '+escapeHTML(String(v.days))+' hari · simulasi · '+escapeHTML(String(v.unitsAvailable))+' unit</span></div><button type="button" data-ib-vehicle="'+escapeHTML(id)+'" '+(disabled?'disabled':'')+'>'+(selected?'Dipilih':disabled?'Habis':'Pilih kendaraan')+'</button></div>';
   }).join('')+'</div>';
  for(const [id,key] of [['ibRentStart','startDate'],['ibRentEnd','endDate'],['ibRentType','type'],['ibRentDriver','withDriver'],['ibRentCategory','category']]){
   ie(id).onchange=()=>{r[key]=key==='withDriver'?ie(id).value==='true':ie(id).value;if(key==='type'&&r.type==='motor')r.withDriver=false;if(key==='withDriver'&&r.withDriver&&r.type==='motor')r.type='mobil';if(key==='type')r.category='all';integrated.vehicleRequest++;integrated.vehicleLoading=false;integrated.vehicleLoaded=false;integrated.vehicles=[];integrated.vehicleError='';integratedRender()};
  }
  ie('ibReloadVehicles').onclick=integratedLoadVehicles;
  transportBox.querySelectorAll('[data-ib-vehicle]').forEach(btn=>btn.onclick=async()=>{
   const v=integrated.vehicles.find(x=>String(x.id)===btn.dataset.ibVehicle);if(jtDraftLocked()||!v||v.available!==true||Number(v.unitsAvailable)<1)return;
   const chosen={...r};
   const slot=await jtChooseSchedule({title:'pengambilan '+(v.name||v.id),date:chosen.startDate,minDate:chosen.startDate,maxDate:chosen.startDate,info:'Jam pengambilan adalah rencana pribadi. Sewa mengikuti tanggal yang sudah diperiksa melalui JogjaTrans.'});if(!slot||jtDraftLocked())return;
   const item={type:'transport',vehicleId:String(v.id),startDate:chosen.startDate,endDate:chosen.endDate,withDriver:chosen.withDriver,plannedStartTime:slot.startTime,plannedEndTime:slot.endTime};
   if(planState.activities.some(a=>a.sourceItem?.type==='transport'&&a.sourceItem.vehicleId===item.vehicleId&&a.sourceItem.startDate===item.startDate&&a.sourceItem.endDate===item.endDate&&a.sourceItem.withDriver===item.withDriver)){toast('Kendaraan ini sudah dipilih untuk periode tersebut');return}
   if(planState.activities.length>=30){toast('Maksimal 30 aktivitas');return}
   planState.activities.push({type:'transport',title:'Sewa '+(v.name||v.id),date:chosen.startDate,startTime:slot.startTime,endTime:slot.endTime,notes:'Harga dan stok rental simulasi; '+(chosen.withDriver?'dengan sopir':'lepas kunci'),sourceItem:item});
   
   window.JTPhase2IncludeScope?.('transport');jtTimelineRefresh();toast('Kendaraan ditambahkan ke itinerary, belum dipesan');
  });
 }
 const acts=planState.activities;
 const days=jtPlanDays(acts,planState.startDate||idate(),planState.endDate||endDate(idate(),inights()));
 jtRenderTimeline(acts,days);
 const dayNav=ie('ibDayNav');
 dayNav.innerHTML='<a class="ib-day-link" href="#/itinerary">Semua hari</a>'+days.map((d,i)=>'<a class="ib-day-link" href="'+jtRouteHash('journey',i+1)+'" data-ib-day-link="'+(i+1)+'">Hari '+(i+1)+' <small>'+escapeHTML(jtFormatDate(d.date))+'</small></a>').join('');
 dayNav.querySelectorAll('a').forEach(a=>a.onclick=e=>{if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();page('journey',a.dataset.ibDayLink?Number(a.dataset.ibDayLink):null)});
 integratedApplyDayRoute();
 ie('ibDays').querySelectorAll('[data-jt-agenda-edit]').forEach(b=>b.onclick=()=>jtEditPersonalAgenda(Number(b.dataset.jtAgendaEdit)));
 ie('ibDays').querySelectorAll('[data-jt-agenda-remove]').forEach(b=>b.onclick=async()=>{const index=Number(b.dataset.jtAgendaRemove),a=acts[index];if(!a||a.orderId||jtDraftLocked())return;if(!await jtConfirmDialog('Hapus '+a.title+' dari agenda?'))return;if(jtDraftLocked()||acts[index]!==a||a.orderId)return;acts.splice(index,1);jtTimelineRefresh()});
 ie('ibDays').querySelectorAll('[data-ib-edit]').forEach(b=>b.onclick=async()=>{const a=acts[Number(b.dataset.ibEdit)];if(!a||a.orderId||jtDraftLocked())return;const slot=await jtChooseSchedule({title:a.title,date:a.date,minDate:days[0].date,maxDate:days.at(-1).date,startTime:a.startTime||'',endTime:a.endTime||'',info:a.type==='hotel'?'Pastikan jadwal sesuai kebijakan check-in penginapan.':a.type==='transport'?'Jam pengambilan adalah rencana pribadi; ikuti ketentuan JogjaTrans.':jtHoursInfo((state.destinations||[]).find(d=>String(d.id)===String(a.sourceItem?.destinationId)))});if(!slot||jtDraftLocked()||!jtMoveDate(a,slot.date))return;a.startTime=slot.startTime;a.endTime=slot.endTime;if(a.sourceItem){a.sourceItem.plannedStartTime=slot.startTime;a.sourceItem.plannedEndTime=slot.endTime}jtTimelineRefresh()});
 ie('ibDays').querySelectorAll('[data-ib-move]').forEach(el=>el.onchange=()=>{const a=acts[Number(el.dataset.ibMove)];if(a&&!jtDraftLocked()&&days.some(d=>d.date===el.value)&&jtMoveDate(a,el.value)){jtTimelineRefresh();page('journey',days.findIndex(d=>d.date===el.value)+1)}});
 ie('ibDays').querySelectorAll('[data-ib-order]').forEach(el=>el.onclick=()=>{if(!jtDraftLocked()&&jtSwapDay(acts,Number(el.dataset.ibOrder),Number(el.dataset.delta)))jtTimelineRefresh()});
 ie('ibDays').querySelectorAll('[data-ib-travel]').forEach(el=>el.onchange=()=>{if(jtDraftLocked())return;if(el.value!==''&&(!el.checkValidity()||!Number.isInteger(Number(el.value)))){toast('Isi menit 0–1440 atau kosongkan');return}jtSetTravelMinutes(acts[Number(el.dataset.ibTravel)],el.value);jtTimelineRefresh()});
 ie('ibDays').querySelectorAll('[data-ib-add-day]').forEach(el=>el.onclick=()=>{integrated.preferredDay=days[Number(el.dataset.ibAddDay)-1]?.date;document.querySelector('[data-ib-tab="wisata"]').click();ie('ibWisataOptions').scrollIntoView({block:'start'})});
 ie('ibCustomer').hidden=!integrated.quote?.available;
 jtRenderLegacyRecovery();
 const hasSelection=acts.some(a=>a.sourceItem&&!a.orderId);ie('ibQuote').hidden=!hasSelection;ie('ibSave').textContent=hasSelection?'Simpan itinerary':'Simpan rencana saja';ie('ibSave').classList.toggle('btn-primary',!hasSelection);ie('ibSave').disabled=jtDraftLocked();ie('ibQuote').disabled=jtDraftLocked()||!!TripState.quoting||state.cart.length>0;ie('jtAddAgenda').disabled=jtDraftLocked();
}
async function integratedRecommend(id){try{const r=await request('/api/recommendations?hotelId='+encodeURIComponent(id));integrated.rec=r.destinations||[];integrated.recLoaded=true;integratedRender();document.querySelector('[data-ib-tab="wisata"]').click();ie('ibHint').textContent=r.reason}catch(e){integrated.rec=[];integrated.recLoaded=false;integratedRender();ie('ibHint').textContent='Rekomendasi belum tersedia: '+e.message}}
async function integratedSave(){
 const acts=planState.activities;
 if(jtDraftLocked())throw Error('Rencana terkunci atau sedang dipulihkan.');
 jtInvalidateQuote();
 if(!planState.title.trim())planState.title='Perjalanan Jogja';
 const dates=acts.flatMap(a=>[a.date,...(a.sourceItem?.checkOut?[a.sourceItem.checkOut]:[]),...(a.sourceItem?.endDate?[a.sourceItem.endDate]:[])]).concat([idate(),endDate(idate(),inights())]).sort();
 planState.startDate=[planState.startDate,dates[0]].filter(Boolean).sort()[0];
 planState.endDate=[planState.endDate,dates.at(-1)].filter(Boolean).sort().at(-1);
 const draft=planDraft();const opts={method:planState.id?'PUT':'POST',headers:planState.id?{'X-Plan-Token':planState.accessToken}:{},body:JSON.stringify(draft)};
 TripState.saving=true;let res;try{res=await request(planState.id?'/api/itineraries/'+encodeURIComponent(planState.id):'/api/itineraries',opts)}finally{TripState.saving=false}
 const p=planState.id?res:res.itinerary;
 if(!planState.id){planState.id=p.id;planState.accessToken=res.accessToken}
 jtApplySavedPlan(p,planState.accessToken);
 localStorage.setItem('jt_plan_auth',JSON.stringify({id:planState.id,token:planState.accessToken}));
 jtCompleteLegacyMigration(p);
 $('#planInfo').textContent='Tersimpan · '+p.id;
 integratedRender();toast('Itinerary tersimpan secara mandiri');return p;
}
async function integratedQuote(){const btn=ie('ibQuote');if(TripState.quoting)return;TripState.quoting=true;btn.disabled=true;try{if(jtDraftLocked()||state.cart.length){toast('Selesaikan pemulihan pilihan atau status sebelumnya dahulu.');return}if(jtScopeMismatch()){toast('Terapkan perubahan cakupan pada preferensi sebelum memeriksa harga.');return}if(!planState.activities.some(a=>a.sourceItem&&!a.orderId)){toast('Tambahkan hotel, wisata, atau kendaraan yang belum dipesan');return}const before=JSON.stringify(TripState.preferences());await integratedSave();if(before!==JSON.stringify(TripState.preferences()))return;const generation=jtPlanQuoteGeneration,id=planState.id,snapshot=JSON.stringify(planDraft());const q=await request(`/api/itineraries/${encodeURIComponent(id)}/quote`,{method:'POST',headers:{'X-Plan-Token':planState.accessToken},body:'{}'});if(generation!==jtPlanQuoteGeneration||id!==planState.id||snapshot!==JSON.stringify(planDraft())||before!==JSON.stringify(TripState.preferences())||jtDraftLocked()){toast('Pilihan berubah saat harga diperiksa. Periksa ulang.');return}integrated.quote=q;jtI5QuoteRevision++;const eventHint=ie('jtEventHint');if(eventHint)eventHint.textContent=q.eventFingerprint?'Pemeriksaan perubahan provider aktif untuk quote ini.':'Event feed belum aktif; periksa ketersediaan melalui API.';const limit=Number(ie('jtPrefBudget').value)||0;const over=limit>0&&q.total>limit;ie('ibQuoteResult').innerHTML=`<div class="ib-cost"><h4>Rincian harga dari API</h4>${q.items.map(x=>`<div class="price-row"><span>${escapeHTML(x.title)} ${x.error?'<small>· '+escapeHTML(x.error)+'</small>':''}</span><strong>${x.available?money(x.amount):'Tidak tersedia'}</strong></div>`).join('')}<div class="price-row total"><span>Total sebelum diskon</span><strong>${money(q.total)}</strong></div>${over?'<p class="sync-error">Melebihi budget. Ubah pilihan layanan sebelum checkout.</p>':''}<small>Harga belum termasuk diskon curated package; quote akan diperiksa lagi saat booking.</small></div>`;q.available=!over&&q.available;ie('ibCustomer').hidden=!q.available;toast(q.available?'Harga terbaru berhasil diperiksa':'Periksa ketersediaan atau budget')}catch(e){integrated.quote=null;ie('ibCustomer').hidden=true;toast(e.message)}finally{TripState.quoting=false;btn.disabled=jtDraftLocked()||state.cart.length>0;window.JTInteropI5Mounted?.refresh('plan')}}
async function integratedBook(){if(jtDraftLocked()||jtScopeMismatch()||state.cart.length||!integrated.quote?.available)return;if(!ie('ibName').value.trim()||!ie('ibEmail').value.includes('@')||(planState.activities.some(x=>x.sourceItem?.type==='transport')&&!/^[+0-9 ()-]{9,20}$/.test(ie('ibPhone').value.trim()))){toast('Lengkapi nama dan email');return}const approvedQuote=integrated.quote,approvedId=planState.id;if(!await jtConfirmDialog('Konfirmasi booking demo ke penyedia? Rental JogjaTrans merupakan simulasi.'))return;if(jtDraftLocked()||jtScopeMismatch()||state.cart.length||approvedQuote!==integrated.quote||approvedId!==planState.id)return;const b=ie('ibBook');b.disabled=true;try{const res=await request(`/api/itineraries/${encodeURIComponent(planState.id)}/book`,{method:'POST',headers:{'X-Plan-Token':planState.accessToken},body:JSON.stringify({customer:{name:ie('ibName').value,email:ie('ibEmail').value,phone:ie('ibPhone').value}})});state.orders.unshift({id:res.order.id,token:res.accessToken});localStorage.setItem('jt_orders',JSON.stringify(state.orders));planState.activities=res.itinerary?.activities||planState.activities;integrated.quote=null;integratedRender();ie('ibQuoteResult').innerHTML=`<div class="ib-cost"><h4>Pesanan ${escapeHTML(res.order.id)} · ${escapeHTML(res.order.status)}</h4><p>Referensi tercatat. Periksa detail dan sinkronisasi pada halaman Pesanan.</p></div>`;$('#lookupId').value=res.order.id;$('#lookupToken').value=res.accessToken;toast('Pesanan '+res.order.status+'. Jangan checkout ulang saat status UNKNOWN.')}catch(e){toast(e.message+' — Jika status tidak pasti, jangan checkout ulang; periksa order penyedia.')}finally{b.disabled=false}}
async function integratedSync(){if(TripState.saving||TripState.quoting)return;if(!planState.id){toast('Simpan itinerary terlebih dahulu');return}try{const r=await request(`/api/itineraries/${encodeURIComponent(planState.id)}/sync`,{method:'POST',headers:{'X-Plan-Token':planState.accessToken},body:'{}'});planState.activities=r.itinerary.activities;jtTimelineRefresh();toast('Status booking diperiksa kembali ke penyedia')}catch(e){toast(e.message)}}
integratedInit();
// Scope is a preference, never a destructive removal of existing reservations.
// Main catalog is asynchronous. Refresh the integrated selection once loaded.
const oldRenderCatalog=renderCatalog;
renderCatalog=function(){oldRenderCatalog();if(ie('ibHotelOptions'))integratedRender()};

// I5: local draft only. The plan token and customer fields never enter the preview.
let jtI5QuoteRevision=0;
window.JTInteropI5Plan=()=>({id:planState.id,planToken:planState.accessToken,quoteRevision:jtI5QuoteRevision,items:planState.activities.filter(a=>a.sourceItem&&!a.orderId).map(a=>({...a.sourceItem})),quote:integrated.quote?{total:integrated.quote.total,items:integrated.quote.items,available:integrated.quote.available}:null});
const jtI5IntegratedRender=integratedRender;
integratedRender=function(){const value=jtI5IntegratedRender.apply(this,arguments);window.JTInteropI5Mounted?.refresh('plan');return value};
