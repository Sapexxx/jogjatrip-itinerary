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
root.JTCheckoutExperience=Object.freeze({customer,readCustomer,phase,voucherEligible,refundLine,financial,progress});
})(typeof window==='undefined'?globalThis:window);
