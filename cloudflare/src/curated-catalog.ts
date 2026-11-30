import type {WorkerEnv} from './types.ts';
import {regionFromFields,regionConcept,sha256,fail} from './core.ts';
import {catalog} from './provider.ts';
import {templates} from './packages.ts';
// Editorial recipes, not hardcoded provider IDs. Materialize only against current catalog.
// A content-addressed ID pins the concrete choices: catalog drift cannot silently swap a product.
const regions=['Kota Yogyakarta','Sleman','Bantul','Gunungkidul','Kulon Progo'];
const themeRules={
 budaya:/budaya|sejarah|candi|keraton|heritage|tradisi/i,alam:/alam|gunung|bukit|hutan|air|goa|gua/i,pantai:/pantai|beach/i,kuliner:/kuliner|makan|pasar/i,keluarga:/keluarga|taman|zoo/i,museum:/museum|seni|galeri/i,petualangan:/petualangan|adventure|rafting|jip/i
};
const recipes=[
 ['kota-kuliner','Kota, Kuliner & Malioboro',0,'kuliner',1,'hemat'],
 ['kota-museum','Seni & Museum Kota',0,'museum',2,'standar'],
 ['kota-keluarga','Keluarga Santai di Kota',0,'keluarga',2,'standar'],
 ['kota-hemat','Hemat Akhir Pekan',0,'budaya',1,'hemat'],
 ['sleman-candi','Candi & Budaya Sleman',1,'budaya',2,'standar'],
 ['sleman-merapi','Alam & Lereng Merapi',1,'alam',2,'standar'],
 ['sleman-keluarga','Liburan Keluarga Sleman',1,'keluarga',1,'hemat'],
 ['gunungkidul-pantai','Pantai Gunungkidul',3,'pantai',2,'standar'],
 ['gunungkidul-alam','Petualangan Gunungkidul',3,'petualangan',2,'standar'],
 ['bantul-kriya','Kriya Bantul',2,'budaya',2,'standar'],
 ['bantul-pantai','Pesisir Bantul',2,'pantai',1,'hemat'],
 ['kulonprogo-alam','Bukit & Alam Kulon Progo',4,'alam',2,'standar'],
 ['kulonprogo-pantai','Pantai Kulon Progo',4,'pantai',1,'hemat'],
 ['sleman-premium','Retret Alam Sleman',1,'alam',4,'premium'],
 ['kota-heritage','Warisan Jawa 5 Hari',0,'budaya',4,'premium'],
 ['gunungkidul-retret','Retret Pantai 7 Hari',3,'pantai',6,'premium']
] as const;
const id=(v:any)=>String(v??'');
const safe=(v:string)=>/^[A-Za-z0-9_-]{1,60}$/.test(v);
const price=(v:any)=>v!==null&&v!==undefined&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
function area(x:any){try{return regionFromFields(x.city,x.region,x.area)}catch{return ''}}
function tags(d:any){return Object.entries(themeRules).filter(([,r])=>r.test([d.name,d.category,d.description].join(' '))).map(([k])=>k)}
function pct(env:WorkerEnv){if(env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')return 0;const v=env.CUSTOM_BUNDLE_DISCOUNT_PERCENT_2;return typeof v==='string'&&/^\d{1,2}$/.test(v)&&Number(v)<=50?Number(v):0}
export async function materializeCurated(env:WorkerEnv,hotels:any[],rooms:any[],destinations:any[],guests=2){
 if(![hotels,rooms,destinations].every(Array.isArray)||!Number.isSafeInteger(guests)||guests<1||guests>20)fail(400,'Katalog atau jumlah tamu tidak valid');
 const hId=(h:any)=>id(h.hotelId??h.id),rId=(r:any)=>id(r.roomId??r.id),rHotel=(r:any)=>id(r.hotelId??r.hotel_id);
 const hotelMap=new Map(hotels.filter(h=>safe(hId(h))&&area(h)).map(h=>[hId(h),h]));
 const validRooms=rooms.filter(r=>safe(rId(r))&&hotelMap.has(rHotel(r))&&Number.isSafeInteger(Number(r.capacity))&&Number(r.capacity)>=guests&&price(r.pricePerNight??r.price_per_night)!==null);
 const validDest=destinations.filter(d=>Number.isSafeInteger(Number(d.id))&&Number(d.id)>0&&d.name&&area(d)&&price(d.price??d.priceFrom)!==null);
 const out:any[]=[];
 // Keep legacy templates only if required references are present; remove unverified optional extras.
 for(const p of templates){
  if(!p.components.every(c=>c.kind==='hotel'?validRooms.some(r=>rHotel(r)===c.hotelId&&rId(r)===c.roomId):validDest.some(d=>Number(d.id)===c.destinationId)))continue;
  out.push({...p,addOns:p.addOns.filter(a=>a.kind==='native'),catalogVerified:true,tier:p.id==='jogja-premium'?'premium':'standar'});
 }
 for(const [slug,name,ri,theme,nights,tier] of recipes){
  const region=regions[ri],rs=validRooms.filter(r=>area(hotelMap.get(rHotel(r)))===region).sort((a,b)=>Number(a.pricePerNight??a.price_per_night)-Number(b.pricePerNight??b.price_per_night)||rId(a).localeCompare(rId(b)));
  const ds=validDest.filter(d=>area(d)===region&&tags(d).includes(theme)).sort((a,b)=>Number(a.id)-Number(b.id));
  if(!rs.length||!ds.length)continue;
  const r=rs[tier==='premium'?rs.length-1:tier==='standar'?Math.floor((rs.length-1)/2):0],d=ds[0];
  const components=[{id:'stay',kind:'hotel',required:true,dayOffset:0,hotelId:rHotel(r),roomId:rId(r),nights,slot:'swap'},{id:'visit',kind:'wisata',required:true,dayOffset:Math.min(1,nights-1),destinationId:Number(d.id),tier:'base',qty:0,slot:'fixed'}];
  const bundleDiscount={type:'percent',value:pct(env)};
  const hash=(await sha256(JSON.stringify({components,bundleDiscount}))).slice(0,16);
  out.push({id:'curated-'+slug+'-'+hash,name,description:'Resep terkurasi berdasarkan wilayah dan tema; pilihan dari katalog penyedia.',region,regions:[regionConcept(region)],themes:[theme],tier,nights,components,addOns:[],bundleDiscount,active:true,catalogVerified:true});
 }
 return out;
}
export async function verifiedCurated(env:WorkerEnv,guests=2){
 const [h,r,d]=await Promise.all(['hotels','rooms','destinations'].map(k=>catalog(env,k,'',new URLSearchParams())));
 return materializeCurated(env,h.items,r.items,d.items,guests);
}
export async function getVerifiedCurated(env:WorkerEnv,id:string,guests=2){
 const found=(await verifiedCurated(env,guests)).find(p=>p.id===id);
 if(!found)fail(409,'Resep tidak lagi sesuai katalog; pilih kembali paket terbaru');
 return found;
}
