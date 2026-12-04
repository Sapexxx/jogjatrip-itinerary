'use strict';
// One checkout view. Only the existing authenticated plan preparation can mutate D1;
// no payment or provider HOLD/CONFIRM is authorized by a browser claim.
(function(root){
 const labels={hotel:'JogjaStay (Hotel)',wisata:'JogjaWisata (Tiket wisata)',transport:'JogjaTrans (Kendaraan)',native:'Itinerary Jogja'};
 const get=id=>document.getElementById(id);
 const fresh=at=>Number.isFinite(at)&&at>0&&Date.now()-at>=0&&Date.now()-at<300000;
 let context=null,holdProof=null,holdStatusUnknown=false,timerNotice='',progressSnapshot=null;
 const touched=new Set();
 function updateProgress(){const ux=root.JTCheckoutExperience;if(!ux||!context)return;ux.progress(document,get('jtCheckoutProgress'),ux.phase(progressSnapshot,{customerValid:ux.readCustomer(document).valid,recovery:!!context.recovery,unknown:holdStatusUnknown&&!progressSnapshot}));}
 function validateFields(show=false){const ux=root.JTCheckoutExperience;if(!ux)return;const result=ux.readCustomer(document);for(const [id,key,error] of [['ibName','name','jtNameError'],['ibEmail','email','jtEmailError'],['ibPhone','phone','jtPhoneError']]){const node=get(id),hint=get(error);if(!hint)continue;const msg=!node.disabled&&(show||touched.has(id))?result.errors[key]||'':'';hint.textContent=msg;if(msg)node.setAttribute('aria-invalid','true');else node.removeAttribute('aria-invalid')}updateProgress()}
 for(const id of ['ibName','ibEmail','ibPhone']){get(id)?.addEventListener?.('blur',()=>{touched.add(id);validateFields()});get(id)?.addEventListener?.('input',()=>{touched.add(id);validateFields()})}
 function currentPlan(){return root.JTInteropI5Plan?.()}
 function planValid(mode){
  const p=currentPlan();if(!p?.id||!fresh(integrated.quoteAt)||!p.quote?.available||!Number.isSafeInteger(p.quote.total)||p.quote.total<0||!p.items.length||p.quote.items.length!==p.items.length||root.JTPhase2CheckoutBlocked?.())return false;
  return mode==='itinerary'||root.JTSingleServiceBuilderEnabled!==true&&p.items.length===1&&p.items[0].type===mode;
 }
 function pkgValid(id){return !!pkgState.selected&&pkgState.selected.id===id&&fresh(pkgState.quoteAt)&&pkgState.quote?.available===true&&Number.isSafeInteger(pkgState.quote.pricing?.total)&&pkgState.quote.pricing.total>=0}
 function valid(route){
  if(!context||route.name!=='checkout'||route.day!==context.mode||route.packageId!==context.packageId)return false;
  if(context.recovery)return !!currentPlan()?.id&&jtDraftLocked();
  return context.mode==='package'?(context.packageId==='custom'?root.JTPhase3Package?.quote()===context.quote&&context.quote.available:pkgValid(context.packageId)&&pkgState.quote===context.quote):planValid(context.mode)&&integrated.quote===context.quote;
 }
 function openPlan(mode='itinerary'){if(!planValid(mode)){toast('Periksa harga dan pilihan terbaru dahulu.');return}context={mode,quote:integrated.quote};page('checkout',mode)}
 function openSingle(){if(root.JTSingleServiceBuilderEnabled===true){openPlan('itinerary');return}const p=currentPlan();if(p?.items.length===1&&['hotel','transport'].includes(p.items[0].type))openPlan(p.items[0].type)}
 function openPackage(){const id=pkgState.selected?.id;if(!pkgValid(id)){toast('Periksa harga paket dahulu.');return}context={mode:'package',packageId:id,quote:pkgState.quote};page('checkout','package',id)}
 function openCustom(q){if(root.JTPhase3Package?.quote()!==q||!q?.available)return;context={mode:'package',packageId:'custom',quote:q};page('checkout','package','custom')}
 function openRecovery(){if(!currentPlan()?.id||!jtDraftLocked())return;context={mode:'itinerary',recovery:true};page('checkout','itinerary')}
 function refreshActions(){const p=currentPlan();get('jtCheckoutActions').hidden=!planValid('itinerary');get('jtCheckoutSingle').hidden=root.JTSingleServiceBuilderEnabled===true||!(p?.items.length===1&&['hotel','transport'].includes(p.items[0].type));get('jtCheckoutRecovery').hidden=!(p?.id&&jtDraftLocked())}
 function canPrepare(){return jtActiveRoute.name==='checkout'&&context?.mode!=='package'&&!context?.recovery&&valid(jtActiveRoute)}
 function simulationContext(){
  if(jtActiveRoute.name!=='checkout'||!context)return null;
  const p=currentPlan(),q=context.quote;
  if(context.mode==='package')return {mode:'package',id:context.packageId,quote:q,selection:context.packageId==='custom'?{items:q.items.map(x=>x.item),...(q.primaryKind?{primaryKind:q.primaryKind}:{})}:packageBody(),valid:valid(jtActiveRoute)};
  return {mode:'plan',id:p?.id,quote:q,valid:valid(jtActiveRoute),recovery:!!context.recovery};
 }
 function showVerifiedHold(data){
  if(jtActiveRoute.name!=='checkout'||!context)return;
  const scope=simulationContext();
  if(data){const prior=scope.mode==='plan'&&scope.id?root.JTInteropI5Mounted?.manager.get('plan:'+scope.id):null;
   if(data.source?data.source.kind!==scope.mode||data.source.id!==scope.id:!prior||prior.orderId!==data.orderId)return;
  }
  progressSnapshot=data?.verifiedBy==='D1_JOURNAL'?data:null;
  // Display only the approved amount returned for this checkout, never an old quote after selection changes.
  const total=get('jtCheckoutTotal');
  if(total){if(progressSnapshot&&Number.isSafeInteger(data.pricing?.payable)&&data.pricing.payable>=0){
   total.innerHTML='<div class="price-row total"><span>Total pesanan tercatat (simulasi)</span><strong>'+money(data.pricing.payable)+'</strong></div>';
  }else total.textContent='Total terbaru belum terverifikasi. Periksa status pesanan sebelum melanjutkan.';}
  holdStatusUnknown=true;holdProof=data?.verifiedBy==='D1_JOURNAL'&&data.status==='AWAITING_CONFIRMATION'&&Number.isFinite(Date.parse(data.holdExpiresAt))?{orderId:data.orderId,expiresAt:data.holdExpiresAt,ledgerState:data.ledgerState}:null;tick();updateProgress()
 }
 function tick(){const node=get('jtCheckoutCountdown'),notice=get('jtCheckoutTimerNotice');let msg='';
 if(holdProof){const seconds=Math.max(0,Math.ceil((Date.parse(holdProof.expiresAt)-Date.now())/1000));node.textContent=seconds?'Pilihanmu ditahan '+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'):'Masa penahanan berakhir';msg=seconds>120?'Pilihan ditahan. Selesaikan pembayaran simulasi sebelum batas aman.':seconds?'Waktu tersisa dua menit atau kurang. Periksa status sebelum melanjutkan.':'Waktu habis. Periksa status dan pelepasan stok sebelum memilih ulang; jangan bayar atau pesan ulang.'}
 else {node.textContent=progressSnapshot?.status==='CONFIRMED'?'Penahanan selesai; lihat bukti pesanan.':progressSnapshot?.status==='COMPENSATED'?'Penahanan selesai; periksa hasil pesanan.':progressSnapshot?.status==='NOT_STARTED'?'Belum ditahan':context?.recovery||holdStatusUnknown?'Status penahanan perlu diperiksa.':'Belum ditahan';msg=node.textContent}
 if(msg!==timerNotice){timerNotice=msg;if(notice)notice.textContent=msg;updateProgress()}
 if(jtActiveRoute.name==='checkout'&&context&&!context.recovery&&!holdProof&&!holdStatusUnknown&&!valid(jtActiveRoute)){get('jtCheckoutBlock').textContent='Harga atau pilihan kedaluwarsa. Kembali untuk memeriksa ulang, atau periksa status pesanan bila belum pasti.';root.JTInteropI5Mounted?.refresh('plan')}}
 function servicePeriod(item){if(!item)return '';const start=item.type==='hotel'?item.checkIn:item.type==='transport'?item.startDate:item.visitDate,end=item.type==='hotel'?item.checkOut:item.type==='transport'?item.endDate:start;if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||''))return '';return start===end?jtFormatDate(start):jtFormatRange(start,end)}
 function render(route){
  if(!valid(route))return;
  const packageMode=context.mode==='package',p=currentPlan(),q=context.quote;
  get('jtCheckoutTitle').textContent=packageMode?(q.primaryKind?'Tinjau layanan dan tambahan':'Tinjau paket'):context.mode==='hotel'?'Tinjau hotel':context.mode==='transport'?'Tinjau kendaraan':'Tinjau itinerary';
  get('jtCheckoutBack').href=packageMode?(context.packageId==='custom'?'#/paket/rakit':'#/paket/'+context.packageId):context.mode==='hotel'?'#/hotel':context.mode==='transport'?'#/kendaraan':'#/itinerary';
  get('jtPlanCheckoutPanel').hidden=false;
  get('ibCustomer').hidden=!!context.recovery;
  const panel=get('jtPlanCheckoutPanel').querySelector('.jt-i5-checkout');if(panel)panel.hidden=packageMode;
  for(const id of ['ibName','ibEmail','ibPhone'])get(id).disabled=(packageMode&&!root.JTPhase3SimulationUI?.enabled())||!!context.recovery;
  const rows=context.recovery?[]:packageMode?q.items.map(x=>({type:x.item.type,title:(q.primaryKind?(x.required?'Layanan utama · ':'Add-on opsional · '):'')+x.componentId,amount:x.amount,period:servicePeriod(x.item)})):q.items.map(x=>({...x,period:servicePeriod(planState.activities.find(a=>a.id===x.activityId)?.sourceItem)}));
  get('jtCheckoutRows').innerHTML=rows.map(x=>'<div class="price-row"><div><strong>'+escapeHTML(labels[x.type]||x.type)+'</strong><p>'+escapeHTML(x.title||'Layanan terpilih')+'</p>'+(x.period?'<p>'+escapeHTML(x.period)+'</p>':'')+'</div><strong>'+money(x.amount)+' (simulasi)</strong></div>').join('');
  const providers=[...new Set(rows.map(x=>labels[x.type]).filter(x=>x&&x!==labels.native))];
  get('jtCheckoutConsent').textContent=providers.length?'Nama, email dan telepon hanya dibagikan kepada '+providers.join(', ')+'.':'Periksa status pesanan dengan kode rahasia.';
  get('jtCheckoutTotal').innerHTML=context.recovery?'Status belum pasti. Perbarui status pesanan; jangan membayar atau memesan ulang.':'<div class="price-row total"><span>Total pembayaran (simulasi)</span><strong>'+money(packageMode?q.pricing.total:q.total)+'</strong></div>';
  holdProof=null;holdStatusUnknown=false;progressSnapshot=null;touched.clear();timerNotice='';get('jtCheckoutCountdown').textContent=context.recovery?'Status penahanan perlu diperiksa.':'Belum ditahan';
  get('jtCheckoutBlock').textContent=root.JTProductionCheckoutEnabled===true?'Pembayaran hanya simulasi. Tidak ada uang nyata yang ditransfer.':packageMode?'Pembayaran simulasi hanya tersedia dalam pengujian yang disetujui. Tidak ada uang nyata yang ditransfer.':context.recovery?'Perbarui status pesanan terlebih dahulu; jangan membuat pesanan atau pembayaran baru.':'Persiapan referensi hanya tersedia jika server mengizinkan. Pembayaran simulasi belum diaktifkan.';
  root.JTInteropI5Mounted?.refresh('plan');root.JTPhase3SimulationUI?.open(simulationContext());validateFields();updateProgress();
 }
 function invalidate(){if(context&&context.mode!=='package'&&!context.recovery){context=null;if(jtActiveRoute.name==='checkout')page('journey')}refreshActions()}
 function invalidatePackage(){if(context?.mode==='package'&&context.packageId!=='custom'){context=null;if(jtActiveRoute.name==='checkout')page('packages')}}
 function leave(){root.JTPhase3SimulationUI?.close();holdProof=null;holdStatusUnknown=false;progressSnapshot=null;touched.clear();for(const id of ['ibName','ibEmail','ibPhone']){get(id).value='';get(id).disabled=false;get(id).removeAttribute?.('aria-invalid')}for(const id of ['jtNameError','jtEmailError','jtPhoneError']){const n=get(id);if(n)n.textContent=''}context=null;root.JTInteropI5Mounted?.refresh('plan')}
 root.JTPhase3Checkout=Object.freeze({valid,render,openPlan,openSingle,openPackage,openCustom,openRecovery,refreshActions,invalidate,invalidatePackage,leave,canPrepare,showVerifiedHold,simulationContext,validateFields});
 refreshActions();root.setInterval(()=>{if(jtActiveRoute.name==='checkout')tick();},1000);
})(window);
