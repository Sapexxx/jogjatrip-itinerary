/** Phase 4 teaching scenarios. No provider client, no real payment or inventory calls.
 * State is server-owned, authenticated and compare-and-swap persisted in a separate table.
 */
import type {WorkerEnv,D1Binding} from './types.ts';
import {sha256,fail,readJSON} from './core.ts';
export const DEMO_ORIGIN='https://jogjatrip-phase3-staging.azzahraghania110.workers.dev';
type Env=WorkerEnv&{PHASE4_DEMO_ENABLED?:string;PAYMENT_MODE?:string};
export const demoEnabled=(env:Env,origin:string)=>env.PHASE4_DEMO_ENABLED==='true'&&env.PAYMENT_MODE==='simulated'&&env.BOOKING_ENABLED==='false'&&origin===DEMO_ORIGIN;
export const sources=['itinerary','package','hotel','transport'] as const;
export const scenarios=['success','hold-rejected','confirm-rejected','unknown','expired'] as const;
type Source=typeof sources[number];type Scenario=typeof scenarios[number];
type Kind='hotel'|'transport'|'wisata';
type Component={kind:Kind;name:string;amount:number;state:'CONFIRMED'|'REJECTED'|'RELEASED'|'UNKNOWN'|'HELD'|'EXPIRED'|'REFUNDED'|'REPLACED';voucher?:string;originalName?:string};
type Log={at:string;message:string};
type Demo={id:string;revision:number;demo:true;source:Source;scenario:Scenario;status:string;components:Component[];paymentState:string;originalPaid:number;paid:number;refunded:number;additionalPaid:number;discount:number;fee:number;resolutionExpiresAt:string;createdAt:string;log:Log[];schedule:{major:'pending'|'accepted'|'retained';minor:'applied'|'undone';alternative:'near'|'other';history:Log[]}};
const okId=(id:string)=>/^JT-[a-f0-9]{32}$/.test(id);
const okToken=(t:string)=>/^[a-f0-9]{64}$/.test(t);
const iso=(now:number)=>new Date(now).toISOString();
const labels={hotel:'Kamar contoh JogjaStay',transport:'Kendaraan contoh JogjaTrans',wisata:'Tiket contoh JogjaWisata'};
const amounts={hotel:850000,transport:270000,wisata:180000};
const code=(kind:Kind,id:string,revision=0)=>(kind==='hotel'?'HTL-':kind==='transport'?'TRX-':'WSA-')+id.slice(-12).toUpperCase()+'-'+revision;
export function createDemo(id:string,source:Source,scenario:Scenario,now:number,scope?:readonly Kind[]):Demo{
 if(!okId(id)||!sources.includes(source)||!scenarios.includes(scenario))fail(400,'Skenario simulasi tidak valid');
 const defaults:Kind[]=source==='hotel'?['hotel']:source==='transport'?['transport']:['wisata','transport','hotel'];
 if(scope!==undefined&&(!Array.isArray(scope)||!scope.length||scope.length>3||new Set(scope).size!==scope.length||scope.some(k=>!defaults.includes(k))||source==='package'&&scope.length<2))fail(400,'Cakupan contoh tidak valid');
 const kinds=scope?defaults.filter(k=>scope.includes(k)):defaults;
 const gross=kinds.reduce((n,k)=>n+amounts[k],0),discount=source==='package'?Math.floor(gross*5/100):0,fee=source==='itinerary'?40000:0;
 const paid=['success','confirm-rejected','unknown'].includes(scenario)?gross-discount+fee:0;
 const affected=kinds.includes('hotel')?'hotel':kinds[0];
 const components:Component[]=kinds.map(kind=>{
  const failed=kind===affected;const state:Component['state']=scenario==='success'?'CONFIRMED':scenario==='hold-rejected'?(failed?'REJECTED':'RELEASED'):scenario==='expired'?'EXPIRED':scenario==='unknown'?(failed?'UNKNOWN':'CONFIRMED'):(failed?'REJECTED':'CONFIRMED');
  return {kind,name:labels[kind],amount:amounts[kind],state,...(state==='CONFIRMED'?{voucher:code(kind,id)}:{})};
 });
 const status=({success:'CONFIRMED','hold-rejected':'COMPENSATED','confirm-rejected':'PARTIAL',unknown:'UNKNOWN',expired:'BLOCKED'})[scenario];
 return {id,revision:0,demo:true,source,scenario,status,components,paymentState:paid?'paid':scenario==='expired'?'expired':'unpaid',originalPaid:paid,paid,refunded:0,additionalPaid:0,discount,fee,resolutionExpiresAt:iso(now+15*60000),createdAt:iso(now),log:[{at:iso(now),message:'Contoh skenario '+status+'; tidak ada panggilan provider. '+(!kinds.includes('hotel')?'Tidak ada hotel dalam cakupan; kegagalan diterapkan pada layanan terpilih.':'')}],schedule:{major:'pending',minor:'applied',alternative:'near',history:[]}};
}
export function demoOptions(d:Demo,now:number){
 const failed=d.components.find(x=>x.state==='REJECTED');
 if(d.status!=='PARTIAL'||d.paymentState!=='paid'||!failed)return null;
 const remaining=d.components.filter(x=>x!==failed).reduce((n,x)=>n+x.amount,0);
 const fee=remaining?d.fee:0,refund=Math.max(0,d.paid-(remaining+fee)),extra=Math.max(0,remaining+fee-d.paid);
 return {kind:failed.kind,refund,refundExtra:extra,discountAfterRefund:0,expiresAt:d.resolutionExpiresAt,replacementAvailable:Date.parse(d.resolutionExpiresAt)>now,alternatives:[{id:'near',name:'Pengganti contoh setara',amount:failed.amount+30000,delta:30000},{id:'budget',name:'Pengganti contoh hemat',amount:Math.max(0,failed.amount-60000),delta:-Math.min(60000,failed.amount)}]};
}
export function changeDemo(input:Demo,action:string,option:string|undefined,now:number):Demo{
 const d:Demo=JSON.parse(JSON.stringify(input)),options=demoOptions(d,now);
 if(d.status==='UNKNOWN')fail(409,'Status belum pasti; hubungi operator, jangan bayar atau pesan ulang');
 const log=(message:string)=>d.log.push({at:iso(now),message});
 if(action==='refund'||action==='replace'){
  if(!options)fail(409,'Tidak ada komponen gagal yang dapat dipulihkan');
  const item=d.components.find(x=>x.kind===options.kind&&x.state==='REJECTED')!;
  if(action==='refund'){
   if(options.refundExtra)fail(409,'Perubahan diskon memerlukan peninjauan operator');
   d.refunded+=options.refund;d.paid-=options.refund;d.discount=0;if(!d.components.some(x=>x!==item))d.fee=0;
   item.state='REFUNDED';d.paymentState=d.paid===0?'refunded':'partially_refunded';d.status=d.paid===0?'REFUNDED':'PARTIAL_RESOLVED';
   log('Refund simulasi '+options.refund+' IDR; diskon dihitung ulang, komponen lain tetap.');
  }else{
   const alt=options.alternatives.find(x=>x.id===option);
   if(!alt||!options.replacementAvailable)fail(409,'Pilihan contoh sudah kedaluwarsa atau tidak valid');
   const delta=alt.delta;if(delta>0){d.additionalPaid+=delta;d.paid+=delta}else{d.refunded-=delta;d.paid+=delta;d.paymentState='partially_refunded'}
   item.originalName=item.name;item.name=alt.name;item.amount=alt.amount;item.state='REPLACED';item.voucher=code(item.kind,d.id,d.revision+1);
   d.status='CONFIRMED';log('Pengganti simulasi disetujui; selisih '+delta+' IDR. Komponen lain tidak diubah.');
  }
 }else if(['accept-schedule','retain-schedule','undo-schedule','undo-minor','restore-minor','choose-alternative'].includes(action)){
  if(!d.components.some(x=>['CONFIRMED','REPLACED'].includes(x.state)))fail(409,'Belum ada komponen terkonfirmasi');
  const s=d.schedule;const hasWisata=d.components.some(x=>x.kind==='wisata'&&['CONFIRMED','REPLACED'].includes(x.state));const hasTransport=d.components.some(x=>x.kind==='transport'&&['CONFIRMED','REPLACED'].includes(x.state));
  if(action==='choose-alternative'&&hasWisata&&s.major==='pending'&&(option==='near'||option==='other'))s.alternative=option;
  else if(action==='accept-schedule'&&hasWisata&&s.major==='pending')s.major='accepted';
  else if(action==='retain-schedule'&&hasWisata&&s.major==='pending')s.major='retained';
  else if(action==='undo-schedule'&&hasWisata&&s.major!=='pending')s.major='pending';
  else if(action==='undo-minor'&&hasTransport&&s.minor==='applied')s.minor='undone';
  else if(action==='restore-minor'&&hasTransport&&s.minor==='undone')s.minor='applied';
  else fail(409,'Perubahan contoh tidak tersedia untuk komponen ini');
  const message='Perubahan jadwal contoh: '+action+(action==='choose-alternative'?' · '+s.alternative:'')+'; tidak mengubah tiket atau reservasi provider.';s.history.push({at:iso(now),message});log(message);
 }else fail(400,'Aksi simulasi tidak dikenal');
 d.revision++;return d;
}
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const output=(d:Demo,now:number,status=200)=>Response.json({...d,resolution:demoOptions(d,now)},{status,headers});
export async function handlePhase4Demo(req:Request,env:Env,id?:string,now=Date.now()){
 const u=new URL(req.url);
 if(!demoEnabled(env,u.origin))fail(404,'Endpoint tidak tersedia');
 const token=req.headers.get('X-Interop-Token')||'';
 if(!okToken(token)||id&&!okId(id))fail(404,'Pesanan contoh tidak ditemukan');
 if(req.method==='POST'&&req.headers.get('Origin')!==u.origin)fail(403,'Origin tidak valid');
 const db:D1Binding=env.DB,hash=await sha256(token);
 if(!id&&req.method==='POST'){
  const body=await readJSON(req);
  if(!body||!['scenario,source','scenario,scope,source'].includes(Object.keys(body).sort().join(',')))fail(400,'Data simulasi tidak valid');
  const newId='JT-'+crypto.randomUUID().replace(/-/g,''),d=createDemo(newId,body.source,body.scenario,now,body.scope);
  await db.prepare('INSERT INTO jt_phase4_demo_orders(id,access_hash,revision,state_json,created_at) VALUES(?,?,?,?,?)').bind(newId,hash,0,JSON.stringify(d),d.createdAt).run();
  return output(d,now,201);
 }
 if(!id)fail(404,'Pesanan contoh tidak ditemukan');
 const row=await db.prepare('SELECT revision,state_json FROM jt_phase4_demo_orders WHERE id=? AND access_hash=?').bind(id,hash).first<{revision:number;state_json:string}>();
 if(!row)fail(404,'Pesanan contoh tidak ditemukan');
 const d:Demo=JSON.parse(row.state_json);
 if(req.method==='GET')return output(d,now);
 if(req.method!=='POST')fail(404,'Endpoint tidak tersedia');
 const body=await readJSON(req);
 if(!body||body.consent!==true||body.revision!==row.revision||Object.keys(body).some(k=>!['action','option','revision','consent'].includes(k)))fail(409,'Periksa ulang status dan setujui perubahan simulasi');
 const next=changeDemo(d,body.action,body.option,now);
 const result=await db.prepare('UPDATE jt_phase4_demo_orders SET revision=?,state_json=? WHERE id=? AND access_hash=? AND revision=?').bind(next.revision,JSON.stringify(next),id,hash,row.revision).run();
 if(result.meta?.changes!==1)fail(409,'Status berubah; periksa ulang pesanan');
 return output(next,now);
}
