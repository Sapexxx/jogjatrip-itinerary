import type {WorkerEnv} from './types.ts';
import {fail,asDate,validTime,validateItem} from './core.ts';
import {availability} from './provider.ts';
import {checkout03Enabled,validLineLimits} from './contract03-checkout.ts';
// Read-only price review. Never accept client prices, payment fields, or customer data.
export function discountFor(env:Pick<WorkerEnv,'CUSTOM_BUNDLE_DISCOUNT_PERCENT_2'|'CUSTOM_BUNDLE_DISCOUNT_PERCENT_3'|'INTEROP_CONTRACT03_PRICING_ENABLED'>,types:number,subtotal:number){
 if(env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')return 0;
 const raw=types===3?env.CUSTOM_BUNDLE_DISCOUNT_PERCENT_3:env.CUSTOM_BUNDLE_DISCOUNT_PERCENT_2;
 if(raw===undefined||raw==='')return 0;
 if(!/^\d{1,2}$/.test(raw)||Number(raw)>50)fail(503,'Konfigurasi diskon paket belum valid');
 return Math.floor(subtotal*Number(raw)/100);
}
export function validateCustomSelection(input:any,multi=false){
 if(!input||Object.keys(input).some(k=>!['items'].includes(k))||!Array.isArray(input.items)||input.items.length<2||input.items.length>(multi?9:12))fail(400,multi?'Pilih 2–9 komponen paket':'Pilih 2–12 komponen paket');
 if(multi&&!validLineLimits(input.items))fail(400,'Maksimal tiga kamar, tiga kendaraan dan sembilan layanan total');
 const kinds=new Set<string>(),keys=new Set<string>();
 for(const it of input.items){
  validateItem(it);
  const allowed=it.type==='hotel'?['type','hotelId','roomId','checkIn','checkOut','guests']:it.type==='wisata'?['type','destinationId','visitDate','quantity','tier']:['type','vehicleId','startDate','endDate','withDriver'];
  if(Object.keys(it).some(k=>![...allowed,'plannedStartTime','plannedEndTime'].includes(k)))fail(400,'Atribut komponen tidak diizinkan');
  if(!it.plannedStartTime||!validTime(it.plannedStartTime,it.plannedEndTime))fail(400,'Jadwal komponen wajib lengkap');
  const key=JSON.stringify(allowed.map(k=>it[k]));if(keys.has(key))fail(400,'Komponen duplikat');keys.add(key);kinds.add(it.type);
  const id=it.type==='hotel'?[it.hotelId,it.roomId]:it.type==='transport'?[it.vehicleId]:[];
  if(id.some(v=>typeof v!=='string'||v.length>100||!/^[A-Za-z0-9_-]+$/.test(v)))fail(400,'ID penyedia tidak valid');
  if(it.type==='hotel'&&!Number.isSafeInteger(it.guests)||it.type==='wisata'&&(!Number.isSafeInteger(it.quantity)||!Number.isSafeInteger(it.destinationId)))fail(400,'Jumlah tidak valid');
 }
 if(kinds.size<2)fail(400,'Paket memerlukan minimal dua jenis layanan');return {items:input.items,kinds};
}
export async function quoteCustomPackage(env:WorkerEnv,input:any,lookup=availability){
 const {items,kinds}=validateCustomSelection(input,checkout03Enabled(env));
 const rows=await Promise.all(items.map(async (item:any,index:number)=>{try{const amount=await lookup(env,item);if(!Number.isSafeInteger(amount)||amount<0)throw Error('invalid price');return {item,componentId:'slot-'+(index+1),required:true,available:true,amount}}catch{return {item,componentId:'slot-'+(index+1),required:true,available:false,amount:0,error:'Harga atau stok tidak dapat diverifikasi'}}}));
 const available=rows.every(x=>x.available),subtotal=rows.reduce((sum,x)=>sum+x.amount,0);
 if(!Number.isSafeInteger(subtotal))fail(502,'Total harga tidak valid');
 const bundleDiscount=available?discountFor(env,kinds.size,subtotal):0;
 return {packageId:'custom',available,items:rows,pricing:{componentsSubtotal:subtotal,addOnsSubtotal:0,bundleDiscount,appliedDiscount:bundleDiscount,total:subtotal-bundleDiscount},warnings:rows.filter(x=>!x.available).map(x=>x.componentId+': tidak tersedia'),currency:'IDR',note:'Quote saja, stok belum ditahan; diskon bersyarat. Tidak ada booking atau pembayaran.'};
}
