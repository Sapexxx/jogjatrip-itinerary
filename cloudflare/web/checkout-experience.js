/* Phase 11 A–D presentation; no write authorization or guessed refund rates. */
(function(root){
'use strict';
const safe=n=>Number.isSafeInteger(n)&&n>=0;
function customer(value){
 const v={name:String(value?.name??'').trim(),email:String(value?.email??'').trim(),phone:String(value?.phone??'').trim()};
 const errors={};
 if(v.name.length<2||v.name.length>100)errors.name='Nama harus terdiri dari 2–100 karakter.';
 if(v.email.length>120||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))errors.email='Masukkan alamat email yang valid.';
 if(!/^[0-9+ -]{9,20}$/.test(v.phone))errors.phone='Masukkan nomor telepon 9–20 karakter yang valid.';
 return {valid:Object.keys(errors).length===0,errors};
}
function readCustomer(doc){return customer({name:doc.getElementById('ibName')?.value,email:doc.getElementById('ibEmail')?.value,phone:doc.getElementById('ibPhone')?.value})}
function phase(data,{customerValid=false,recovery=false,unknown=false,now=Date.now()}={}){
 if(unknown||recovery&&!data)return {step:3,message:'Periksa status tersimpan. Jangan membayar atau memesan ulang.'};
 if(!data||data.verifiedBy!=='D1_JOURNAL'||data.paymentMode!=='simulated')return {step:customerValid?1:0,message:customerValid?'Periksa layanan, harga dan persetujuan. Belum ada pembayaran baru.':'Lengkapi informasi pemesan. Belum ada pemesanan baru.'};
 const active=Array.isArray(data.items)?data.items.filter(x=>!x.excludedFromPayment):[];
 if(data.status==='CONFIRMED'&&data.ledgerState==='paid'&&data.paymentVerified===true&&active.length>0&&active.every(x=>x.state==='CONFIRMED'&&x.paymentVerified===true&&x.paymentState==='paid'&&x.reservationState==='reserved'))return {step:4,message:'Bukti pembayaran simulasi dan layanan terverifikasi. Lihat voucher penyedia.'};
 if(['UNKNOWN','IN_FLIGHT','PARTIAL','COMPENSATED','BLOCKED'].includes(data.status))return {step:3,message:'Tinjau status setiap layanan dan bukti yang tersedia. Jangan mengulang pembayaran.'};
 if(data.status==='AWAITING_CONFIRMATION'){
  const expiry=Date.parse(data.holdExpiresAt);
  if(!Number.isFinite(expiry)||expiry<=now+120000||!['unpaid','not_created'].includes(data.ledgerState))return {step:3,message:'Periksa status penahanan sebelum melanjutkan. Jangan bayar ulang.'};
  return {step:2,message:'Penahanan terverifikasi. Ikuti tindakan pembayaran simulasi yang tersedia.'};
 }
 return {step:1,message:'Tinjau pilihan; persiapan bukan pembayaran.'};
}
function voucherEligible(x){return !x.excludedFromPayment&&x.state==='CONFIRMED'&&x.reservationState==='reserved'&&x.paymentVerified===true&&x.paymentState==='paid'&&(!x.cancellationState||['none','rejected'].includes(x.cancellationState))&&typeof x.voucher?.code==='string'&&x.voucher.code.trim().length>0}
function refundLine(x){
 const result={state:'none',refund:null,deduction:null,kind:null};
 if(!x||x.excludedFromPayment)return result;
 if(x.cancellationState==='requested'||x.refundState==='pending')return {...result,state:'pending'};
 if(x.cancellationState==='rejected')return {...result,state:'rejected'};
 const cancel=x.cancellationState==='done'&&x.state==='CANCELLED'&&x.reservationState==='cancelled';
 const failure=(x.refundState==='done'||x.refundState==='none'&&x.refundAmount===0)&&x.state==='REJECTED'&&['cancelled','expired'].includes(x.reservationState)&&['unpaid','expired','not_applicable'].includes(x.providerPaymentState);
 if(!cancel&&!failure)return result;
 if(!safe(x.amount)||!safe(x.refundAmount)||x.refundAmount>x.amount)return {...result,state:'unverified'};
 if(cancel&&x.paymentState!==(x.refundAmount===0?'paid':x.refundAmount===x.amount?'refunded':'partially_refunded'))return {...result,state:'unverified'};
 if(failure&&x.refundAmount!==x.amount)return {...result,state:'unverified'};
 return {state:'done',kind:cancel?'cancellation':'unfulfilled',refund:x.refundAmount,deduction:cancel?x.amount-x.refundAmount:0};
}
function financial(data){
 const f=data?.financial;
 if(data?.verifiedBy!=='D1_JOURNAL'||data.paymentMode!=='simulated'||f?.verified!==true||!safe(f.paid)||!safe(f.refunded)||!safe(f.netPaid)||f.refunded>f.paid||f.netPaid!==f.paid-f.refunded)return null;
 const allowed=['not_created','unpaid','expired','paid','partially_refunded','refunded'];
 if(!allowed.includes(f.state)||(['not_created','unpaid','expired'].includes(f.state)&&(f.paid!==0||f.refunded!==0))||(f.state==='paid'&&f.refunded!==0)||(f.state==='partially_refunded'&&(f.refunded===0||f.refunded===f.paid))||(f.state==='refunded'&&(f.refunded===0||f.netPaid!==0)))return null;
 return {paid:f.paid,refunded:f.refunded,netPaid:f.netPaid,state:f.state};
}
function progress(doc,node,state){
 if(!node)return;
 node.querySelectorAll('[data-checkout-step]').forEach((n,i)=>{if(i===state.step)n.setAttribute('aria-current','step');else n.removeAttribute('aria-current')});
 const status=doc.getElementById('jtCheckoutProgressStatus');if(status&&status.textContent!==state.message)status.textContent=state.message;
}
// Only compare two owner-authorized journal reads of the same order. No raw event payloads.
const providerNames={hotel:'JogjaStay',transport:'JogjaTrans',wisata:'JogjaWisata'};
const journalStates=new Set(['NOT_STARTED','IN_FLIGHT','UNKNOWN','AWAITING_CONFIRMATION','CONFIRMED','COMPENSATED','PARTIAL','BLOCKED']);
const itemStates=new Set(['NOT_STARTED','IN_FLIGHT','UNKNOWN','HELD','CONFIRMED','RELEASED','REJECTED','CANCELLED']);
function journalSnapshot(d,id){
 if(typeof id!=='string'||!/^JT-[a-f0-9]{32}$/.test(id)||!d||d.demo===true||d.verifiedBy!=='D1_JOURNAL'||d.orderId!==id||!journalStates.has(d.status)||!['simulated','reservation_only'].includes(d.paymentMode)||!Array.isArray(d.items)||d.items.length===0||d.items.length>9)return false;
 const seen=new Set();
 for(const x of d.items){if(!x||!Number.isSafeInteger(x.index)||x.index<0||x.index>8||seen.has(x.index)||!Object.hasOwn(providerNames,x.provider)||!itemStates.has(x.state))return false;seen.add(x.index)}
 return true;
}
function changes(before,after){
 if(!journalSnapshot(after,after?.orderId)||!journalSnapshot(before,after.orderId)||before.paymentMode!==after.paymentMode)return [];
 const prev=new Map(before.items.map(x=>[x.index,x])),out=[];
 if(before.items.length!==after.items.length||after.items.some(x=>prev.get(x.index)?.provider!==x.provider||prev.get(x.index)?.lineId!==x.lineId))return [];
 for(const x of after.items){
  const old=prev.get(x.index),prefix=providerNames[x.provider]+' · Layanan '+(x.index+1)+': ';
  if(x.excludedFromPayment&&!old.excludedFromPayment){out.push(prefix+'tidak disertakan dan tidak ditagih.');continue}
  if(x.excludedFromPayment)continue;
  if(after.paymentMode==='simulated'&&voucherEligible(x)&&!voucherEligible(old))out.push(prefix+'reservasi dan pembayaran simulasi terverifikasi; voucher tersedia.');
  else if(x.state!==old.state){
   const messages={UNKNOWN:'hasil belum pasti; jangan pesan atau bayar ulang.',IN_FLIGHT:'sedang diproses; jangan kirim ulang.',HELD:'penahanan tercatat.',RELEASED:'pelepasan penahanan tercatat.',CANCELLED:'pembatalan tercatat; lihat rincian refund.',REJECTED:'layanan memerlukan pemeriksaan.',CONFIRMED:'reservasi tercatat; periksa bukti pembayaran.',NOT_STARTED:'belum diproses.'};
   out.push(prefix+messages[x.state]);
  }
  if(x.cancellationState==='rejected'&&old.cancellationState!=='rejected')out.push(prefix+'pembatalan ditolak.');
  if((x.refundState==='pending'||x.cancellationState==='requested')&&old.refundState!=='pending'&&old.cancellationState!=='requested')out.push(prefix+'pengembalian belum terverifikasi.');
  const r=refundLine(x),prior=refundLine(old);
  if(r.state==='done'&&financial(after)&&(prior.state!=='done'||prior.refund!==r.refund||!financial(before)))out.push(prefix+'refund simulasi terverifikasi: Rp'+r.refund.toLocaleString('id-ID')+'.');
 }
 const a=financial(after),p=financial(before);
 if(a&&p&&a.refunded!==p.refunded&&a.refunded<p.refunded)out.push('Nilai refund tercatat berubah. Periksa rincian jurnal terbaru.');
 if(!a&&p)out.push('Ringkasan finansial belum terverifikasi. Periksa status; jangan mengulang pembayaran.');
 if(after.status!==before.status&&['UNKNOWN','IN_FLIGHT','PARTIAL','BLOCKED'].includes(after.status))out.push('Status pesanan memerlukan perhatian. Jangan membuat transaksi ulang.');
 return out;
}
function shouldRefresh({visible,active,hasToken,reading,busy,elapsed}){return visible===true&&active===true&&hasToken===true&&!reading&&!busy&&elapsed>=120000}
root.JTCheckoutExperience=Object.freeze({customer,readCustomer,phase,voucherEligible,refundLine,financial,progress,journalSnapshot,changes,shouldRefresh});
})(typeof window==='undefined'?globalThis:window);
