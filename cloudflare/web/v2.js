'use strict';
// Itinerary Jogja owns the itinerary plan. Hotel/Wisata own bookings and availability.
const planState=TripState.draft;
const safeText=s=>escapeHTML(String(s??''));
// Metadata and agenda share the same draft object, not hidden duplicate form controls.
function planDraft(){return {title:planState.title.trim()||'Perjalanan Jogja',startDate:planState.startDate||tripDate(),endDate:planState.endDate||endDate(tripDate(),nights()),activities:planState.activities.map(({id,type,title,date,startTime,endTime,region,notes,providerBookingId,sourceItem,orderId,bookingStatus,syncError})=>({id,type,title,date,startTime,endTime,region,notes,providerBookingId,sourceItem:sourceItem?{...sourceItem,plannedStartTime:startTime,plannedEndTime:endTime}:undefined,orderId,bookingStatus,syncError}))}}
function jtApplySavedPlan(p,token){planState.id=p.id;planState.accessToken=token;planState.title=p.title||'Perjalanan Jogja';planState.startDate=p.startDate;planState.endDate=p.endDate;planState.activities=p.activities||[];}
async function restorePlan(){
 try{const auth=JSON.parse(localStorage.getItem('jt_plan_auth')||'null');if(!auth)return;TripState.restoring=true;
 const p=await request('/api/itineraries/'+encodeURIComponent(auth.id),{headers:{'X-Plan-Token':auth.token}});jtApplySavedPlan(p,auth.token);$('#planInfo').textContent='Rencana tersimpan · '+p.id;
 }catch(e){TripState.restoreFailed=true;$('#planInfo').textContent='Rencana lama tidak dapat dimuat: '+e.message+'. Muat ulang untuk mencoba kembali.'}
 finally{TripState.restoring=false;if(typeof integratedRender==='function')integratedRender()}
}
$('#syncBtn').onclick=async()=>{const id=$('#lookupId').value.trim(),secret=$('#lookupToken').value.trim();if(!id||!secret){toast('Pilih pesanan dan gunakan token aksesnya');return}const btn=$('#syncBtn');btn.disabled=true;btn.textContent='Memeriksa provider...';try{const data=await request('/api/orders/'+encodeURIComponent(id)+'/sync',{method:'POST',headers:{'X-Order-Token':secret}});const o=data.order;$('#lookupResult').innerHTML=`<div class="ordercard"><h3>${safeText(o.id)} <span class="status ${safeText(o.status)}">${safeText(o.status)}</span></h3><p>Terakhir diperiksa: ${safeText(o.lastSyncedAt||'—')}</p>${o.items.map(x=>`<div class="price-row"><div><strong>${safeText(x.item.type.toUpperCase())}</strong><br><small>${safeText(x.bookingId||'Belum ada referensi')}<br>${safeText(x.item?.plannedStartTime&&x.item?.plannedEndTime?x.item.plannedStartTime+'–'+x.item.plannedEndTime+' WIB (rencana)':'Jam rencana tidak tercatat')}</small>${x.syncError?`<p class="sync-error">${uiIcon("info")} ${safeText(x.syncError)}</p>`:`<p class="help-text">Status asli: ${safeText(x.rawStatus||'—')}</p>`}</div><span class="status ${safeText(x.status)}">${safeText(x.status)}</span></div>`).join('')}<div class="price-row total"><span>Total komponen terkonfirmasi</span><strong>${money(o.total)}</strong></div></div>`;if(o.items.some(x=>['DECLINED','CANCELLED','FAILED'].includes(x.status))){$('#lookupResult').insertAdjacentHTML('beforeend','<div class="plan-alert"><strong>Agenda perjalanan perlu ditinjau</strong><p>Ada reservasi yang ditolak/dibatalkan. Periksa agenda dinamis dan alternatif; tidak ada pembatalan otomatis ke penyedia lain.</p></div>')}toast('Status diperiksa ke provider. Lihat hasil per item.')}catch(e){toast(e.message)}finally{btn.disabled=false;btn.textContent='Sinkronkan dari Hotel / Wisata'}};
restorePlan();
// Refresh visible order details at a low frequency while user is on the orders page.
// The Go backend checks source-of-truth provider status, not a cached frontend guess.
setInterval(()=>{
 if(document.visibilityState==='visible' && $('#orders').classList.contains('active') && $('#lookupId').value && $('#lookupToken').value){
  lookup().catch(()=>{});
 }
},90000);
