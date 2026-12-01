// The Worker remains authoritative; the browser must deny unknown health states.
(() => {
 const notice=document.getElementById('uxJourneyNotice');
 const singleOptions=document.querySelector('.jt-single-options');
 // A single-service start is an opt-in checkout path, not an unverified public shortcut.
 if(singleOptions)singleOptions.hidden=true;
 const targets='#ibBook';
 let bookingAllowed=false;
 const previouslyDisabled=new WeakMap();
 const show=message=>{if(notice)notice.textContent=message};
 const disable=()=>document.querySelectorAll(targets).forEach(button=>{
  if(!previouslyDisabled.has(button))previouslyDisabled.set(button,button.disabled);
  button.disabled=true;button.setAttribute('aria-disabled','true');
 });
 // Install this guard before the asynchronous health call.
 document.addEventListener('click',event=>{
  if(bookingAllowed)return;
  const button=event.target.closest?.(targets);
  if(!button)return;
  event.preventDefault();event.stopImmediatePropagation();
  show('Checkout belum terverifikasi. Tidak ada reservasi atau pembayaran yang dibuat.');
 },true);
 disable();
 (async()=>{
  try{
   const response=await fetch('/api/health',{cache:'no-store'});
   if(!response.ok){show('Kesiapan checkout belum dapat diverifikasi. Simpan rencana; jangan melakukan booking.');disable();return}
   const health=await response.json();
   window.JTContract03PricingEnabled=health.contract03PricingEnabled===true;
   window.JTContract03CheckoutEnabled=health.contract03CheckoutEnabled===true&&window.JTContract03PricingEnabled;
   window.JTContract03CancelEnabled=health.contract03CancelEnabled===true&&window.JTContract03CheckoutEnabled;
   window.JTSingleServiceBuilderEnabled=health.singleServiceBuilderEnabled===true&&window.JTContract03CheckoutEnabled;
   if(singleOptions)singleOptions.hidden=!window.JTSingleServiceBuilderEnabled;
   document.querySelectorAll('[data-jt-single="wisata"]').forEach(b=>b.hidden=!window.JTSingleServiceBuilderEnabled);
   window.JTPhase3Checkout?.refreshActions();
   window.JTContract03PriceChangeText=changes=>{
    if(!Array.isArray(changes)||!changes.length||changes.length>9||changes.some(x=>!Number.isInteger(x.line)||x.line<1||!Number.isSafeInteger(x.previous)||x.previous<0||!Number.isSafeInteger(x.current)||x.current<0))return 'Harga belum dapat diverifikasi. Periksa harga dan status referensi sebelumnya.';
    const idr=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
    return 'Harga berubah: '+changes.map(x=>'Baris '+x.line+' '+idr(x.previous)+' → '+idr(x.current)).join('; ')+'. Tidak ada HOLD atau pembayaran baru dari pemeriksaan ini. Periksa status referensi sebelumnya, cek harga baru dan setujui ulang sebelum melanjutkan.';
   };
   window.JTBookingEventHintsEnabled=health.bookingEventFeedEnabled===true;
   window.JTSavedPackages?.setEnabled(window.JTBookingEventHintsEnabled);
   window.JTProductionCheckoutEnabled=health.productionCheckoutEnabled===true&&health.productionReleaseReady===true&&health.bookingEnabled===true&&window.JTContract03CheckoutEnabled===true;
   window.JTInteropI5Mounted?.setPreparationEnabled(health.interopPreparationEnabled===true||window.JTProductionCheckoutEnabled,health.simulatedPaymentPreparationEnabled===true||window.JTProductionCheckoutEnabled);
   window.JTPhase4Orders?.setEnabled(health.phase4DemoEnabled===true&&health.bookingEnabled===false);
   window.JTPhase3SimulationUI?.setEnabled(health.simulationCustomerEnabled===true&&health.bookingEnabled===false);
   if(window.JTProductionCheckoutEnabled){window.JTPhase3SimulationUI?.setEnabled(true,true);disable();show('Pemesanan dan pembayaran simulasi tersedia pada halaman tinjauan.');return;}
   if(health.bookingEnabled !== false && health.bookingEnabled===true){
    // Legacy booking routes must not be a second path around the checkout saga.
    disable();
    show('Server mengizinkan booking, tetapi UI pembayaran terpadu masih memerlukan otorisasi saga.');
    return;
   }
   show('Anda dapat menyusun perjalanan dan memeriksa harga. Pemesanan belum tersedia.');
   disable();
  }catch{
   show('Kesiapan checkout tidak dapat diverifikasi. Pemesanan tidak tersedia.');
   disable();
  }
 })();
})();
