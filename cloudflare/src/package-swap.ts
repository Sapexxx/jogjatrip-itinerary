import type {WorkerEnv} from './types.ts';
import {asDate,addDays,fail,regionFromFields} from './core.ts';
import {catalog,availability} from './provider.ts';
import {expand} from './packages.ts';
const id=(x:any)=>String(x??'');
const tier=(x:any)=>String(x?.roomType??x?.type??'').trim().toLowerCase();
function validateDate(body:any){if(!body||!asDate(body.startDate)||!Number.isSafeInteger(body.guests)||body.guests<1||body.guests>20)fail(400,'Tanggal atau jumlah tamu tidak valid')}
function hotelId(x:any){return id(x.hotelId??x.hotel_id??x.id)}
function roomId(x:any){return id(x.roomId??x.id)}
function region(x:any){try{return regionFromFields(x.city,x.region,x.area)}catch{return ''}}
export function eligibleSwapPool(p:any,hotels:any[],rooms:any[],guests:number){
 const component=p.components.filter(c=>c.kind==='hotel'&&c.required);
 if(component.length!==1)return [];
 const c=component[0],h=hotels.find(x=>hotelId(x)===c.hotelId),r=rooms.find(x=>hotelId(x)===c.hotelId&&roomId(x)===c.roomId);
 const area=h&&region(h),klass=tier(r);
 if(!area||!klass)return [];
 return hotels.filter(x=>region(x)===area).flatMap(x=>rooms.filter(y=>hotelId(y)===hotelId(x)&&roomId(y)&&tier(y)===klass&&Number.isFinite(Number(y.capacity))&&Number(y.capacity)>=guests&&(hotelId(x)!==c.hotelId||roomId(y)!==c.roomId)).map(y=>({hotelId:hotelId(x),roomId:roomId(y),name:String(x.name||x.hotelName||'Hotel'),roomType:String(y.roomType||y.type),component:c}))).sort((a,b)=>a.hotelId.localeCompare(b.hotelId)||a.roomId.localeCompare(b.roomId));
}
async function pool(env:WorkerEnv,p:any,guests:number){const [h,r]=await Promise.all([catalog(env,'hotels','',new URLSearchParams()),catalog(env,'rooms','',new URLSearchParams())]);return eligibleSwapPool(p,h.items,r.items,guests)}
const itemFor=(c:any,body:any,hotelId:string,roomId:string)=>{const checkIn=addDays(body.startDate,c.dayOffset);return {type:'hotel',hotelId,roomId,checkIn,checkOut:addDays(checkIn,c.nights),guests:body.guests}};
export async function packageHotelAlternatives(env:WorkerEnv,p:any,body:any){
 validateDate(body);const entries=await pool(env,p,body.guests),c=p.components.find(x=>x.kind==='hotel'&&x.required);let original:number|null=null;
 if(c)try{const price=await availability(env,itemFor(c,body,c.hotelId,c.roomId));if(Number.isSafeInteger(price)&&price>=0)original=price}catch{}
 const alternatives=await Promise.all(entries.slice(0,5).map(async x=>{const {component,...safe}=x;try{const amount=await availability(env,itemFor(component,body,x.hotelId,x.roomId));if(!Number.isSafeInteger(amount)||amount<0)throw Error('price');return {...safe,available:true,amount,delta:original===null?null:amount-original}}catch{return {...safe,available:false,amount:null,delta:null}}}));
 return {packageId:p.id,originalAmount:original,alternatives,note:'Perbandingan quote saja, stok belum ditahan.'};
}
export async function quotePackageWithSwap(env:WorkerEnv,p:any,body:any){
 if(body?.hotelSwap===undefined)return expand(env,p,body);
 validateDate(body);const s=body.hotelSwap;
 if(!s||Object.keys(s).length!==2||typeof s.hotelId!=='string'||typeof s.roomId!=='string')fail(400,'Pilihan hotel pengganti tidak valid');
 const match=(await pool(env,p,body.guests)).find(x=>x.hotelId===s.hotelId&&x.roomId===s.roomId);if(!match)fail(409,'Hotel pengganti tidak sesuai wilayah atau tipe kamar');
 const template={...p,components:p.components.map(c=>c.id===match.component.id?{...c,hotelId:s.hotelId,roomId:s.roomId}:c)};
 const q=await expand(env,template,body);return {...q,hotelSwap:{hotelId:s.hotelId,roomId:s.roomId},note:'Hotel pengganti dipilih pengguna; diskon masih bersyarat; stok belum ditahan.'};
}


/** Calendar preview only. Offer a verified same-tier replacement, never reserve
 * or silently substitute a customer's selection. Fail closed on missing data.
 */
export async function calendarPackageDay(env:WorkerEnv,p:any,body:any,quote=quotePackageWithSwap,alternatives=packageHotelAlternatives){
 validateDate(body);
 const original=await quote(env,p,body);
 if(original.available)return {state:'available',quote:original};
 const failed=original.items.filter(x=>!x.available);
 if(body.hotelSwap||failed.length!==1||failed[0].item.type!=='hotel'||!failed[0].required)return {state:'unavailable',quote:original};
 const candidates=(await alternatives(env,p,body)).alternatives.filter(x=>x.available&&Number.isSafeInteger(x.amount)&&x.amount>=0).sort((a,b)=>a.amount-b.amount||a.hotelId.localeCompare(b.hotelId)||a.roomId.localeCompare(b.roomId));
 for(const row of candidates.slice(0,3)){
  const swap={hotelId:row.hotelId,roomId:row.roomId};
  const q=await quote(env,p,{...body,hotelSwap:swap});
  if(q.available)return {state:'replacement',quote:q,replacement:{...swap,name:row.name,roomType:row.roomType}};
 }
 return {state:'unavailable',quote:original};
}
