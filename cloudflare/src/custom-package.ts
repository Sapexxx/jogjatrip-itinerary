import type {WorkerEnv} from './types.ts';
import {fail,asDate,validTime,validateItem} from './core.ts';
import {availability} from './provider.ts';
import {checkout03Enabled,validLineLimits,singleServiceEnabled} from './contract03-checkout.ts';
// Read-only price review. Never accept client prices, payment fields, or customer data.
export function discountFor(env:Pick<WorkerEnv,'CUSTOM_BUNDLE_DISCOUNT_PERCENT_2'|'CUSTOM_BUNDLE_DISCOUNT_PERCENT_3'|'INTEROP_CONTRACT03_PRICING_ENABLED'>,types:number,subtotal:number){
 if(env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')return 0;
 const raw=types===3?env.CUSTOM_BUNDLE_DISCOUNT_PERCENT_3:env.CUSTOM_BUNDLE_DISCOUNT_PERCENT_2;
 if(raw===undefined||raw==='')return 0;
 if(!/^\d{1,2}$/.test(raw)||Number(raw)>50)fail(503,'Konfigurasi diskon paket belum valid');
 return Math.floor(subtotal*Number(raw)/100);
}
export function validateCustomSelection(input:any,multi=false,single=false){
 const primary=input?.primaryKind,optionB=primary!==undefined;
 if(optionB&&(!single||!multi||!['hotel','wisata','transport'].includes(primary)))fail(400,'Satu Layanan belum aktif atau jenis tidak valid');
 if(!input||Object.keys(input).some(k=>!['items',...(optionB?['primaryKind']:[])].includes(k))||!Array.isArray(input.items)||input.items.length<(optionB?1:2)||input.items.length>(multi?9:12))fail(400,multi?'Pilih layanan sesuai batas maksimal sembilan':'Pilih 2–12 komponen paket');
 if(optionB&&input.items[0]?.type!==primary)fail(400,'Baris pertama harus layanan utama');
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
 if(!optionB&&kinds.size<2)fail(400,'Paket memerlukan minimal dua jenis layanan');return {items:input.items,kinds,primaryKind:optionB?primary:undefined};
}
export async function quoteCustomPackage(env:WorkerEnv,input:any,lookup=availability){
 const {items,kinds,primaryKind}=validateCustomSelection(input,checkout03Enabled(env),singleServiceEnabled(env));
 const rows=await Promise.all(items.map(async (item:any,index:number)=>{try{const amount=await lookup(env,item);if(!Number.isSafeInteger(amount)||amount<0)throw Error('invalid price');return {item,componentId:'slot-'+(index+1),required:primaryKind===undefined||index===0,...(primaryKind!==undefined&&index>0?{addOnId:'single-addon-'+index}:{}),available:true,amount}}catch{return {item,componentId:'slot-'+(index+1),required:primaryKind===undefined||index===0,...(primaryKind!==undefined&&index>0?{addOnId:'single-addon-'+index}:{}),available:false,amount:0,error:'Harga atau stok tidak dapat diverifikasi'}}}));
 const available=rows.every(x=>x.available),subtotal=rows.reduce((sum,x)=>sum+x.amount,0);
 if(!Number.isSafeInteger(subtotal))fail(502,'Total harga tidak valid');
 const bundleDiscount=available&&primaryKind===undefined?discountFor(env,kinds.size,subtotal):0;
 const mainSubtotal=primaryKind===undefined?subtotal:rows[0].amount;
 return {packageId:'custom',...(primaryKind!==undefined?{primaryKind}:{}),available,items:rows,pricing:{componentsSubtotal:mainSubtotal,addOnsSubtotal:subtotal-mainSubtotal,bundleDiscount,appliedDiscount:bundleDiscount,total:subtotal-bundleDiscount},warnings:rows.filter(x=>!x.available).map(x=>x.componentId+': tidak tersedia'),currency:'IDR',note:primaryKind!==undefined?'Quote satu layanan dan add-on opsional; tanpa diskon atau biaya. Stok belum ditahan.':'Quote saja, stok belum ditahan; diskon bersyarat. Tidak ada booking atau pembayaran.'};
}
