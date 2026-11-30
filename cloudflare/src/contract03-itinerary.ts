/** Read-through itinerary projection from durable checkout journals.
 * No duplicate legacy orders, no provider mutation, no fabricated booking ID.
 */
import type {WorkerEnv,D1Binding,ServiceItem} from './types.ts';
import {createInteropJournal,JournalError} from './interop-journal.ts';
import {projectStoredCheckout} from './interop-gateway.ts';
import type {PublicItemStatus} from './interop-gateway.ts';
import type {SelectionView} from './contract03-selection.ts';
function publicFields(line:PublicItemStatus,orderId:string,excluded:boolean){
 const {state,lineId,reservationState,paymentState,refundState,refundAmount,cancellationState,providerPaymentState,voucher}=line;
 return {orderId,lineId,bookingStatus:excluded?'EXCLUDED':state,reservationState,paymentState,...(excluded?{excludedFromPayment:true,payableAmount:0}:{}),...(refundState?{refundState}:{}),...(refundAmount!==undefined?{refundAmount}:{}),...(cancellationState?{cancellationState}:{}),...(providerPaymentState?{providerPaymentState}:{}),...(state==='CONFIRMED'&&voucher?{voucherCode:voucher.code}:{}),syncError:state==='UNKNOWN'||state==='IN_FLIGHT'?'Status provider belum pasti; jangan memesan ulang.':''};
}
export async function projectOwnedPlan(env:WorkerEnv,p:any){
 if(!p.orderLock||!/^I5_[a-f0-9]{64}$/.test(p.orderLock))return null;
 const view=await createInteropJournal(env.DB).readPlanCheckout(p.id,p.orderLock);
 if(!view)return null;
 const ids=view.checkout.intent.items.map(i=>i.activityId);
 if(ids.some(id=>!id)||new Set(ids).size!==ids.length||ids.some(id=>p.activities.filter((a:any)=>a.id===id).length!==1))
  return {...p,checkoutSyncStatus:'MAPPING_UNVERIFIED',checkoutOrderId:view.checkout.orderId,checkoutNotice:'Pemetaan aktivitas belum terverifikasi; jangan checkout ulang.'};
 const snapshot=await projectStoredCheckout(env.DB,view),excluded=new Set(view.selection?.accepted?view.selection.excluded:[]);
 return {...p,checkoutSyncStatus:snapshot.status,checkoutOrderId:snapshot.orderId,activities:p.activities.map((a:any)=>{
  const i=ids.indexOf(a.id);if(i<0)return a;
  if(a.sourceItem?.type!==view.checkout.intent.items[i].item.type)throw new JournalError('PLAN_MAPPING_CONFLICT',409);
  const {providerBookingId,voucherCode,refundAmount,refundState,cancellationState,providerPaymentState,...rest}=a;
  return {...rest,...publicFields(snapshot.items[i],snapshot.orderId,excluded.has(i))};
 })};
}
export async function checkoutItinerary(db:D1Binding,view:SelectionView){
 const c=view.checkout;if(c.intent.contractVersion!=='0.3.0')throw new JournalError('ITINERARY_SCOPE_UNSUPPORTED',409);
 const snapshot=await projectStoredCheckout(db,view),excluded=new Set(view.selection?.accepted?view.selection.excluded:[]);
 const activities=c.intent.items.map((row,index)=>{
  const item=row.item as ServiceItem&{plannedStartTime?:string;plannedEndTime?:string},offer=c.offers[index];
  return {id:row.activityId??snapshot.items[index].lineId,type:item.type,title:item.type==='hotel'?'Penginapan':item.type==='transport'?'Transportasi':'Wisata',date:offer.period.startDate,endDate:offer.period.endDate,startTime:item.plannedStartTime??null,endTime:item.plannedEndTime??null,amount:offer.totalPrice,...publicFields(snapshot.items[index],c.orderId,excluded.has(index))};
 }).sort((a,b)=>a.date.localeCompare(b.date)||String(a.startTime??'').localeCompare(String(b.startTime??'')));
 return {orderId:c.orderId,correlationId:c.externalRef,status:snapshot.orderStatus,source:c.intent.source.kind,activities,note:'Jadwal adalah rencana pengguna; status mengikuti jurnal provider. Bukan reservasi baru.'};
}
