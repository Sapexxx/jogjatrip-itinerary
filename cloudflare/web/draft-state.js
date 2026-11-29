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
