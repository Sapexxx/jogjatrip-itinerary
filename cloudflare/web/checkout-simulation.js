'use strict';
// Staging or explicitly authorized production. No operator
// credential, guest PII, or checkout secret is persisted in browser storage.
(function(root){
 const keyOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(v);
 const tokenOk=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 const statuses=new Set(['NOT_STARTED','IN_FLIGHT','UNKNOWN','AWAITING_CONFIRMATION','CONFIRMED','COMPENSATED','PARTIAL','BLOCKED']);
 function actionsFor(snapshot,blocked=false,now=Date.now(),fresh=true){
  if(blocked||!snapshot||snapshot.verifiedBy!=='D1_JOURNAL'||snapshot.paymentMode!=='simulated')return {hold:false,payment:false,confirm:false};
  const liveHold=snapshot.status==='AWAITING_CONFIRMATION'&&Number.isFinite(Date.parse(snapshot.holdExpiresAt))&&Date.parse(snapshot.holdExpiresAt)>now+120000;
  return {hold:fresh&&snapshot.status==='NOT_STARTED'&&snapshot.ledgerState==='not_created',payment:liveHold&&snapshot.ledgerState==='not_created',confirm:liveHold&&snapshot.ledgerState==='unpaid'};
 }
 root.JTPhase3StageActions=actionsFor;
 function checkoutActions(snapshot,blocked,now,fresh,production){
  const a=actionsFor(snapshot,blocked,now,fresh);
  return production?{hold:a.hold,payment:false,confirm:a.payment||a.confirm}:a;
 }
 root.JTProductionCheckoutActions=checkoutActions;
 // Recovered D1 journal status may unlock a checkout after a lost HTTP response.
 // UNKNOWN/IN_FLIGHT/PARTIAL must never authorize another mutation.
 function recoveryVerified(data,now=Date.now()){
  if(data?.verifiedBy!=='D1_JOURNAL'||data.paymentMode!=='simulated'||!Array.isArray(data.items)||!data.items.length)return false;
  const active=data.items.filter(x=>!x.excludedFromPayment);
  if(!active.length||active.some(x=>!x||typeof x!=='object'||['UNKNOWN','IN_FLIGHT'].includes(x.state)))return false;
  if(data.status==='NOT_STARTED')return data.ledgerState==='not_created'&&active.every(x=>x.state==='NOT_STARTED');
  if(data.status==='AWAITING_CONFIRMATION'){
   const expiry=Date.parse(data.holdExpiresAt);
   return ['not_created','unpaid'].includes(data.ledgerState)&&Number.isFinite(expiry)&&expiry>now+120000&&
    active.every(x=>x.state==='HELD'&&x.reservationState==='awaiting_payment'&&x.paymentState==='unpaid');
  }
  return data.status==='CONFIRMED'&&data.ledgerState==='paid'&&data.paymentVerified===true&&
   active.every(x=>x.state==='CONFIRMED'&&x.reservationState==='reserved'&&x.paymentState==='paid'&&x.paymentVerified===true);
 }
 root.JTPhase3StageRecoveryVerified=recoveryVerified;
 if(!root.document)return;
 const doc=root.document,el=id=>doc.getElementById(id),anchor=el('jtPlanCheckoutPanel');
 if(!anchor)return;
 const panel=doc.createElement('section');panel.className='panel';panel.hidden=true;panel.setAttribute('aria-label','Pembayaran simulasi staging');
 panel.innerHTML='<h3>Pembayaran simulasi · staging</h3><p>Ini uji integrasi dengan persetujuan operator, bukan pembayaran uang nyata. Tidak ada transfer atau QRIS sungguhan.</p><p id="jtStageGuide" role="status"></p><details open class="jt-checkout-access"><summary>Akses dan persetujuan operator</summary><p class="help-text">Kode rahasia digunakan untuk pesanan yang sama. Jangan bagikan kepada pihak lain.</p><button type="button" class="btn-secondary" id="jtStageReference">Siapkan referensi staging</button><label>Kunci referensi<input id="jtStageKey" readonly autocomplete="off"></label><label>Sidik jari token untuk operator<input id="jtStageHash" readonly autocomplete="off"></label><label>Kode rahasia pesanan<input id="jtStageToken" type="password" autocomplete="off" spellcheck="false"></label><button type="button" class="btn-secondary" id="jtStageCopy">Salin kode rahasia</button><label>Kode persetujuan staging dari operator<input id="jtStageApproval" type="password" autocomplete="off" spellcheck="false"></label></details><div id="jtStagePackageConsent" hidden><label><input id="jtStageConsent" type="checkbox"> Saya setuju nama, email dan nomor telepon dibagikan kepada penyedia layanan terpilih.</label><label><input id="jtStagePrice" type="checkbox"> Saya menyetujui total harga layanan yang ditampilkan.</label><label><input id="jtStageSaved" type="checkbox"> Saya telah menyimpan kode rahasia secara aman.</label><button type="button" class="primary" id="jtStagePrepare">Siapkan pesanan (simulasi)</button></div><button type="button" class="btn-secondary" id="jtStageStatus">Perbarui status pesanan</button><p id="jtStageResult" role="status" aria-live="polite"></p><div id="jtStageItems"></div><button type="button" class="primary" id="jtStageHold" hidden>1. Tahan pilihan</button><button type="button" class="primary" id="jtStagePayment" hidden>2. Siapkan pembayaran (simulasi)</button><button type="button" class="primary" id="jtStagePay" hidden>3. Bayar dan konfirmasi (simulasi)</button>';
 anchor.append(panel);
 const pkgSlot='jt_phase3_package_pending_v1';
 const uncertainSlot=key=>'jt_phase3_stage_uncertain_'+key;
 let enabled=false,production=false,ctx=null,busy=false,snapshot=null,generation=0,uncertain=false;
 const random=bytes=>Array.from(root.crypto.getRandomValues(new Uint8Array(bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const hash=async value=>Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
 const marker=()=>{try{const v=JSON.parse(root.localStorage.getItem(pkgSlot)||'null');return v&&keyOk(v.key)&&typeof v.id==='string'?v:null}catch{return null}};
 function prior(){return ctx?.mode==='plan'&&ctx.id?root.JTInteropI5Mounted?.manager.get('plan:'+ctx.id):null}
 function current(){const c=root.JTPhase3Checkout?.simulationContext();return c&&ctx&&c.mode===ctx.mode&&c.id===ctx.id?c:null}
 function credentials(){const key=el('jtStageKey').value,token=el('jtStageToken').value.trim(),approval=el('jtStageApproval').value.trim();return keyOk(key)&&tokenOk(token)&&(production||approval.length>0&&approval.length<=500)?{key,token,approval}:null}
 function setUnknown(key){uncertain=true;snapshot=null;if(keyOk(key))root.localStorage.setItem(uncertainSlot(key),'1');root.JTPhase3Checkout?.showVerifiedHold(null)}
 function eligible(c){const q=c?.quote,multi=root.JTContract03CheckoutEnabled===true,single=multi&&root.JTSingleServiceBuilderEnabled===true&&c?.id==='custom'&&['hotel','transport','wisata'].includes(q?.primaryKind)&&q.items?.[0]?.item?.type===q.primaryKind;return c?.mode==='package'&&c.valid&&q?.available===true&&Array.isArray(q.items)&&q.items.length>=(single?1:2)&&q.items.length<=(multi?9:3)&&q.items.every(x=>['hotel','wisata','transport'].includes(x.item?.type))&&(multi?(single||new Set(q.items.map(x=>x.item.type)).size>=2)&&['hotel','transport'].every(k=>q.items.filter(x=>x.item.type===k).length<=3):new Set(q.items.map(x=>x.item?.type)).size===q.items.length)}
 function scopeLocked(){const m=marker(),p=prior();return !!(m&&ctx?.mode==='package'&&((m.executionScope==='production')!==production))||!!(p&&ctx?.mode==='plan'&&((p.executionScope==='production')!==production))}
 function refresh(){
  panel.hidden=!enabled||!ctx;
  if(panel.hidden)return;
  const c=current(),p=prior(),m=marker(),cred=credentials(),packageMode=ctx.mode==='package';
  panel.setAttribute('aria-label',production?'Pembayaran simulasi':'Pembayaran simulasi staging');panel.querySelector('h3').textContent=production?'Pembayaran simulasi':'Pembayaran simulasi · staging';panel.querySelector('.jt-checkout-access summary').textContent=production?'Akses pesanan':'Akses dan persetujuan operator';panel.querySelector('h3 + p').textContent=production?'Tidak ada pembayaran uang nyata. Periksa total layanan sebelum melanjutkan.':'Ini uji integrasi dengan persetujuan operator, bukan pembayaran uang nyata. Tidak ada transfer atau QRIS sungguhan.';for(const id of ['jtStageHash','jtStageApproval'])el(id).closest('label').hidden=production;
  if(packageMode&&!ctx.recovery)for(const id of ['ibName','ibEmail','ibPhone'])el(id).disabled=!enabled||!!m||busy;
  const activeKey=el('jtStageKey').value;
  const locked=scopeLocked()||uncertain||keyOk(activeKey)&&root.localStorage.getItem(uncertainSlot(activeKey))==='1';
  el('jtStagePackageConsent').hidden=!packageMode||!!m;
  el('jtStageReference').disabled=busy||packageMode&&!!m&&m.id!==ctx.id||!packageMode&&!p?.orderId;
  el('jtStageReference').textContent=production?(packageMode&&!m?'Siapkan kode pesanan':'Gunakan kode pesanan'):packageMode&&!m?'Siapkan referensi staging':'Buat sidik jari token untuk operator';
  el('jtStageCopy').disabled=!tokenOk(el('jtStageToken').value.trim());
  el('jtStagePrepare').disabled=busy||locked||!cred||!eligible(c)||!el('jtStageConsent').checked||!el('jtStagePrice').checked||!el('jtStageSaved').checked||!!m||root.JTCheckoutExperience?.readCustomer(doc).valid===false;
  el('jtStageStatus').disabled=busy||!cred;
  const actions=checkoutActions(snapshot,busy||locked||!cred||!c,Date.now(),!!c?.valid,production);
  el('jtStagePay').textContent=production?'Bayar dan konfirmasi (simulasi)':'3. Bayar dan konfirmasi (simulasi)';
  for(const [id,allowed] of [['jtStageHold',actions.hold],['jtStagePayment',actions.payment],['jtStagePay',actions.confirm]]){el(id).hidden=!allowed;el(id).disabled=!allowed}
  el('jtStageGuide').textContent=packageMode?(m?(m.id===ctx.id?'Referensi paket tersimpan. Masukkan kode rahasia dan persetujuan untuk memeriksa status.':'Ada paket lain yang belum ditutup. Jangan membuat checkout baru; hubungi operator.'):eligible(c)?'Siapkan referensi, kirim kunci dan sidik jari kepada operator, lalu setujui harga dan data.':(root.JTContract03CheckoutEnabled===true?'Paket ini belum dapat disimulasikan: maksimal sembilan layanan, tiga kamar dan tiga kendaraan; harga harus terbaru.':'Paket ini belum dapat disimulasikan: diperlukan 2–3 layanan dari provider berbeda dan harga terbaru.')):(p?.orderId?'Gunakan referensi itinerary yang sudah disiapkan, lalu minta persetujuan operator.':'Simpan persiapan pesanan dalam mode simulasi di atas terlebih dahulu.');
  if(production)el('jtStageGuide').textContent=packageMode?(m?'Masukkan kode rahasia yang sudah disimpan untuk memeriksa status.':'Siapkan kode pesanan, lalu setujui data dan total harga.'):(p?.orderId?'Masukkan kode rahasia pesanan, lalu perbarui status.':'Siapkan pesanan melalui formulir di atas.');
  if(locked)el('jtStageGuide').textContent+=' Status belum pasti; hanya pemeriksaan status yang diizinkan. Hubungi operator.';
 }
 function clear(){generation++;ctx=null;snapshot=null;uncertain=false;for(const id of ['jtStageKey','jtStageHash','jtStageToken','jtStageApproval'])el(id).value='';for(const id of ['jtStageConsent','jtStagePrice','jtStageSaved'])el(id).checked=false;el('jtStageResult').textContent='';el('jtStageItems').replaceChildren();panel.hidden=true}
 function open(c){clear();ctx=c;if(c?.mode==='package'){const m=marker();if(m?.id===c.id)el('jtStageKey').value=m.key}else{const p=prior();if(p?.orderId)el('jtStageKey').value=p.key}refresh()}
 async function call(path,cred,body={}){
  if(production){path=path.replace(/^\/api\/interop\/packages\/([^/]+)\/customer-prepare$/,'/api/interop/production/packages/$1/prepare').replace(/^\/api\/interop\/checkouts\/([^/]+)\/customer-simulation\/([^/]+)$/,'/api/interop/production/checkouts/$1/$2').replace(/^\/api\/interop\/checkouts\/([^/]+)\/(cancel-line|accept-selection)$/,'/api/interop/production/checkouts/$1/$2');}
  const response=await root.fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{'Content-Type':'application/json','Accept':'application/json','X-Checkout-Key':cred.key,'X-Interop-Token':cred.token,...(production?{}:{'X-Simulation-Approval':cred.approval})},body:JSON.stringify(body)});
  if(!response.ok){if(response.status===409&&path.endsWith('/cancel-line')){let d;try{d=await response.json()}catch{}if(d?.error==='CANCEL_UNSUPPORTED')throw Error(d.error);throw Error('STATUS_NOT_VERIFIED')}if(root.JTContract03PricingEnabled===true&&response.status===409&&(path.endsWith('/customer-prepare')||production&&path.endsWith('/prepare'))){let d;try{d=await response.json()}catch{}if(d?.error==='PRICE_APPROVAL_CHANGED'&&Array.isArray(d.changes)){const e=Error(d.error);e.changes=d.changes;throw e}}throw Error('STATUS_NOT_VERIFIED')}
  return response.json()
 }
 function show(data){
  const c=current();
  if(!c||data?.verifiedBy!=='D1_JOURNAL'||data.paymentMode!=='simulated'||data.source?.kind!==c.mode||data.source.id!==c.id||!statuses.has(data.status)||!/^JT-[a-f0-9]{32}$/.test(data.orderId)||!['not_created','unpaid','paid','expired','refunded','partially_refunded'].includes(data.ledgerState)||!Number.isSafeInteger(data.pricing?.payable)||!Array.isArray(data.items))throw Error('STATUS_NOT_VERIFIED');
  if(recoveryVerified(data)){const key=el('jtStageKey').value;if(keyOk(key))root.localStorage.removeItem(uncertainSlot(key));uncertain=false}
  snapshot=data;el('jtStageResult').textContent='Referensi '+(data.correlationId||data.orderId)+' · '+(data.orderStatus==='pending_confirmation'?'Sedang dipastikan':data.orderStatus==='partially_fulfilled'?'Sebagian terkonfirmasi':root.JTUXStatus.journal(data.status))+' · Pembayaran: '+root.JTUXStatus.payment(data.ledgerState)+(data.pricing.discount?' · Penyesuaian historis '+money(data.pricing.discount):'')+(data.paymentVerified?' · Semua pembayaran provider terverifikasi':' · Konfirmasi pembayaran seluruh provider belum terverifikasi');
  const rows=el('jtStageItems');rows.replaceChildren();if(data.status==='PARTIAL'){const warning=doc.createElement('p');warning.className='jt-stage-partial';warning.setAttribute('role','status');warning.textContent='Sebagian layanan belum terkonfirmasi. Periksa status reservasi dan pembayaran setiap produk. Pengembalian dana hanya ditampilkan jika telah terverifikasi.';rows.append(warning)}const detail=doc.createElement('button');detail.type='button';detail.className='btn-secondary';detail.textContent='Lihat status pesanan';detail.onclick=()=>root.JTPhase4Orders?.openJournal(data.orderId,el('jtStageToken').value.trim());rows.append(detail);
  if(root.JTContract03CheckoutEnabled===true&&data.correlationId){
   const button=doc.createElement('button'),output=doc.createElement('div');button.type='button';button.className='btn-secondary';button.textContent='Lihat itinerary pesanan terkini';
   button.onclick=async()=>{const cred=credentials(),at=generation;if(!cred||busy||!enabled||scopeLocked()||snapshot?.orderId!==data.orderId)return;
    button.disabled=true;
    try{const r=await root.fetch('/api/interop/checkouts/'+data.orderId+'/itinerary',{headers:{'X-Interop-Token':cred.token},cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
     if(!r.ok)throw Error('unavailable');const d=await r.json();if(d.orderId!==data.orderId||!Array.isArray(d.activities))throw Error('invalid');
     if(at!==generation||snapshot?.orderId!==data.orderId)return;
     output.replaceChildren();const note=doc.createElement('p');note.textContent=d.note;output.append(note);
     for(const a of d.activities){const p=doc.createElement('p');p.textContent=a.date+' '+(a.startTime||'')+' · '+a.title+' · '+(a.excludedFromPayment?'Add-on tidak disertakan · Tidak ditagih (Rp 0)':a.bookingStatus)+(a.refundAmount!==undefined?' · Refund '+money(a.refundAmount):'');output.append(p)}
    }catch{output.textContent='Itinerary belum dapat diverifikasi.'}finally{button.disabled=false}
   };rows.append(button,output);
  }
  for(const item of data.items){const proof=doc.createElement('article');proof.className='jt-stage-proof';const p=doc.createElement('p');p.textContent=({hotel:'JogjaStay',transport:'JogjaTrans',wisata:'JogjaWisata'}[item.provider]||'Penyedia')+(item.lineId?' · '+item.lineId:'')+(item.excludedFromPayment?' · Add-on tidak disertakan · Tidak ditagih (Rp 0)':' · Reservasi: '+root.JTUXStatus.reservation(item.reservationState)+' · Pembayaran: '+root.JTUXStatus.payment(item.paymentState));proof.append(p);rows.append(proof);if(item.voucher?.code&&item.state==='CONFIRMED'&&item.paymentVerified===true&&item.paymentState==='paid'){const voucher=doc.createElement('p');voucher.textContent='Voucher dari '+({hotel:'JogjaStay',transport:'JogjaTrans',wisata:'JogjaWisata'}[item.provider]||'penyedia')+': '+item.voucher.code;proof.append(voucher)}
   if(item.refundPolicy){const policy=doc.createElement('p');policy.className='help-text';policy.textContent=item.refundPolicy.text;proof.append(policy)}
   if(item.cancellationState==='done'||item.refundState==='done'){const note=doc.createElement('p');note.textContent='Pengembalian dana: '+money(item.refundAmount||0)+' (simulasi)';proof.append(note)}
   if(root.JTContract03CancelEnabled===true&&item.lineId&&(item.state==='CONFIRMED'&&item.paymentVerified===true&&item.cancellationState!=='rejected'||item.cancellationState==='requested')){
    const button=doc.createElement('button');button.type='button';button.className='btn-secondary';button.textContent=item.cancellationState==='requested'?'Periksa pembatalan layanan':'Batalkan layanan ini';
    button.onclick=async()=>{const cred=credentials(),at=generation;if(!cred||busy||!enabled||scopeLocked()||!current()||snapshot?.orderId!==data.orderId)return;
     if(item.cancellationState!=='requested'&&!await root.JTUXDialog.confirm('Batalkan '+item.provider+' '+item.lineId+'? '+(item.refundPolicy?.text||'Refund mengikuti kebijakan provider dan belum terverifikasi.')+' Nominal akhir mengikuti bukti pembatalan dan jurnal provider. Layanan lain tidak dibatalkan.'))return;
     if(at!==generation||busy||!enabled||scopeLocked()||snapshot?.orderId!==data.orderId||credentials()?.key!==cred.key||credentials()?.token!==cred.token||credentials()?.approval!==cred.approval)return;
     busy=true;button.disabled=true;refresh();try{await call('/api/interop/checkouts/'+data.orderId+'/cancel-line',cred,{index:item.index,consent:true});await read(cred,at)}catch(e){if(at===generation)el('jtStageResult').textContent=(e?.message==='CANCEL_UNSUPPORTED'?'Provider tidak mendukung pembatalan melalui API. Hubungi penyedia menggunakan referensi layanan; tidak ada refund otomatis.':'Pembatalan belum terverifikasi. Periksa status; jangan membuat pesanan baru.')}finally{busy=false;button.disabled=false;refresh()}
    };proof.append(button);
   }
  }
  if(root.JTContract03CheckoutEnabled===true&&data.selection&&!data.selection.accepted&&data.status==='BLOCKED'&&data.ledgerState==='not_created'){
   const p=doc.createElement('p');p.textContent='Layanan tidak tersedia: '+data.selection.excluded.map(i=>'Baris '+(i+1)).join(', ')+'. Total lama '+money(data.selection.originalTotal)+'; total baru '+money(data.selection.payable)+'. Tidak ada tagihan untuk baris gagal.';rows.append(p);
   const b=doc.createElement('button');b.type='button';b.className='btn-secondary';b.textContent='Lanjut tanpa layanan tersebut';
   b.onclick=async()=>{const cred=credentials(),at=generation;if(!cred||busy||snapshot?.orderId!==data.orderId)return;
    if(!await root.JTUXDialog.confirm('Lanjutkan tanpa '+data.selection.excluded.length+' layanan dengan total '+money(data.selection.payable)+'?'))return;
    if(at!==generation||busy||!enabled||scopeLocked()||snapshot?.orderId!==data.orderId||credentials()?.key!==cred.key||credentials()?.token!==cred.token||credentials()?.approval!==cred.approval)return;
    busy=true;refresh();try{await call('/api/interop/checkouts/'+data.orderId+'/accept-selection',cred,{excluded:data.selection.excluded,payable:data.selection.payable,consent:true});await read(cred,at)}catch{if(at===generation)el('jtStageResult').textContent='Persetujuan belum terverifikasi. Periksa status server.'}finally{busy=false;refresh()}
   };rows.append(b);
  }
  if(root.JTContract03CheckoutEnabled===true&&['not_created','unpaid','expired'].includes(data.ledgerState)&&['AWAITING_CONFIRMATION','BLOCKED'].includes(data.status)&&data.items.some(i=>i.state==='HELD')&&data.items.every(i=>['HELD','REJECTED','RELEASED','NOT_STARTED'].includes(i.state))){
   const b=doc.createElement('button');b.type='button';b.className='btn-secondary';b.textContent='Batalkan pembayaran dan lepaskan stok';
   b.onclick=async()=>{const cred=credentials(),at=generation;if(!cred||busy||snapshot?.orderId!==data.orderId)return;
    if(!await root.JTUXDialog.confirm('Batalkan pembayaran yang belum dibayar dan lepaskan semua stok tertahan?'))return;
    if(at!==generation||busy||!enabled||scopeLocked()||snapshot?.orderId!==data.orderId||credentials()?.key!==cred.key||credentials()?.token!==cred.token||credentials()?.approval!==cred.approval)return;
    busy=true;refresh();try{const result=await call('/api/interop/checkouts/'+data.orderId+'/customer-simulation/fail-payment',cred);if(result.status==='UNKNOWN')setUnknown(cred.key);await read(cred,at)}catch{if(at===generation){setUnknown(cred.key);el('jtStageResult').textContent='Pelepasan stok belum terverifikasi; periksa status.'}}finally{busy=false;refresh()}
   };rows.append(b);
  }
  if(['UNKNOWN','IN_FLIGHT'].includes(data.status))setUnknown(el('jtStageKey').value);
  root.JTPhase3Checkout?.showVerifiedHold(data);
 }
 async function read(cred,at){const mode=production;const data=await call('/api/interop/checkouts/recover/customer-simulation/status',cred);const live=credentials();if(at!==generation||!ctx||!enabled||mode!==production||!live||live.key!==cred.key||live.token!==cred.token||live.approval!==cred.approval)throw Error('STATUS_CONTEXT_CHANGED');show(data);return data}
 el('jtStageReference').onclick=async()=>{
  if(busy||!enabled||!current())return;
  const at=generation;
  if(ctx.mode==='plan'){const p=prior();if(!p?.orderId)return;el('jtStageKey').value=p.key;const token=el('jtStageToken').value.trim();if(!tokenOk(token)){el('jtStageResult').textContent='Masukkan kode rahasia yang telah disimpan.';return}const fingerprint=await hash(token);if(at===generation)el('jtStageHash').value=fingerprint}
  else{const m=marker();if(m){if(m.id!==ctx.id)return;const token=el('jtStageToken').value.trim();if(!tokenOk(token)){el('jtStageResult').textContent='Masukkan kode rahasia yang telah disimpan.';return}const fingerprint=await hash(token);if(at===generation){el('jtStageKey').value=m.key;el('jtStageHash').value=fingerprint}refresh();return}const key='jt_p3_'+random(24),token=random(32),fingerprint=await hash(token);if(at!==generation)return;el('jtStageKey').value=key;el('jtStageToken').value=token;el('jtStageHash').value=fingerprint;el('jtStageApproval').value='';el('jtStageSaved').checked=false}
  refresh()
 };
 for(const id of ['ibName','ibEmail','ibPhone'])el(id)?.addEventListener('input',()=>{el('jtStageConsent').checked=false;el('jtStagePrice').checked=false;refresh()});
 el('jtStageCopy').onclick=async()=>{try{await root.navigator.clipboard.writeText(el('jtStageToken').value.trim())}catch{el('jtStageToken').select()}};
 for(const id of ['jtStageToken','jtStageApproval','jtStageConsent','jtStagePrice','jtStageSaved'])el(id).addEventListener('input',()=>{const hadSnapshot=!!snapshot||el('jtStageItems').children.length>0;snapshot=null;if(hadSnapshot){el('jtStageItems').replaceChildren();el('jtStageResult').textContent='Periksa status terbaru sebelum melanjutkan.';root.JTPhase3Checkout?.showVerifiedHold(null)}refresh()});
 el('jtStageStatus').onclick=async()=>{const cred=credentials(),at=generation;if(!cred||busy||!enabled)return;busy=true;refresh();try{await read(cred,at)}catch{if(at===generation){snapshot=null;el('jtStageResult').textContent='Status belum terverifikasi. Jangan mengulang transaksi.';root.JTPhase3Checkout?.showVerifiedHold(null)}}finally{busy=false;refresh()}};
 el('jtStagePrepare').onclick=async()=>{
  const cred=credentials(),c=current(),at=generation;if(!enabled||!cred||busy||!eligible(c)||marker()||el('jtStagePrepare').disabled)return;
  const customer={name:el('ibName').value.trim(),phone:el('ibPhone').value.trim(),email:el('ibEmail').value.trim()};
  if(customer.name.length<2||customer.name.length>100||!(/^[0-9+ -]{9,20}$/).test(customer.phone)||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(customer.email)||customer.email.length>120){el('jtStageResult').textContent='Lengkapi nama, nomor telepon dan email yang valid.';root.JTPhase3Checkout?.validateFields?.(true);return}
  const q=c.quote,body={key:cred.key,accessToken:cred.token,consent:true,approvedTotal:q.pricing.total,approvedDiscount:q.pricing.bundleDiscount,approvedItems:q.items.map(x=>x.item),...(root.JTContract03PricingEnabled===true?{approvedPrices:q.items.map(x=>x.amount)}:{}),customer,selection:c.selection};
  // Persist only the non-secret reference BEFORE network I/O; unknown means no retry.
  root.localStorage.setItem(pkgSlot,JSON.stringify({id:c.id,key:cred.key,state:'IN_FLIGHT',...(production?{executionScope:'production'}:{})}));busy=true;refresh();
  try{
   const data=await call('/api/interop/packages/'+encodeURIComponent(c.id)+'/customer-prepare',cred,body);
   if(!/^JT-[a-f0-9]{32}$/.test(data.orderId)||data.state!=='NOT_STARTED'||data.bookingPerformed!==false)throw Error('STATUS_NOT_VERIFIED');
   root.localStorage.setItem(pkgSlot,JSON.stringify({id:c.id,key:cred.key,orderId:data.orderId,state:'PREPARED',...(production?{executionScope:'production'}:{})}));await read(cred,at);
  }catch(e){if(at===generation){setUnknown(cred.key);el('jtStagePrice').checked=false;el('jtStageResult').textContent=e.message==='PRICE_APPROVAL_CHANGED'?root.JTContract03PriceChangeText?.(e.changes)||'Harga berubah; periksa kembali.':'Persiapan belum pasti. Jangan membuat checkout baru; periksa status server atau hubungi operator.'}else root.localStorage.setItem(uncertainSlot(cred.key),'1')}
  finally{busy=false;refresh()}
 };
 async function execute(action){
  const cred=credentials(),c=current(),at=generation,id=snapshot?.orderId;
  if(!enabled||!cred||busy||!c||!id||!checkoutActions(snapshot,scopeLocked()||uncertain||root.localStorage.getItem(uncertainSlot(cred.key))==='1',Date.now(),c.valid,production)[action])return;
  const mode=production;
  if(action==='confirm'&&!await root.JTUXDialog.confirm('Bayar '+money(snapshot.pricing.payable)+' dalam simulasi? Tidak ada uang nyata.'))return;
  if(at!==generation||busy||!enabled||production!==mode||scopeLocked()||!current()||snapshot?.orderId!==id||credentials()?.key!==cred.key||credentials()?.token!==cred.token||!checkoutActions(snapshot,false,Date.now(),current().valid,production)[action])return;
  // Persist uncertainty before network I/O, including page reload or a lost response.
  busy=true;if(mode)setUnknown(cred.key);refresh();
  try{const data=await call('/api/interop/checkouts/'+id+'/customer-simulation/'+(mode&&action==='confirm'?'pay-and-confirm':action),cred);if(action!=='payment'&&!['AWAITING_CONFIRMATION','CONFIRMED'].includes(data.status)&&data.reason!=='ADDON_CONSENT_REQUIRED'){setUnknown(cred.key)}await read(cred,at)}
  catch{if(at===generation){setUnknown(cred.key);el('jtStageResult').textContent='Hasil belum pasti. Jangan bayar atau pesan ulang. Periksa status server.'}else root.localStorage.setItem(uncertainSlot(cred.key),'1')}
  finally{busy=false;refresh()}
 }
 el('jtStageHold').onclick=()=>execute('hold');el('jtStagePayment').onclick=()=>execute('payment');el('jtStagePay').onclick=()=>execute('confirm');
 root.JTPhase3SimulationUI=Object.freeze({enabled:()=>enabled,open,close:clear,setEnabled(value,productionMode=false){const next=productionMode===true;if(production!==next&&ctx){const c=ctx;clear();production=next;enabled=value===true;if(enabled)open(c);return}production=next;enabled=value===true;if(enabled&&!ctx)ctx=root.JTPhase3Checkout?.simulationContext();refresh()}});
 root.setInterval(()=>{if(enabled&&ctx)refresh()},1000);
})(window);
