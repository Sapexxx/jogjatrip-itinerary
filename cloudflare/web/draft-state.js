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
restorePlan();

/** Reopen the same owner-authorized saved plan, not a copied new order. */
async function jtOpenReviewedSavedPlan(p,token){
 const blocked=()=>jtDraftLocked()||TripState.quoting||TripState.legacyPending||state.cart.length>0||planState.activities.some(a=>a.orderId)||jtJournalLocked('plan:'+p.id);
 if(!p?.id||typeof token!=='string'||!Array.isArray(p.activities)||p.activities.some(a=>a.orderId)||blocked())return false;
 const snapshot=JSON.stringify(planDraft()),oldId=planState.id;
 if(!await window.JTUXDialog.confirm('Buka rencana tersimpan ini di Itinerary? Simpan rencana aktif dahulu. Semua layanan di jalur itinerary dianggap wajib; untuk add-on opsional, rakit kembali di package builder. Harga wajib diperiksa ulang.'))return false;
 if(blocked()||oldId!==planState.id||snapshot!==JSON.stringify(planDraft()))return false;
 // Persist the same reference before changing the active view; storage errors abort.
 localStorage.setItem('jt_plan_auth',JSON.stringify({id:p.id,token}));
 jtApplySavedPlan(p,token);for(const a of p.activities)if(a.sourceItem)window.JTPhase2IncludeScope?.(a.sourceItem.type);
 $('#planInfo').textContent='Rencana tersimpan · '+p.id;jtTimelineRefresh();page('journey');return true;
}
