'use strict';
(function(root){
 const doc=root.document,el=id=>doc.getElementById(id),detail=el('jtPhase4Detail'),list=el('jtOrderListPanel');
 if(!detail||!list)return;
 const esc=escapeHTML,validId=id=>/^JT-[a-f0-9]{32}$/.test(id||''),validToken=t=>/^[a-f0-9]{64}$/.test(t||'');
 const names={hotel:'JogjaStay · Hotel',transport:'JogjaTrans · Kendaraan',wisata:'JogjaWisata · Tiket'};
 const labels={CONFIRMED:'Terkonfirmasi',REPLACED:'Diganti',REFUNDED:'Refund simulasi',REJECTED:'Perlu tindakan',CANCELLED:'Dibatalkan',RELEASED:'Dilepas',UNKNOWN:'Belum pasti',HELD:'Ditahan',EXPIRED:'Kedaluwarsa',PARTIAL:'Sebagian berhasil',PARTIAL_RESOLVED:'Sebagian berhasil · diselesaikan',COMPENSATED:'Dikompensasi',BLOCKED:'Diblokir',NOT_STARTED:'Belum diproses',IN_FLIGHT:'Sedang diproses',AWAITING_CONFIRMATION:'Menunggu konfirmasi'};
 const paymentLabels={paid:'Dibayar (simulasi)',unpaid:'Belum dibayar',expired:'Kedaluwarsa',refunded:'Dikembalikan (simulasi)',partially_refunded:'Dikembalikan sebagian (simulasi)',not_created:'Belum ada pembayaran',not_applicable:'Tidak ada pembayaran',failed:'Gagal',UNKNOWN:'Belum terverifikasi'};
 let enabled=false,active=null,generation=0,busy=false,view=null,selectedTicket=0,reading=false,lastRead=0,notices=[];
 const secrets=new Map(),known=new Map();
 const key='jt_phase4_demo_ids',journalKey='jt_phase4_journal_ids';
 const journalIds=()=>{try{return JSON.parse(sessionStorage.getItem(journalKey)||'[]').filter(validId).slice(-20)}catch{return []}};
 const readIds=()=>{try{return JSON.parse(sessionStorage.getItem(key)||'[]').filter(validId).slice(-20)}catch{return []}};
 const remember=id=>{try{sessionStorage.setItem(key,JSON.stringify([...new Set([...readIds(),id])].slice(-20)))}catch{}};
 const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
 const link=(id,part='detail')=>'#/pesanan/'+id+(part==='detail'?'':'/'+part);
 const nav=(id,part='detail')=>page('orders',part,id);
 const banner='<p class="banner" role="status">Contoh simulasi akademik. Tidak ada uang nyata, stok provider, atau voucher resmi yang dibuat.</p>';
 const requestDemo=async(path,token,body)=>{
  const res=await fetch(path,{method:body?'POST':'GET',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-Interop-Token':token},...(body?{body:JSON.stringify(body)}:{signal:AbortSignal.timeout(10000)})});
  if(!res.ok)throw Error('Status tidak dapat diverifikasi (HTTP '+res.status+')');return res.json();
 };
 function history(){
  el('jtDemoHistory').hidden=!enabled;
  const journal=el('jtJournalHistory');const idsJournal=journalIds();journal.hidden=!idsJournal.length;journal.innerHTML=idsJournal.length?'<h2>Referensi checkout jurnal (sesi ini)</h2>'+idsJournal.map(id=>'<button type="button" class="jd-history" data-p4-journal="'+id+'">'+id+' · Periksa jurnal</button>').join(''):'';journal.querySelectorAll('[data-p4-journal]').forEach(b=>b.onclick=()=>nav(b.dataset.p4Journal));
  const ids=readIds();el('jtDemoList').innerHTML=ids.length?ids.map(id=>'<button type="button" class="jd-history" data-p4-open="'+id+'">'+id+' · Contoh simulasi</button>').join(''):'<p>Belum ada contoh pada sesi ini.</p>';
  el('jtDemoList').querySelectorAll('[data-p4-open]').forEach(b=>b.onclick=()=>nav(b.dataset.p4Open));
 }
 function mountDemo(){
  if(el('jtP4DemoPanel'))return;
  const node=doc.createElement('section');node.id='jtP4DemoPanel';node.className='panel';node.hidden=true;
  node.innerHTML='<h3>Panel demo pembayaran (simulasi)</h3><p>Gunakan skenario terisolasi; tidak mengirim data pemesan atau mengubah stok provider.</p><label>Skenario<select id="jtP4Scenario"><option value="success">Semua berhasil</option><option value="hold-rejected">Hotel menolak HOLD</option><option value="confirm-rejected">Hotel menolak CONFIRM</option><option value="unknown">Respons tidak pasti</option><option value="expired">Bayar terlambat</option></select></label><p id="jtP4DemoScope" class="help-text"></p><button id="jtP4RunDemo" type="button" class="btn-secondary">Jalankan contoh simulasi</button><p id="jtP4DemoStatus" role="status"></p>';
  el('jtPlanCheckoutPanel').append(node);
  el('jtP4RunDemo').onclick=async()=>{
   if(!enabled||busy||jtActiveRoute.name!=='checkout'||!root.JTPhase3Checkout?.valid(jtActiveRoute))return;
   const original=jtActiveRoute,source=original.day==='package'?'package':original.day==='hotel'?'hotel':original.day==='transport'?'transport':'itinerary';
   busy=true;el('jtP4RunDemo').disabled=true;
   if(!await root.JTUXDialog.confirm('Jalankan contoh simulasi terisolasi? Tidak ada reservasi provider atau transfer uang.')||jtActiveRoute!==original||!enabled||!root.JTPhase3Checkout?.valid(original)){busy=false;el('jtP4RunDemo').disabled=false;return}
   const token=random(),scenario=el('jtP4Scenario').value,quote=root.JTPhase3Checkout?.simulationContext()?.quote;
   const scope=[...new Set((quote?.items||[]).map(x=>x.item?.type||x.type).filter(k=>['hotel','wisata','transport'].includes(k)))];
   try{if(!scope.length)throw Error('Cakupan layanan belum tersedia');const d=await requestDemo('/api/phase4/demo-orders',token,{source,scenario,scope});if(!validId(d.id)||d.demo!==true)throw Error('Contoh tidak terverifikasi');secrets.set(d.id,token);known.set(d.id,d);remember(d.id);if(jtActiveRoute===original)nav(d.id)}
   catch(e){el('jtP4DemoStatus').textContent=e.message+'; jangan menganggap pesanan dibuat.'}finally{busy=false;el('jtP4RunDemo').disabled=false}
  };
 }
 function checkout(){mountDemo();const node=el('jtP4DemoPanel');node.hidden=!enabled||jtActiveRoute.name!=='checkout';if(!node.hidden){el('jtP4DemoScope').textContent=jtActiveRoute.day==='transport'?'Kegagalan pada jalur kendaraan diterapkan pada kendaraan; tidak ada kamar yang dipesan.':'Contoh hanya mencakup layanan sesuai jalur. Nominal contoh bukan harga quote aktual.'}}
 function leave(){generation++;active=null;view=null;reading=false;lastRead=0;notices=[];detail.hidden=true;list.hidden=false}
 function route(r){
  const id=r.packageId;
  if(!validId(id)){leave();history();return}
  const previousId=active?.id;const at=++generation;active={id,part:r.day||'detail'};view=null;reading=false;lastRead=0;if(previousId!==id)notices=[];selectedTicket=0;list.hidden=true;detail.hidden=false;
  const token=secrets.get(id);
  if(!token){detail.innerHTML='<a href="#/pesanan">Kembali ke Pesanan saya</a><h2>Periksa pesanan '+id+'</h2><label>Token akses<input id="jtP4Token" type="password" autocomplete="off"></label><button type="button" id="jtP4Read" class="primary">Periksa status</button><p id="jtP4Message" role="status"></p>';el('jtP4Read').onclick=()=>{const t=el('jtP4Token').value.trim();if(!validToken(t)){el('jtP4Message').textContent='Token akses tidak valid.';return}if(secrets.get(id)!==t){known.delete(id);notices=[]}secrets.set(id,t);route(r)};return}
  detail.innerHTML='<p role="status">Memeriksa status tersimpan…</p>';
  void readCurrent(r,at,token);
 }
 async function readCurrent(r,at,token,background=false){
  const id=r.packageId;reading=true;try{
   const isDemo=readIds().includes(id)||known.get(id)?.demo===true;
   let d;
   if(enabled&&(isDemo||!known.has(id))){try{d=await requestDemo('/api/phase4/demo-orders/'+id,token)}catch(e){if(isDemo||!String(e.message).includes('HTTP 404'))throw e}}
   if(!d)d=await requestDemo('/api/interop/checkouts/'+id+'/details',token);
   if(at!==generation||active?.id!==id||secrets.get(id)!==token)return;
   if((d.demo===true?d.id:d.orderId)!==id||d.demo!==true&&!root.JTCheckoutExperience?.journalSnapshot(d,id))throw Error('Referensi atau bukti jurnal tidak sesuai');
   const prior=known.get(id),next=d.demo===true?[]:root.JTCheckoutExperience.changes(prior,d);
   if(next.length)notices=next;
   const changed=!view||JSON.stringify(view)!==JSON.stringify(d);
   lastRead=Date.now();known.set(id,d);view=d;
   if(!background||changed){render()}else updateNotice();
  }catch(e){if(at!==generation)return;view=null;known.delete(id);notices=[];lastRead=0;secrets.delete(id);detail.innerHTML='<a href="#/pesanan">Kembali ke Pesanan saya</a><p class="jd-warning">'+esc(e.message)+'; jangan mengulang pembayaran atau pemesanan.</p><button type="button" id="jtP4Retry" class="btn-secondary">Masukkan ulang token</button>';el('jtP4Retry').onclick=()=>route(r)}finally{if(at===generation)reading=false}
 }
 function refreshJournal(){
  if(!active||!view||view.demo===true||reading||busy||!secrets.has(active.id))return;
  const r={name:'orders',packageId:active.id,day:active.part};void readCurrent(r,generation,secrets.get(active.id),true);
 }
 root.setInterval(()=>{if(root.JTCheckoutExperience?.shouldRefresh({visible:doc.visibilityState==='visible',active:jtActiveRoute.name==='orders'&&!!active&&!!view&&view.demo!==true,hasToken:!!active&&secrets.has(active.id),reading,busy,elapsed:Date.now()-lastRead}))refreshJournal()},1000);
 function updateNotice(){
  if(!view||view.demo===true||!active)return;
  const node=el('jtJournalNotice');if(!node)return;
  const stamp=el('jtJournalReadAt');if(stamp)stamp.textContent='Jurnal dibaca pada '+new Date(lastRead).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})+' WIB. Pemeriksaan baca-saja setiap 2 menit saat halaman aktif.';
  const msg=el('jtJournalChanges');if(msg){const content=notices.length?notices.join(' '):'Belum ada perubahan baru yang teramati dalam sesi ini.';if(msg.textContent!==content)msg.textContent=content;}
 }
 function mountNotice(){
  if(!view||view.demo===true)return;
  const section=doc.createElement('section');section.id='jtJournalNotice';section.className='panel jt-journal-notice';section.setAttribute('aria-label','Pembaruan status pesanan');
  section.innerHTML='<h3>Pembaruan status pesanan</h3><p id="jtJournalReadAt" class="help-text"></p><p id="jtJournalChanges" role="status" aria-live="polite"></p><p class="help-text">Berdasarkan jurnal JogjaTrip, bukan jaminan pembaruan langsung dari provider. Tidak ada pesan eksternal atau transaksi baru.</p><div class="order-actions"><button type="button" id="jtJournalRefresh" class="btn-secondary">Periksa jurnal sekarang</button><button type="button" id="jtJournalDismiss" class="btn-secondary">Tandai sudah dibaca</button></div>';
  detail.prepend(section);el('jtJournalRefresh').onclick=refreshJournal;el('jtJournalDismiss').onclick=()=>{notices=[];updateNotice()};updateNotice();
 }
 const stateLabel=x=>labels[x]||'Belum diketahui';
 const reservationLabel=x=>x.excludedFromPayment?'Tidak disertakan':x.reservationState?root.JTUXStatus.reservation(x.reservationState):stateLabel(x.state);
 const payLabel=x=>x.excludedFromPayment?'Tidak ditagih':paymentLabels[x.paymentState]||'Belum terverifikasi';
 const card=(x,i)=>'<article class="jd-item"><h3>'+esc(names[x.kind||x.provider]||'Layanan')+'</h3><p>'+esc(x.name||x.lineId||'Referensi komponen '+(i+1))+'</p><div class="jt-proof-status"><span class="jt-proof-badge">Reservasi: '+esc(reservationLabel(x))+'</span><span class="jt-proof-badge">Pembayaran: '+esc(payLabel(x))+'</span></div>'+ (x.excludedFromPayment?'<p>Tidak ditagih · Rp 0 (harga awal '+money(x.amount)+')</p>':Number.isSafeInteger(x.amount)?'<p>'+money(x.amount)+'</p>':'')+(x.period?'<p>'+esc(jtFormatRange(x.period.startDate,x.period.endDate))+'</p>':'')+(x.originalName?'<p>Diganti: '+esc(x.originalName)+'</p>':'')+(x.providerPaymentState?'<p>Pembayaran provider: '+esc(x.providerPaymentState)+' · '+(x.refundState==='done'?Number.isSafeInteger(x.refundAmount)?'Refund asal '+money(x.refundAmount):'Nominal refund perlu diperiksa':'Refund asal belum terverifikasi')+'</p>':'')+(x.refundPolicy?'<p class="help-text">'+esc(x.refundPolicy.text)+'</p>':'')+(!x.excludedFromPayment&&x.state==='CONFIRMED'&&!x.cancellationState?'<p class="help-text">Pembatalan memerlukan persetujuan operator staging yang masih berlaku. Siapkan referensi checkout lama dan kode rahasia; jangan buat pesanan baru. Jika penyedia tidak mendukung pembatalan otomatis, hubungi penyedia untuk penanganan manual.</p>':'')+(x.cancellationState==='requested'?'<p>Pembatalan sedang dipastikan; refund belum terverifikasi.</p>':x.cancellationState==='done'?'<p>Pembatalan terverifikasi · '+(Number.isSafeInteger(x.refundAmount)?'refund simulasi '+money(x.refundAmount):'nominal refund belum terverifikasi')+'</p>':x.cancellationState==='rejected'?'<p>Pembatalan ditolak sesuai kebijakan provider. Hubungi penyedia menggunakan referensi layanan ini; refund belum terjadi.</p>':'')+'</article>';
 function financialPanel(d,receipt=false){
  const ux=root.JTCheckoutExperience,f=ux?.financial(d),quote=Number.isSafeInteger(d.pricing?.payable)&&d.pricing.payable>=0?money(d.pricing.payable):'Belum terverifikasi';
  const amount=(label,value)=>'<div class="price-row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
  const rows=(d.items||[]).filter(x=>!x.excludedFromPayment).map((x,i)=>{
   const r=ux?.refundLine(x);if(!r||r.state==='none')return '';
   const title=esc(names[x.provider]||'Penyedia')+' · '+esc(x.lineId||'Layanan '+(i+1));
   const body=r.state==='done'&&f?amount('Refund terverifikasi',money(r.refund))+amount(r.kind==='cancellation'?'Potongan pembatalan provider':'Potongan kegagalan layanan',money(r.deduction)): '<p>'+esc(r.state==='pending'?'Refund belum terverifikasi; periksa status.':r.state==='rejected'?'Pembatalan ditolak; tidak ada refund yang terbukti.':'Bukti refund belum konsisten dengan ledger; perlu rekonsiliasi.')+'</p>';
   return '<div class="jt-refund-line"><h4>'+title+'</h4>'+body+'</div>';
  }).join('');
  const lineItems=receipt?'<section class="jt-receipt-items"><h4>Rincian layanan</h4>'+(d.items||[]).map((x,i)=>'<div class="jt-receipt-item"><strong>'+esc(names[x.provider]||'Penyedia')+'</strong><p>'+esc(x.lineId||'Layanan '+(i+1))+'</p>'+amount(x.excludedFromPayment?'Tidak ditagih':'Harga layanan tercatat',x.excludedFromPayment?money(0):Number.isSafeInteger(x.amount)&&x.amount>=0?money(x.amount):'Belum terverifikasi')+'<p>Reservasi: '+esc(reservationLabel(x))+' · Pembayaran: '+esc(payLabel(x))+'</p>'+(ux?.voucherEligible(x)?'<p>Voucher penyedia: '+esc(x.voucher.code)+'</p>':'')+'</div>').join('')+'</section>':'';
  const summary=f?'<p>Status ledger: '+esc(paymentLabels[f.state]||f.state)+'</p>'+amount('Pembayaran tercatat (simulasi)',money(f.paid))+amount('Total refund tercatat (simulasi)',money(f.refunded))+amount('Pembayaran bersih setelah refund',money(f.netPaid)):'<p class="jd-warning">Pembayaran bersih belum dapat diverifikasi dari ledger. Total pesanan bukan bukti pembayaran.</p>';
  return '<section class="panel jt-financial-summary" aria-label="Rincian pembayaran dan pengembalian"><h3>Rincian pembayaran &amp; pengembalian</h3>' +lineItems+amount('Total pesanan tercatat',quote)+summary+'<p class="help-text">Potongan pembatalan mengikuti pemilik layanan. Pada Contract 0.3, JogjaTrip tidak menambahkan potongan platform. Riwayat lama tetap mengikuti jurnal asal. Nominal final hanya berdasarkan bukti provider dan jurnal simulasi. Saldo bersih bukan seluruhnya potongan: layanan yang tetap berlaku masih termasuk di dalamnya.</p>'+rows+'<p class="help-text">Bukti ringkasan akademik; bukan faktur pajak, transfer uang nyata, atau jaminan refund.</p></section>';
 }
 function render(){
  if(!view||!active)return;
  const d=view,id=active.id,components=d.demo?d.components:d.items,confirmed=components.filter(x=>d.demo?['CONFIRMED','REPLACED'].includes(x.state)&&x.voucher:root.JTCheckoutExperience?.voucherEligible(x)===true);
  const head='<a href="#/pesanan">Kembali ke Pesanan saya</a><p class="section-tag">'+esc(d.correlationId||id)+'</p>';
  const tabs='<div class="order-actions"><a class="btn-secondary" href="'+link(id)+'">Status pesanan</a><a class="btn-secondary" href="'+link(id,'bukti')+'">Voucher</a><a class="btn-secondary" href="'+link(id,'perubahan')+'">Perubahan jadwal</a></div>';
  if(active.part==='bukti'){renderVoucher(d,confirmed,head,tabs);mountNotice();return}
  if(active.part==='perubahan'){renderSchedule(d,head,tabs);mountNotice();return}
  let extra='';
  if(d.demo&&d.resolution){const r=d.resolution;extra='<section class="panel"><h3>Pilih pemulihan komponen '+esc(names[r.kind])+'</h3><p>Komponen lain tetap. Pilihan ini hanya contoh, bukan HOLD provider.</p><p>Alternatif contoh (bukan HOLD) berlaku sampai '+esc(new Date(r.expiresAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB.</p><fieldset><legend>Pilih pengganti</legend>'+r.alternatives.map(a=>'<label><input type="radio" name="p4Alt" value="'+esc(a.id)+'"> '+esc(a.name)+' · '+money(a.amount)+' · Selisih '+money(a.delta)+'</label>').join('')+'</fieldset><p>Refund setelah diskon dihitung ulang: '+money(r.refund)+'. Diskon setelah refund: '+money(r.discountAfterRefund)+'.</p><div class="order-actions"><button class="btn-secondary" type="button" id="jtP4Replace" disabled>Pakai pengganti (simulasi)</button><button class="btn-secondary" type="button" id="jtP4Refund" '+(r.refundExtra?'disabled':'')+'>Batalkan komponen, refund '+money(r.refund)+' (simulasi)</button></div></section>'}
  detail.innerHTML=head+'<h2>'+esc(d.orderStatus==='pending_confirmation'?'Sedang dipastikan':d.orderStatus==='partially_fulfilled'?'Sebagian terkonfirmasi':stateLabel(d.status))+'</h2>'+ (d.demo?banner:'<p class="banner">Status dari jurnal D1. Tidak ada tindakan finansial atau perubahan provider yang dilakukan dari layar ini.</p>')+tabs+
   (d.status==='UNKNOWN'?'<p class="jd-warning">Status belum pasti. Jangan membayar atau memesan ulang. Hubungi operator untuk rekonsiliasi.</p>':'')+
   (!d.demo&&d.status==='PARTIAL'?'<p class="jd-warning">Sebagian layanan terkonfirmasi. Baris lain belum terverifikasi; jangan menganggap dana sudah dikembalikan sampai jurnal refund tersedia.</p>':'')+
   (d.demo?'<div class="jd-stat"><div><span>Ledger contoh</span><strong>'+esc(paymentLabels[d.paymentState]||d.paymentState)+'</strong></div><div><span>Total setelah penyesuaian</span><strong>'+money(d.paid)+'</strong></div><div><span>Refund simulasi</span><strong>'+money(d.refunded)+'</strong></div></div><p>Diskon '+money(d.discount)+' · Biaya layanan '+money(d.fee)+' · Tambahan simulasi '+money(d.additionalPaid)+'</p>':'')+
   (!d.demo?financialPanel(d):'')+(d.correlationId?[...components].sort((a,b)=>String(a.period?.startDate||'').localeCompare(String(b.period?.startDate||''))).map(card):components.map(card)).join('')+extra+
   (d.demo?'<section class="panel"><h3>Log kejadian contoh</h3>'+d.log.map(l=>'<p>'+esc(new Date(l.at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB · '+esc(l.message)+'</p>').join('')+'<button type="button" id="jtP4CopyToken" class="btn-secondary">Salin token akses contoh</button></section>':Array.isArray(d.log)?'<section class="panel"><h3>Log jurnal D1</h3>'+d.log.map(l=>'<p>'+esc(l.at)+' · '+esc(names[l.provider])+' · '+esc(l.operation)+' · '+esc(l.state)+'</p>').join('')+'</section>':'')+
   '<button type="button" class="btn-secondary" id="jtP4Refresh">Periksa status terbaru</button><p id="jtP4ActionStatus" role="status"></p>';
  el('jtP4Refresh').onclick=()=>d.demo?route({name:'orders',packageId:id,day:active.part}):refreshJournal();mountNotice();
  if(el('jtP4CopyToken'))el('jtP4CopyToken').onclick=async()=>{try{await navigator.clipboard.writeText(secrets.get(id));el('jtP4ActionStatus').textContent='Token disalin. Simpan secara aman; jangan bagikan.'}catch{el('jtP4ActionStatus').textContent='Clipboard tidak tersedia.'}};
  if(el('jtP4Replace')){detail.querySelectorAll('[name=p4Alt]').forEach(x=>x.onchange=()=>{el('jtP4Replace').disabled=!d.resolution.replacementAvailable||busy});el('jtP4Replace').onclick=()=>{const x=detail.querySelector('[name=p4Alt]:checked');if(x)mutate('replace',x.value)};el('jtP4Refund').onclick=()=>mutate('refund')}
 }
 function voucherCode(x){return typeof x.voucher==='string'?x.voucher:x.voucher?.code}
 function pattern(value){let seed=2166136261;for(const c of value)seed=Math.imul(seed^c.charCodeAt(0),16777619);const cells=[];for(let y=0;y<21;y++)for(let x=0;x<21;x++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;if(seed&1)cells.push('<rect x="'+x+'" y="'+y+'" width="1" height="1"/>')}return '<svg class="jt-demo-qr" viewBox="-2 -2 25 25" role="img" aria-label="Pola QR contoh, tidak dapat dipindai"><g fill="currentColor">'+cells.join('')+'</g></svg>'}
 function renderVoucher(d,confirmed,head,tabs){
  detail.innerHTML=head+'<h2>Bukti pesanan &amp; voucher simulasi</h2>'+(d.demo?banner:'<p class="banner">Kode berikut tercatat dari penyedia dalam transaksi simulasi. Bukan bukti pembayaran uang nyata.</p>')+tabs+(!d.demo?financialPanel(d,true):'')+(confirmed.length?'<div class="panel"><label>Pilih tiket atau voucher<select id="jtP4Ticket">'+confirmed.map((x,i)=>'<option value="'+i+'">'+esc(names[x.kind||x.provider]+(x.lineId?' · '+x.lineId:''))+'</option>').join('')+'</select></label><div id="jtP4Voucher"></div><button class="btn-secondary" type="button" id="jtP4CopyVoucher">Salin kode</button></div>':'<p>Belum ada voucher yang terkonfirmasi.</p>');
  if(!d.demo&&root.JTCheckoutExperience?.financial(d)){
   const print=doc.createElement('button');print.className='btn-secondary jt-print-summary';print.type='button';print.textContent='Cetak / Simpan PDF bukti simulasi';print.onclick=()=>root.print();detail.append(print);
  }
  if(!confirmed.length)return;
  const show=()=>{const x=confirmed[selectedTicket]||confirmed[0],v=voucherCode(x);el('jtP4Voucher').innerHTML='<h3>'+esc(x.name||names[x.kind||x.provider])+'</h3><p><strong>'+esc(v)+'</strong></p>'+(d.demo?pattern(v)+'<p>QR contoh · bukan tiket resmi dan tidak dapat dipakai untuk masuk.</p>':'<p>Kode voucher penyedia; tidak dibuat ulang oleh JogjaTrip.</p>')};
  selectedTicket=0;show();el('jtP4Ticket').onchange=e=>{selectedTicket=Number(e.target.value);show()};el('jtP4CopyVoucher').onclick=()=>navigator.clipboard?.writeText(voucherCode(confirmed[selectedTicket]||confirmed[0])).catch(()=>{});
 }
 function renderSchedule(d,head,tabs){
  const activeKind=k=>d.demo&&d.status!=='UNKNOWN'&&d.components.some(x=>x.kind===k&&['CONFIRMED','REPLACED'].includes(x.state));
  const s=d.schedule;
  detail.innerHTML=head+'<h2>Perubahan jadwal</h2>'+tabs+(d.demo?banner+'<p class="section-tag">Contoh skenario H-1</p>':'<p>Perubahan provider belum terverifikasi; tidak ada perubahan otomatis.</p>')+
   (activeKind('wisata')?'<section class="panel"><h3>Perubahan besar · Hari 2</h3><p>Destinasi contoh ditutup. Usulan pengganti belum mengubah tiket.</p><div class="jd-item"><p>12.30–15.00 · Destinasi awal · '+(s.major==='accepted'?'Diganti':s.major==='retained'?'Dipertahankan (perlu rencana ulang)':'Ditutup (contoh)')+'</p><p>'+(s.alternative==='other'?'13.00–15.30 · Alternatif contoh B':'12.45–15.15 · Alternatif contoh A')+' · '+(s.major==='accepted'?'Diterima':'Usulan')+'</p></div><div class="order-actions">'+(s.major==='pending'?'<button class="primary" data-p4-action="accept-schedule">Terima pengganti</button><button class="btn-secondary" data-p4-action="choose-alternative" data-p4-option="'+(s.alternative==='other'?'near':'other')+'">Lihat alternatif lain</button><button class="btn-secondary" data-p4-action="retain-schedule">Pertahankan rencana asli</button>':'<button class="btn-secondary" data-p4-action="undo-schedule">Urungkan keputusan</button>')+'</div></section>':'')+
   (activeKind('transport')?'<section class="panel"><h3>Perubahan kecil · pengembalian kendaraan</h3><p>11.00 → 11.15 WIB (contoh). '+(s.minor==='applied'?'Diterapkan pada rencana contoh.':'Dibatalkan; kembali ke 11.00.')+'</p><button class="btn-secondary" data-p4-action="'+(s.minor==='applied'?'undo-minor':'restore-minor')+'">'+(s.minor==='applied'?'Urungkan':'Terapkan kembali')+'</button></section>':'')+
   (d.demo?'<section class="panel"><h3>Riwayat keputusan</h3>'+(s.history.length?s.history.map(h=>'<p>'+esc(h.message)+'</p>').join(''):'<p>Belum ada perubahan oleh pengguna.</p>')+'</section>':'')+'<p id="jtP4ActionStatus" role="status"></p>';
  detail.querySelectorAll('[data-p4-action]').forEach(b=>b.onclick=()=>mutate(b.dataset.p4Action,b.dataset.p4Option));
 }
 async function mutate(action,option){
  if(!enabled||busy||!view?.demo||view.status==='UNKNOWN'||!active)return;
  const d=view,id=active.id,at=generation;
  const alt=d.resolution?.alternatives.find(x=>x.id===option);
  const message=action==='refund'?'Setujui refund simulasi '+money(d.resolution?.refund)+' dan diskon baru '+money(d.resolution?.discountAfterRefund)+'?':action==='replace'?'Setujui pengganti contoh dengan selisih '+money(alt?.delta)+'?':'Setujui perubahan rencana contoh?';
  if(!await root.JTUXDialog.confirm(message)||at!==generation||busy||view!==d)return;
  busy=true;detail.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{const next=await requestDemo('/api/phase4/demo-orders/'+id,secrets.get(id),{action,...(option?{option}:{}),revision:d.revision,consent:true});if(at===generation&&next.demo&&next.id===id){view=next;known.set(id,next);render()}}
  catch(e){if(at===generation){el('jtP4ActionStatus').textContent=e.message+'; periksa status sebelum mencoba lagi.';const b=doc.createElement('button');b.className='btn-secondary';b.textContent='Periksa status';b.onclick=()=>route({packageId:id,day:active.part});detail.append(b)}}
  finally{busy=false}
 }
 root.JTPhase4Orders=Object.freeze({setEnabled(v){enabled=v===true;history();checkout();if(jtActiveRoute.name==='orders'&&jtActiveRoute.packageId)route(jtActiveRoute)},route,leave,checkout,openJournal(id,token){if(validId(id)&&validToken(token)){if(secrets.get(id)!==token){known.delete(id);notices=[]}secrets.set(id,token);if(!known.has(id))known.set(id,{demo:false});try{sessionStorage.setItem(journalKey,JSON.stringify([...new Set([...journalIds(),id])].slice(-20)))}catch{}nav(id)}}});
 for(const bid of ['lookupBtn','syncBtn'])el(bid)?.addEventListener('click',e=>{const id=el('lookupId').value.trim(),token=el('lookupToken').value.trim();if(validId(id)&&validToken(token)){e.preventDefault();e.stopImmediatePropagation();el('lookupToken').value='';if(secrets.get(id)!==token){known.delete(id);notices=[]}secrets.set(id,token);nav(id)}},true);
 mountDemo();if(jtActiveRoute.name==='orders')route(jtActiveRoute);else checkout();
})(window);
