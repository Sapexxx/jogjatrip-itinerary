// Browser evidence without a frontend build dependency. All data is synthetic.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createDemo,changeDemo,demoOptions} from '../src/phase4-demo.ts';
import {randomUUID} from 'node:crypto';
const root=fileURLToPath(new URL('../web/',import.meta.url));
const out=process.env.UI_REPORT_DIR||'ui-report';
await fs.mkdir(out,{recursive:true});
const fixtures={hotels:[{hotelId:'H1',name:'Hotel contoh (fixture)',city:'Sleman'}],rooms:[{hotelId:'H1',roomId:'R1',roomType:'Standard',pricePerNight:250000,capacity:2,totalUnits:3}],destinations:[{id:1,name:'Wisata contoh (fixture)',region:'kabupaten-sleman',price:10000}],vehicles:[{id:'V1',name:'Kendaraan contoh (fixture)',type:'mobil',dailyPrice:200000,totalPrice:600000,days:3,unitsAvailable:2,available:true}]};
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
let mutationRequests=0;
const phase4Records=new Map();let demoRequests=0;
const adId='JT-'+'a'.repeat(32),adToken='b'.repeat(64);
const adDetail={orderId:adId,correlationId:'TRP-'+adId.slice(3),status:'PARTIAL',orderStatus:'partially_fulfilled',paymentMode:'simulated',verifiedBy:'D1_JOURNAL',pricing:{payable:1810000},financial:{verified:true,state:'partially_refunded',paid:1810000,refunded:289000,netPaid:1521000},items:[
 {index:0,provider:'hotel',lineId:'FIXTURE-L1',amount:1500000,state:'CONFIRMED',paymentVerified:true,paymentState:'paid',reservationState:'reserved',voucher:{code:'FIXTURE-HOTEL-VOUCHER'}},
 {index:1,provider:'transport',lineId:'FIXTURE-L2',amount:210000,state:'CANCELLED',paymentVerified:false,paymentState:'partially_refunded',reservationState:'cancelled',cancellationState:'done',refundState:'done',refundAmount:189000,voucher:{code:'STALE-TEST-VOUCHER'}},
 {index:2,provider:'wisata',lineId:'FIXTURE-L3',amount:100000,state:'REJECTED',paymentVerified:false,paymentState:'refunded',reservationState:'expired',providerPaymentState:'expired',refundState:'done',refundAmount:100000}
],log:[]};
let efResponse=adDetail,efReads=0,efUnavailable=false;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/interop/checkouts/'+adId+'/details'){
  res.setHeader('Content-Type','application/json');
  if(req.method!=='GET'){mutationRequests++;res.statusCode=403;res.end('{}');return}
  if(req.headers['x-interop-token']!==adToken){res.statusCode=404;res.end('{}');return}
  efReads++;if(efUnavailable){res.statusCode=503;res.end('{}');return}res.end(JSON.stringify(efResponse));return;
 }
 if(url.pathname.startsWith('/api/phase4/demo-orders')){
  const id=url.pathname.split('/')[4],token=req.headers['x-interop-token'];res.setHeader('Content-Type','application/json');
  try{
   if(!/^[a-f0-9]{64}$/.test(token||''))throw Error('auth');
   let d;
   if(req.method==='POST'){
    demoRequests++;let raw='';for await(const b of req)raw+=b;const body=JSON.parse(raw);
    if(!id){d=createDemo('JT-'+randomUUID().replace(/-/g,''),body.source,body.scenario,Date.now(),body.scope);phase4Records.set(d.id,{token,d});}
    else{const r=phase4Records.get(id);if(!r||r.token!==token||r.d.revision!==body.revision||body.consent!==true)throw Error('auth/revision');d=changeDemo(r.d,body.action,body.option,Date.now());r.d=d;}
   }else if(req.method==='GET'){const r=phase4Records.get(id);if(!r||r.token!==token)throw Error('auth');d=r.d;}else throw Error('method');
   res.end(JSON.stringify({...d,resolution:demoOptions(d,Date.now())}));return;
  }catch{res.statusCode=409;res.end(JSON.stringify({error:'Fixture demo rejected'}));return;}
 }
 if(url.pathname.startsWith('/api/')){
  const key=url.pathname.split('/').pop();
  let items=fixtures[key];
  if(key==='vehicles')items=items.map(x=>({...x,startDate:url.searchParams.get('startDate'),endDate:url.searchParams.get('endDate'),withDriver:false}));
  res.setHeader('Content-Type','application/json');
  if(req.method!=='GET'){mutationRequests++;res.statusCode=403;res.end(JSON.stringify({error:'Fixture server is read-only'}));return}
  res.end(JSON.stringify(items?{items,provider:key==='vehicles'?'transport':key}:key==='health'?{status:'ok',bookingEnabled:false,providers:{hotel:true,wisata:true,transport:true}}:[]));return;
 }
 try{
  const name=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!name.startsWith(root))throw Error('bad path');
  const data=await fs.readFile(name);
  res.setHeader('Content-Type',types[path.extname(name)]||'application/octet-stream');res.end(data);
 }catch{res.statusCode=404;res.end('Not found')}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'itinerary-ui-'));
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--remote-allow-origins=*','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr?.on('data',chunk=>{chromeLog=(chromeLog+chunk.toString()).slice(-6000)});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ws;const report=[],checks=[];
try{
 let port;
 for(let i=0;i<300;i++){try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await wait(100)}}
 if(!port)throw Error('Chrome did not start: '+chromeLog);
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 const target=pages.find(x=>x.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
 let id=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,[resolve,reject]);ws.send(JSON.stringify({id:n,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 await call('Page.enable');await call('Runtime.enable');
 for(const width of [360,375,390,768,1024,1440]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:base});
  for(let i=0;i<80;i++){if(await evaluate("document.readyState==='complete'&&typeof page==='function'").catch(()=>false))break;await wait(100)}
  await wait(300);
  // Assert the actual browser loaded every CSS module and rendered local SVG.
  const sheetExpr="(()=>{const root=[...document.styleSheets].find(s=>s.href?.endsWith('/style.css'));if(!root)return [];return [...root.cssRules].filter(r=>r.type===3).map(r=>({href:r.href,loaded:!!r.styleSheet?.cssRules?.length}))})()";
  const sheets=await evaluate(sheetExpr);
  const expectedSheets=['base.css','layout.css','components.css','pages/explore.css','pages/itinerary.css','pages/orders.css','accessibility.css'];
  const iconExpr="(()=>{const e=document.querySelector('.hero-actions svg use');try{const b=e?.getBBox();return !!b&&b.width>0&&b.height>0}catch{return false}})()";
  let svg=false;for(let i=0;i<30&&!svg;i++){svg=await evaluate(iconExpr);if(!svg)await wait(100)}
  checks.push({viewport:width,check:'CSS modules loaded',passed:expectedSheets.every(p=>sheets.some(s=>s.href?.endsWith(p)&&s.loaded)),sheets});
  checks.push({viewport:width,check:'Local SVG visible',passed:svg});
  const uxCheck=await evaluate("(()=>{const people=document.getElementById('jtPrefPeople'),home=document.getElementById('jtPrefPeople'),nights=document.getElementById('jtPrefNights');const before=Number(people.value),beforeHome=Number(home.value),beforeNight=nights.value;const plus=people.previousElementSibling?.querySelector('.ux-stepper-btn:last-of-type'),homePlus=home.previousElementSibling?.querySelector('.ux-stepper-btn:last-of-type'),nightFour=nights.previousElementSibling?.querySelector('[data-value=\"4\"]');if(!plus||!homePlus||!nightFour)return {ready:false,hasPlus:!!plus,hasHome:!!homePlus,hasNights:!!nightFour};page('explore');integrated.quote={total:1000,available:true};plus.click();const valueChanged=Number(people.value)===before+1,quoteReset=integrated.quote===null;nightFour.click();const nightChanged=nights.value==='4',buttonSize=Math.round(plus.getBoundingClientRect().height);people.value=String(before);people.dispatchEvent(new Event('change',{bubbles:true}));JTUXControls.sync('jtPrefPeople');nights.value=beforeNight;nights.dispatchEvent(new Event('change',{bubbles:true}));JTUXControls.sync('jtPrefNights');page('explore');homePlus.click();const homeChanged=Number(home.value)===beforeHome+1,homeSize=Math.round(homePlus.getBoundingClientRect().height);home.value=String(beforeHome);home.dispatchEvent(new Event('change',{bubbles:true}));JTUXControls.sync('jtPrefPeople');return {ready:true,valueChanged,quoteReset,homeChanged,nightChanged,buttonSize,homeSize}})()");
  checks.push({viewport:width,check:'UX controls preserve native values, quote reset and touch targets',passed:uxCheck.ready&&uxCheck.valueChanged&&uxCheck.quoteReset&&uxCheck.homeChanged&&uxCheck.nightChanged&&uxCheck.buttonSize>=44&&uxCheck.homeSize>=44,details:uxCheck});
  const uxRental=await evaluate("(()=>{page('transport');const type=document.getElementById('exploreRentType'),driver=document.getElementById('exploreRentDriver'),typeGroup=type.previousElementSibling,driverGroup=driver.previousElementSibling;const choose=(g,v)=>g?.querySelector('[data-value=\"'+v+'\"]')?.click();if(!typeGroup||!driverGroup)return {ready:false};choose(typeGroup,'motor');choose(driverGroup,'true');const autoType=type.value==='motor'&&typeGroup.querySelector('[aria-checked=\"true\"]')?.dataset.value==='motor'&&state.rentalError.includes('Motor tidak tersedia'),driverTrue=driver.value==='true'&&driverGroup.querySelector('[aria-checked=\"true\"]')?.dataset.value==='true';choose(driverGroup,'false');const autoDriver=driver.value==='false'&&driverGroup.querySelector('[aria-checked=\"true\"]')?.dataset.value==='false';choose(typeGroup,'all');return {ready:true,autoType,driverTrue,autoDriver}})()");
  checks.push({viewport:width,check:'Invalid motor-with-driver combination stays visible and fails closed',passed:uxRental.ready&&uxRental.autoType&&uxRental.driverTrue&&uxRental.autoDriver,details:uxRental});
  const uxKeyboard=await evaluate("(()=>{page('explore');const nights=document.getElementById('jtPrefNights');const group=nights?.previousElementSibling;const picked=group?.querySelector('[aria-checked=\"true\"]');const original=nights?.value;const originalFocus=document.activeElement;let focusOK=false,keyboardOK=false,accessible=false;if(picked){picked.focus();const event=new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true});picked.dispatchEvent(event);const current=group.querySelector('[aria-checked=\"true\"]');focusOK=!!current&&document.activeElement===current;keyboardOK=nights.value==='4'&&current?.dataset.value==='4';accessible=group.getAttribute('role')==='radiogroup'&&!!group.getAttribute('aria-label')&&current.getAttribute('role')==='radio';nights.value=original;nights.dispatchEvent(new Event('change',{bubbles:true}));JTUXControls.sync('jtPrefNights')}page('planner');const buttons=['ibBook'].map(id=>document.getElementById(id));const bookingBlocked=buttons.every(b=>b?.disabled===true&&b.getAttribute('aria-disabled')==='true');const tel=['ibPhone'].every(id=>{const el=document.getElementById(id);return el.type==='tel'&&el.autocomplete==='tel'});return {focusOK,keyboardOK,accessible,bookingBlocked,tel}})()");
  checks.push({viewport:width,check:'Keyboard chip navigation, accessible labels, phone inputs and disabled checkout',passed:uxKeyboard.focusOK&&uxKeyboard.keyboardOK&&uxKeyboard.accessible&&uxKeyboard.bookingBlocked&&uxKeyboard.tel,details:uxKeyboard});
  for(const name of ['explore','packages','hotel','transport','journey','orders']){
   await evaluate("page("+JSON.stringify(name)+");window.scrollTo(0,0);");
   await wait(200);
   const info=await evaluate("({active:document.querySelector('.page.active')?.id,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,title:document.title,plannerColumns:document.querySelector('.ib-columns')&&getComputedStyle(document.querySelector('.ib-columns')).gridTemplateColumns})");
   const image=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
   await fs.writeFile(path.join(out,width+'-'+name+'.png'),Buffer.from(image.data,'base64'));
   report.push({viewport:width,page:name,...info,overflow:info.scrollWidth>info.width});
  }
  // Footer evidence: real navigation, clean content, accessible hit areas and responsive layout.
  await evaluate("page('explore');document.querySelector('.jt-site-footer').scrollIntoView({block:'start'})");
  await wait(100);
  const footerInfo=await evaluate(`(()=>{const f=document.querySelector('.jt-site-footer'),nav=f.querySelector('nav'),bounds=f.getBoundingClientRect(),targets=[...nav.querySelectorAll('a')];const layout=targets.every(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.width>=44&&r.left>=0&&r.right<=document.documentElement.clientWidth+1});const providers=[...f.querySelectorAll('.jt-footer-partners strong')].map(x=>x.textContent);const clean=!f.querySelector('details')&&!/Built for|interoperabilitas lanjut|prototipe|akademik|pembayaran|simulasi|harga dan stok|checkout/i.test(f.textContent);return {layout,providers,clean,overflow:f.scrollWidth>f.clientWidth,visible:bounds.width>0}})()`);
  checks.push({viewport:width,check:'Prompt 6 footer layout, 44px targets, attribution and clean content',passed:footerInfo.layout&&footerInfo.clean&&!footerInfo.overflow&&footerInfo.visible&&footerInfo.providers.join(',')==='JogjaStay,JogjaTrans,JogjaWisata',details:footerInfo});
  const footerImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-footer.png'),Buffer.from(footerImage.data,'base64'));
  const footerNav=await evaluate(`(()=>{const f=document.querySelector('.jt-site-footer');for(const [p,h] of [['journey','#/itinerary'],['packages','#/paket'],['orders','#/pesanan'],['explore','#/beranda']]){f.querySelector('[data-page="'+p+'"]').click();if(location.hash!==h||document.querySelector('.page.active')?.id!==p)return false}return true})()`);
  checks.push({viewport:width,check:'Footer links navigate to existing internal pages',passed:footerNav});
  // Prompt 6: native builder selects must not collide with labels or clip their values.
  await evaluate("page('buildPackage')");
  const builderLayout=await evaluate("(()=>{const labels=[...document.querySelectorAll('#buildPackage .fields label')],controls=labels.map(l=>({label:l,select:l.querySelector('select')}));return controls.length===5&&controls.every(({label,select})=>{const lr=label.getBoundingClientRect(),sr=select.getBoundingClientRect();return getComputedStyle(select).display==='block'&&sr.top>lr.top+8&&sr.width>=Math.min(lr.width,360)-2&&sr.height>=44&&sr.right<=document.documentElement.clientWidth})})()");
  checks.push({viewport:width,check:'Prompt 6 builder filters are full-width, labeled and >=44px',passed:builderLayout});
  await evaluate("page('packages')");
  const packageFilters=await evaluate("(()=>{const labels=[...document.querySelectorAll('#packages .fields label')].filter(l=>l.querySelector('select'));return labels.length>=5&&labels.every(l=>{const s=l.querySelector('select'),r=l.getBoundingClientRect(),b=s.getBoundingClientRect();return getComputedStyle(s).display==='block'&&b.top>r.top+8&&b.height>=44&&b.width>100&&b.width<=360&&b.right<=document.documentElement.clientWidth})})()");
  checks.push({viewport:width,check:'Prompt 6 package filters have unclipped labeled select controls',passed:packageFilters});
  // Editorial catalog and service CTA contracts in a real browser.
  await evaluate("page('explore')");
  checks.push({viewport:width,check:'Two primary entrances and disabled single-service path hidden',passed:await evaluate("(()=>{const h=document.querySelector('.hero-art img'),choices=[...document.querySelectorAll('[data-jt-single]')];return !!h&&h.complete&&h.naturalWidth>0&&choices.length===3&&choices.every(e=>!!e.closest('[hidden]'))&&!!document.querySelector('[data-ib-tab=wisata]')&&!!document.querySelector('#heroExplore')})()")});
  await evaluate("page('journey');document.querySelector('[data-ib-tab=transport]').click()");
  checks.push({viewport:width,check:'Transport source accessible in integrated builder',passed:await evaluate("document.querySelector('#journey.page.active')!==null&&document.querySelector('[data-ib-tab=transport]').getAttribute('aria-pressed')==='true'")});
  await evaluate("selectCatalogTab('all');page('orders');jdRender({order:{id:'FIXTURE',status:'PARTIAL',total:200000,items:[{item:{type:'transport',vehicleId:'V1',startDate:tripDate(),endDate:endDate(tripDate(),1),withDriver:false},status:'CONFIRMED',amount:200000}]},details:[{index:0,name:'Mobil contoh',productName:'Mobil'}]})");
  const orderInfo=await evaluate("({active:document.querySelector('.page.active').id,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,transport:document.querySelector('.jd-item').textContent.includes('Mulai sewa'),status:!!document.querySelector('.jd-item .status svg'),disclaimer:!!document.querySelector('.jd-order .jt-disclaimer')})");
  checks.push({viewport:width,check:'Transport order shows dates, status icon and disclaimer',passed:orderInfo.transport&&orderInfo.status&&orderInfo.disclaimer});
  const orderImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-orders-filled.png'),Buffer.from(orderImage.data,'base64'));
  report.push({viewport:width,page:'orders-filled',...orderInfo,overflow:orderInfo.scrollWidth>orderInfo.width});
  await evaluate("document.querySelector('#lookupResult').innerHTML='';page('explore')");
  // Real link clicks, browser history, deep-link day selection, and mobile disclosure.
  const navCheck=await evaluate("(()=>{page('explore');const menu=document.querySelector('#mobileNavToggle'),nav=document.querySelector('#mainNav');const mobile=matchMedia('(max-width:800px)').matches;let disclosure=true;if(mobile){disclosure=getComputedStyle(nav).display==='none';menu.click();disclosure=disclosure&&menu.getAttribute('aria-expanded')==='true'&&getComputedStyle(nav).display!=='none';nav.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));disclosure=disclosure&&menu.getAttribute('aria-expanded')==='false'&&document.activeElement===menu;menu.click()}nav.querySelector('[data-page=packages]').click();return {disclosure,active:document.querySelector('.page.active').id,hash:location.hash,aria:nav.querySelector('[aria-current=page]')?.dataset.page,closed:menu.getAttribute('aria-expanded')==='false',focus:document.activeElement===document.querySelector('#packages h1')}})()");
  checks.push({viewport:width,check:'Native navigation, mobile disclosure, focus and ARIA',passed:navCheck.disclosure&&navCheck.active==='packages'&&navCheck.hash==='#/paket'&&navCheck.aria==='packages'&&navCheck.closed&&navCheck.focus});
  await evaluate("history.back()");
  for(let i=0;i<40;i++){if(await evaluate("location.hash==='#/beranda'&&document.querySelector('.page.active').id==='explore'"))break;await wait(50)}
  const back=await evaluate("location.hash==='#/beranda'&&document.querySelector('.page.active').id==='explore'");
  await evaluate("history.forward()");
  for(let i=0;i<40;i++){if(await evaluate("location.hash==='#/paket'&&document.querySelector('.page.active').id==='packages'"))break;await wait(50)}
  const forward=await evaluate("location.hash==='#/paket'&&document.querySelector('.page.active').id==='packages'");
  checks.push({viewport:width,check:'Browser back and forward',passed:back&&forward});
  await evaluate("page('journey');document.querySelector('[data-ib-day-link=\"2\"]').click()");
  const dayExpr="location.hash==='#/itinerary/hari-2'&&document.querySelector('.page.active').id==='journey'&&document.querySelector('[data-ib-day=\"2\"]').hidden===false&&[...document.querySelectorAll('[data-ib-day]')].filter(x=>!x.hidden).length===1&&document.querySelector('[data-ib-day-link=\"2\"]').getAttribute('aria-current')==='location'";
  checks.push({viewport:width,check:'Day link selects only day 2',passed:await evaluate(dayExpr)});
  await call('Page.navigate',{url:base+'/?route-test=1#/itinerary/hari-2'});
  for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete'&&("+dayExpr+")").catch(()=>false))break;await wait(100)}
  const direct=await evaluate(dayExpr).catch(()=>false);
  checks.push({viewport:width,check:'Fresh document opens day 2 directly',passed:direct});
  const dayInfo=await evaluate("({active:document.querySelector('.page.active')?.id,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth})");
  const dayImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-journey-day2.png'),Buffer.from(dayImage.data,'base64'));
  report.push({viewport:width,page:'journey-day2',...dayInfo,overflow:dayInfo.scrollWidth>dayInfo.width});
  await evaluate("page('journey',16)");
  checks.push({viewport:width,check:'Unavailable day shows explicit notice',passed:await evaluate("!document.querySelector('#ibDayNotice').hidden&&document.querySelector('#ibDayNotice').textContent.includes('Hari 16')")});
  await evaluate("page('journey');document.querySelector('.skip-link').click()");
  checks.push({viewport:width,check:'Skip link preserves route and moves focus',passed:await evaluate("location.hash==='#/itinerary'&&document.activeElement.id==='mainContent'")});
  // Local timeline fixture, including overlapping activities and locked provider booking.
  await evaluate("page('journey');planState.activities=[{type:'hotel',title:'Hotel contoh',date:idate(),startTime:'09:00',endTime:'11:00',sourceItem:{type:'hotel',hotelId:'H1',roomId:'R1',checkIn:idate(),checkOut:endDate(idate(),2),guests:2}},{type:'wisata',title:'Wisata contoh',date:idate(),startTime:'10:00',endTime:'12:00',sourceItem:{type:'wisata',destinationId:1,visitDate:idate(),quantity:2}},{type:'transport',title:'Kendaraan contoh',date:idate(),startTime:'08:00',endTime:'09:00',orderId:'fixture-order',bookingStatus:'CONFIRMED',sourceItem:{type:'transport',vehicleId:'V1',startDate:idate(),endDate:endDate(idate(),2),withDriver:false}}];integratedRender()");
  await wait(150);
  const timeline=await evaluate("({cards:document.querySelectorAll('.ib-timeline-card').length,boundaries:document.querySelectorAll('.ib-boundary').length,conflict:!!document.querySelector('.ib-conflict'),locked:!document.querySelector('[data-ib-edit=\"2\"]'),ticket:document.querySelector('#ibTicket').textContent.includes('Hotel contoh'),width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,active:document.querySelector('.page.active').id})");
  checks.push({viewport:width,check:'Timeline conflict, check-out, return, locked booking and ticket',passed:timeline.cards===3&&timeline.boundaries===2&&timeline.conflict&&timeline.locked&&timeline.ticket});
  const timelineImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-journey-filled.png'),Buffer.from(timelineImage.data,'base64'));
  report.push({viewport:width,page:'journey-filled',...timeline,overflow:timeline.scrollWidth>timeline.width});
  await evaluate("(()=>{const x=document.querySelector('[data-ib-move=\"1\"]');x.value=endDate(idate(),1);x.dispatchEvent(new Event('change'))})()");
  checks.push({viewport:width,check:'Move activity updates provider date and day hash',passed:await evaluate("planState.activities[1].date===endDate(idate(),1)&&planState.activities[1].sourceItem.visitDate===planState.activities[1].date&&location.hash==='#/itinerary/hari-2'")});
  await evaluate("page('journey');document.querySelector('[data-jt-agenda-remove=\"0\"]').click()");
  checks.push({viewport:width,check:'Native confirmation dialog opens and cancels without data loss',passed:await evaluate("(()=>{const d=document.querySelector('dialog[open]');if(!d)return false;d.querySelector('[data-cancel]').click();return planState.activities.length===3})()")});
  await evaluate("planState.activities=[];integratedRender()");
  // Exercise all three provider types in a populated cart, including long text.
  await evaluate("state.cart=[{name:'Hotel contoh dengan nama panjang untuk memeriksa responsivitas',item:{type:'hotel',hotelId:'H1',roomId:'R1',checkIn:tripDate(),checkOut:endDate(tripDate(),2),guests:2,plannedStartTime:'14:00',plannedEndTime:'15:00'}},{name:'Destinasi wisata contoh dengan judul panjang',item:{type:'wisata',destinationId:1,visitDate:tripDate(),quantity:2,plannedStartTime:'09:00',plannedEndTime:'11:00'}},{name:'Kendaraan contoh JogjaTrans dengan nama panjang',item:{type:'transport',vehicleId:'V1',startDate:tripDate(),endDate:endDate(tripDate(),2),withDriver:false,plannedStartTime:'08:00',plannedEndTime:'09:00'}}];page('planner');document.querySelector('#jtLegacyRecovery').open=true;window.scrollTo(0,0)");
  await wait(250);
  const cart=await evaluate("({active:document.querySelector('.page.active')?.id,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,items:document.querySelectorAll('#jtLegacyItems li').length,redirect:location.hash==='#/itinerary'})");
  const pic=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-planner-filled.png'),Buffer.from(pic.data,'base64'));
  report.push({viewport:width,page:'planner-filled',...cart,overflow:cart.scrollWidth>cart.width});
  checks.push({viewport:width,check:'Legacy selections remain visible in A2; old route redirects',passed:cart.items===3&&cart.redirect&&cart.active==='journey'});
  await evaluate("state.cart=[];saveCart();jtRenderLegacyRecovery()");
  // Provider handoff is a read-only entry point; use a fresh document and a future date.
  const handoffDate=await evaluate("endDate(dateStr(new Date()),10)");
  await call('Page.navigate',{url:base+'/?from=wisata&destinationId=1&visitDate='+handoffDate+'&keep=1#/itinerary'});
  const handoffExpr="document.readyState==='complete'&&typeof jtApplyWisataHandoff==='function'&&document.querySelector('#detailDialog')?.open&&document.querySelector('#mDate')?.value==="+JSON.stringify(handoffDate)+"&&document.querySelector('#jtPrefStart').value==="+JSON.stringify(handoffDate)+"&&location.search==='?keep=1'&&location.hash==='#/beranda'&&state.cart.length===0&&state.orders.length===0&&document.querySelector('#mStartTime').value===''&&document.querySelector('#mEndTime').value===''";
  for(let i=0;i<100;i++){if(await evaluate(handoffExpr).catch(()=>false))break;await wait(100)}
  checks.push({viewport:width,check:'Wisata handoff opens catalog detail with requested date, clean query and no automatic booking',passed:await evaluate(handoffExpr).catch(()=>false)});
  const handoffImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-wisata-handoff.png'),Buffer.from(handoffImage.data,'base64'));
  const handoffInfo=await evaluate("({active:document.querySelector('.page.active')?.id,width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth})");
  report.push({viewport:width,page:'wisata-handoff',...handoffInfo,overflow:handoffInfo.scrollWidth>handoffInfo.width});
  await evaluate("document.querySelector('#detailDialog').close();jtApplyWisataHandoff();renderCatalog()");
  checks.push({viewport:width,check:'Handoff is consumed once and does not change cart',passed:await evaluate("!document.querySelector('#detailDialog').open&&state.cart.length===0")});
  await call('Page.navigate',{url:base+'/?from=wisata&destinationId=999999999999999#/beranda'});
  for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete'&&typeof jtApplyWisataHandoff==='function'&&!state.catalogLoading&&location.search===''").catch(()=>false))break;await wait(100)}
  checks.push({viewport:width,check:'Unknown Wisata ID does not open detail or mutate cart',passed:await evaluate("!document.querySelector('#detailDialog').open&&state.cart.length===0&&document.querySelector('#toast').textContent.includes('tidak ditemukan')").catch(()=>false)});

  // Prompt 2 main-site preferences: use actual fixture catalog IDs, never auto-book.
  await call('Page.navigate',{url:base+'/?prefAudit='+width+'#/beranda'});
  for(let i=0;i<100;i++){if(await evaluate("document.readyState==='complete'&&typeof integratedRender==='function'&&!state.catalogLoading&&state.rooms.length>0&&state.destinations.length>0").catch(()=>false))break;await wait(100)}
  checks.push({viewport:width,check:'Both planning CTAs focus A1 without changing draft or order',passed:await evaluate("(()=>{page('planner');const before=JSON.stringify({cart:state.cart,activities:planState.activities,orders:state.orders});document.querySelector('.nav-cta').click();const nav=location.hash==='#/beranda'&&document.activeElement.id==='jtPrefStart';document.querySelector('#heroPlan').click();const hero=location.hash==='#/beranda'&&document.activeElement.id==='jtPrefStart';return nav&&hero&&before===JSON.stringify({cart:state.cart,activities:planState.activities,orders:state.orders})&&!document.querySelector('.ux-steps')})()")});
  checks.push({viewport:width,check:'Phase 1 computed body, provider badges and preference stepper',passed:await evaluate("(()=>{page('explore');const b=[...document.querySelectorAll('.provider-badge')],step=document.querySelector('#jtPrefPeople').previousElementSibling;return parseFloat(getComputedStyle(document.body).fontSize)>=16&&b.length===3&&b.every(e=>parseFloat(getComputedStyle(e).borderTopWidth)>=1&&parseFloat(getComputedStyle(e).fontSize)>=13&&e.textContent.trim())&&!!step?.querySelector('.ux-stepper-btn')&&[...step.querySelectorAll('.ux-stepper-btn')].every(e=>e.getBoundingClientRect().height>=44)})()")});
  checks.push({viewport:width,check:'Phase 2A single preferences and scope, read-only A2 summary, three primary links',passed:await evaluate("(()=>{page('explore');const p=TripState.preferences();const hero=document.querySelector('#explore h1'),form=document.querySelector('#jtLivePrefForm');const ordered=!!(hero.compareDocumentPosition(form)&Node.DOCUMENT_POSITION_FOLLOWING);page('journey');const summary=document.querySelector('#jtTripPrefSummary').textContent;return ordered&&document.querySelectorAll('#mainNav .navlink').length===3&&document.querySelectorAll('input[name=scope]').length===3&&!document.querySelector('.filter.v4-search,.ib-toolbar,.ux-journey')&&planState===TripState.draft&&summary.includes(String(p.people))&&summary.includes(jtFormatRange(p.date,endDate(p.date,p.nights)))})()")});
  const prefReady=await evaluate("document.querySelector('#jtLivePrefForm')&&state.rooms.length>0&&state.destinations.length>0");
  checks.push({viewport:width,check:'Live preference generator uses catalog IDs and no orders',passed:!!prefReady&&await evaluate("(()=>{document.querySelector('#jtPrefArrival').value='Stasiun Tugu';document.querySelector('#jtLivePrefForm').requestSubmit();return jtActiveRoute.name==='journey'&&planState.activities.some(a=>a.sourceItem?.type==='hotel'&&a.sourceItem.hotelId==='H1')&&planState.activities.some(a=>a.sourceItem?.type==='wisata'&&a.sourceItem.destinationId===1)&&state.orders.length===0&&integrated.quote===null})()")});
  await evaluate("(()=>{page('explore');document.querySelector('#scopeHotel').checked=false;document.querySelector('#jtLivePrefForm').requestSubmit()})()");
  const scopeDialog=await evaluate("(()=>{const b=document.querySelector('dialog[open] [data-accept]');if(!b)return false;b.click();return true})()");
  checks.push({viewport:width,check:'Scope exclusion keeps the hotel agenda as a reminder without a reservation',passed:scopeDialog&&await evaluate("jtActiveRoute.name==='journey'&&planState.activities.some(a=>a.type==='hotel'&&!a.sourceItem)&&!planState.activities.some(a=>a.sourceItem?.type==='hotel')&&state.orders.length===0&&integrated.quote===null")});
  checks.push({viewport:width,check:'Undo scope exclusion restores the same catalog item',passed:await evaluate("(()=>{const b=[...document.querySelectorAll('.jt-scope-row button')].find(n=>n.textContent==='Urungkan');if(!b)return false;b.click();return planState.activities.some(a=>a.sourceItem?.hotelId==='H1')&&document.querySelector('#scopeHotel').checked&&state.orders.length===0})()")});
  await evaluate("document.querySelector('#jtAddAgenda').click()");
  checks.push({viewport:width,check:'Personal agenda dialog creates one reminder only',passed:await evaluate("(()=>{const d=document.querySelector('dialog[open]'),f=d?.querySelector('form');if(!f)return false;f.elements.title.value='Agenda pribadi fixture';f.elements.start.value='16:00';f.elements.end.value='17:00';f.requestSubmit();return !document.querySelector('dialog[open]')})()")&&await evaluate("planState.activities.filter(a=>a.title==='Agenda pribadi fixture'&&!a.sourceItem).length===1&&document.querySelectorAll('#jtSummaryPanel').length===1&&state.orders.length===0")});
  checks.push({viewport:width,check:'Zero-scope plan keeps reminders and no selected provider items',passed:await evaluate("(()=>{planState.activities=[];planState.id=null;page('explore');document.querySelectorAll('#jtLivePrefForm input[name=scope]').forEach(n=>n.checked=false);document.querySelector('#jtLivePrefForm').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#jtPrefOwnHotel').value='Penginapan contoh';document.querySelector('#jtLivePrefForm').requestSubmit();return jtActiveRoute.name==='journey'&&planState.activities.length>0&&planState.activities.every(a=>!a.sourceItem)&&state.orders.length===0})()")});
  checks.push({viewport:width,check:'Single hotel entry opens catalog instead of requiring itinerary',passed:await evaluate("(()=>{page('explore');document.querySelector('[data-jt-single=hotel]').click();return jtActiveRoute.name==='hotel'&&state.tab==='hotel'&&state.orders.length===0})()")});
  checks.push({viewport:width,check:'Unknown and checkout routes are safe; no standalone planner',passed:await evaluate("(()=>{history.replaceState(null,'','#/pilihan');jtReadLocation();const legacy=location.hash==='#/itinerary'&&!document.getElementById('planner');history.replaceState(null,'','#/checkout/hotel');jtReadLocation();const guarded=location.hash==='#/hotel';history.replaceState(null,'','#/unknown');jtReadLocation();return legacy&&guarded&&location.hash==='#/beranda'})()")});
  await evaluate("page('journey');document.querySelector('#jtAddAgenda').click()");
  checks.push({viewport:width,check:'Single personal agenda dialog cancel preserves existing draft',passed:await evaluate("(()=>{const d=document.querySelector('dialog[open]'),before=planState.activities.length;if(!d||!d.querySelector('[name=title]'))return false;d.querySelector('[data-cancel]').click();return !document.querySelector('dialog[open]')&&planState.activities.length===before&&!document.querySelector('.integrated-advanced')})()")});
  checks.push({viewport:width,check:'No selected services means no checkout, zero service fee and save-only',passed:await evaluate("document.querySelector('#ibQuote').hidden&&document.querySelector('#ibSave').textContent==='Simpan rencana saja'&&document.querySelector('#ibEstimate').textContent.includes('Tidak dipesan')&&document.querySelector('#ibEstimate').textContent.includes('Rp0')")});
  checks.push({viewport:width,check:'B3 direct route opens deterministic package builder',passed:await evaluate("(()=>{page('buildPackage');return location.hash==='#/paket/rakit'&&document.querySelector('.page.active').id==='buildPackage'&&!!document.querySelector('#jtBuildGenerate')})()")});
  await evaluate("document.querySelector('#jtBuildGenerate').click()");
  checks.push({viewport:width,check:'B3 live fixture generates same hotel and attraction without booking',passed:await evaluate("document.querySelectorAll('#jtBuildSlots article').length===2&&!document.querySelector('#jtBuildQuote').disabled&&document.querySelector('#jtBuildCheckout').disabled&&state.orders.length===0")});
  checks.push({viewport:width,check:'B3 removal and undo preserve minimum two types',passed:await evaluate("(()=>{document.querySelector('#jtBuildSlots article button').click();const blocked=document.querySelector('#jtBuildQuote').disabled;document.querySelector('#jtBuildUndo').click();return blocked&&document.querySelectorAll('#jtBuildSlots article').length===2&&!document.querySelector('#jtBuildQuote').disabled})()")});
  checks.push({viewport:width,check:'B3 add removed slot and undo invalidates checkout',passed:await evaluate("(()=>{const slots=document.querySelector('#jtBuildSlots'),before=slots.children.length;slots.querySelector('article button').click();const add=document.querySelector('#jtBuildAddSlot');add.value='0';add.dispatchEvent(new Event('change',{bubbles:true}));const btn=document.querySelector('#jtBuildAdd');if(btn.disabled)return false;btn.click();const restored=slots.children.length===before&&!document.querySelector('#jtBuildQuote').disabled&&document.querySelector('#jtBuildCheckout').disabled;document.querySelector('#jtBuildUndo').click();const undone=slots.children.length===before-1&&document.querySelector('#jtBuildQuote').disabled;document.querySelector('#jtBuildUndo').click();return restored&&undone&&slots.children.length===before&&state.orders.length===0})()")});
  checks.push({viewport:width,check:'A3 C2 C4 share one guest form and server quote; payment disabled',passed:await evaluate("(()=>{let ok=true;for(const mode of ['itinerary','hotel','transport']){page('journey');document.querySelectorAll('input[name=scope]').forEach(n=>n.checked=true);planState.id='FIXTURE-PLAN';const type=mode==='transport'?'transport':'hotel';const item=type==='hotel'?{type,hotelId:'H1',roomId:'R1',checkIn:tripDate(),checkOut:endDate(tripDate(),2),guests:2}:{type,vehicleId:'V1',startDate:tripDate(),endDate:endDate(tripDate(),2),withDriver:false};planState.activities=[{title:'Fixture',type,date:tripDate(),startTime:'09:00',endTime:'10:00',sourceItem:item}];integrated.quote={total:100000,available:true,items:[{type,title:'Fixture',amount:100000,available:true}]};integrated.quoteAt=Date.now();JTPhase3Checkout.refreshActions();JTPhase3Checkout.openPlan(mode);ok=ok&&document.querySelector('.page.active').id==='checkout'&&document.querySelectorAll('#ibName').length===1&&document.querySelector('#jtCheckoutRows').textContent.includes(type==='hotel'?'JogjaStay':'JogjaTrans')&&document.querySelector('#jtCheckoutCountdown').textContent==='Belum ditahan'&&document.querySelector('#ibBook').disabled}page('journey');planState.id=null;planState.activities=[];jtTimelineRefresh();return ok})()")});
  checks.push({viewport:width,check:'A3 zero-fee fixture and selected-provider consent',passed:await evaluate("(()=>{\n page('journey');document.querySelectorAll('input[name=scope]').forEach(n=>n.checked=true);\n const base=tripDate(),end=endDate(base,2),items=[{type:'hotel',hotelId:'H1',roomId:'R1',checkIn:base,checkOut:end,guests:2},{type:'transport',vehicleId:'V1',startDate:base,endDate:end,withDriver:false},{type:'wisata',destinationId:1,visitDate:base,quantity:2,tier:'base'}],prices=[850000,270000,180000];\n const install=(chosen)=>{planState.id='FIXTURE-PLAN';planState.activities=chosen.map(i=>({title:'Fixture '+items[i].type,type:items[i].type,date:base,startTime:'09:00',endTime:'10:00',sourceItem:items[i]}));integrated.quote={available:true,total:chosen.reduce((sum,i)=>sum+prices[i],0),serviceFee:0,items:chosen.map(i=>({type:items[i].type,title:'Fixture '+items[i].type,amount:prices[i],available:true}))};integrated.quoteAt=Date.now();JTPhase3Checkout.openPlan('itinerary')};\n install([0,1,2]);const compact=id=>document.getElementById(id).textContent.replace(/\\s/g,'');const full=jtActiveRoute.name==='checkout'&&compact('jtCheckoutTotal').includes('Rp1.300.000')&&!compact('jtCheckoutTotal').includes('Rp40.000')&&document.querySelector('#jtCheckoutConsent').textContent.includes('JogjaTrans')&&document.querySelectorAll('#jtCheckoutRows .price-row').length===3&&document.querySelector('#jtCheckoutCountdown').textContent==='Belum ditahan';\n page('journey');document.querySelector('#scopeTransport').checked=false;install([0,2]);const reduced=jtActiveRoute.name==='checkout'&&compact('jtCheckoutTotal').includes('Rp1.030.000')&&!document.querySelector('#jtCheckoutConsent').textContent.includes('JogjaTrans')&&document.querySelectorAll('#jtCheckoutRows .price-row').length===2;\n page('journey');document.querySelectorAll('input[name=scope]').forEach(n=>n.checked=true);planState.id=null;planState.activities=[];jtTimelineRefresh();return full&&reduced\n})()")});
  checks.push({viewport:width,check:'Expired quote cannot open A3',passed:await evaluate("(()=>{planState.id='FIXTURE-PLAN';planState.activities=[{sourceItem:{type:'hotel'}}];integrated.quote={total:100000,available:true,items:[{type:'hotel',amount:100000}]};integrated.quoteAt=Date.now()-300001;JTPhase3Checkout.openPlan();const ok=jtActiveRoute.name==='journey';planState.id=null;planState.activities=[];jtTimelineRefresh();return ok})()")});
  checks.push({viewport:width,check:"C1 hotel filters use AND, comparison >=2 and clear when filter changes",passed:await evaluate("(()=>{page('hotel');const originalHotels=state.hotels,originalRooms=state.rooms;try{state.hotels=[{hotelId:'T1',name:'Fixture One',city:'Sleman',facilities:['Wifi']},{hotelId:'T2',name:'Fixture Two',city:'Sleman',facilities:['Wifi']},{hotelId:'T3',name:'Fixture Three',city:'Bantul',facilities:['Wifi']},{hotelId:'T4',name:'Fixture Four',city:'Sleman',facilities:['Pool']}];state.rooms=state.hotels.map((h,i)=>({hotelId:h.hotelId,roomId:'TR'+i,pricePerNight:200000+i*50000,capacity:2,roomType:'Standard'}));renderCatalog();const get=id=>document.getElementById(id);const choose=(id,v)=>{get(id).value=v;get(id).dispatchEvent(new Event('change',{bubbles:true}))};choose('jtHotelRegion','Sleman');choose('jtHotelMax','300000');choose('jtHotelCapacity','2');choose('jtHotelFacility','Wifi');const boxes=[...document.querySelectorAll('#catalog .jt-compare-check input')];if(boxes.length!==2)return false;boxes[0].click();const one=get('jtHotelCompare').hidden;boxes[1].click();const two=!get('jtHotelCompare').hidden;choose('jtHotelCapacity','5');const empty=get('jtHotelCompare').hidden&&get('jtHotelCount').textContent.startsWith('0 hotel');get('jtHotelReset').click();return one&&two&&empty&&document.querySelectorAll('#catalog .jt-compare-check input').length===4}finally{state.hotels=originalHotels;state.rooms=originalRooms;document.getElementById('jtHotelReset').click()}})()")});
  checks.push({viewport:width,check:"C3 rental price and seats combine; deposit and SIM are provider specific",passed:await evaluate("(()=>{page('transport');const e=id=>document.getElementById(id),items=[{id:'V-A',data:{totalPrice:250000,seats:4,depositAmount:100000,licenseRequirement:'SIM A'}},{id:'V-B',data:{totalPrice:200000,seats:2,depositAmount:50000,licenseRequirement:'SIM C'}},{id:'V-C',data:{totalPrice:500000,seats:6}}];e('jtRentalMax').value='300000';e('jtRentalSeats').value='4';const result=JTPhase3Catalog.filter(items,'transport');e('jtRentalMax').value='';e('jtRentalSeats').value='';return result.length===1&&result[0].id==='V-A'&&JTPhase3Catalog.rentalPolicy(items[0].data).includes('SIM A')&&JTPhase3Catalog.rentalPolicy(items[1].data).includes('SIM C')&&JTPhase3Catalog.rentalPolicy(items[2].data).includes('belum tersedia dari API')})()")});
  checks.push({viewport:width,check:"B2 package checkout uses shared GuestForm and full server total without mutation",passed:await evaluate("(()=>{page('packages');const old=pkgState.selected,oldQuote=pkgState.quote,oldAt=pkgState.quoteAt;try{pkgState.selected={id:'jogja-klasik',components:[{id:'stay',kind:'hotel',dayOffset:0},{id:'visit',kind:'wisata',dayOffset:0}],addOns:[]};pkgState.quote={available:true,items:[{item:{type:'hotel'},componentId:'stay',amount:850000},{item:{type:'wisata'},componentId:'visit',amount:180000}],pricing:{bundleDiscount:0,total:1030000}};pkgState.quoteAt=Date.now();JTPhase3Checkout.openPackage();const text=document.querySelector('#jtCheckoutTotal').textContent.replace(/\\s/g,'');return jtActiveRoute.name==='checkout'&&document.querySelectorAll('#ibName').length===1&&text.includes('Rp1.030.000')&&!text.includes('Rp51.500')&&document.querySelector('#jtCheckoutCountdown').textContent==='Belum ditahan'&&document.querySelector('#ibBook').disabled&&state.orders.length===0}finally{page('journey');pkgState.selected=old;pkgState.quote=oldQuote;pkgState.quoteAt=oldAt}})()")});
  checks.push({viewport:width,check:"B3 add and undo controls meet 44px touch target",passed:await evaluate("(()=>{page('buildPackage');return ['jtBuildGenerate','jtBuildAdd','jtBuildUndo','jtBuildQuote','jtBuildCheckout','jtBuildDraft'].every(id=>{const b=document.getElementById(id).getBoundingClientRect();return b.height>=44&&b.width>=44})})()")});
  // Enable the demo flag only inside the local synthetic browser harness.
  await evaluate("JTPhase4Orders.setEnabled(true)");
  const demoOpen=async(mode)=>{
   await evaluate(`(()=>{page('journey');document.querySelectorAll('input[name=scope]').forEach(n=>n.checked=true);planState.id='FIXTURE-PLAN';const type='${mode}'==='transport'?'transport':'hotel';const item=type==='hotel'?{type,hotelId:'H1',roomId:'R1',checkIn:tripDate(),checkOut:endDate(tripDate(),2),guests:2}:{type,vehicleId:'V1',startDate:tripDate(),endDate:endDate(tripDate(),2),withDriver:false};planState.activities=[{title:'Fixture',type,date:tripDate(),startTime:'09:00',endTime:'10:00',sourceItem:item}];integrated.quote={total:100000,available:true,items:[{type,title:'Fixture',amount:100000,available:true}]};integrated.quoteAt=Date.now();JTPhase3Checkout.openPlan('${mode}');})()`);
  };
  const accept=async()=>{for(let i=0;i<30;i++){if(await evaluate("!!document.querySelector('dialog.ux-confirm-dialog[open] .btn--primary')")){await evaluate("document.querySelector('dialog.ux-confirm-dialog[open] .btn--primary').click()");return true}await wait(50)}return false};
  const until=async expr=>{for(let i=0;i<50;i++){if(await evaluate(expr))return true;await wait(50)}return false};
  const runDemo=async scenario=>{await evaluate(`(()=>{document.querySelector('#jtP4Scenario').value='${scenario}';document.querySelector('#jtP4RunDemo').click()})()`);return await accept()&&await until("jtActiveRoute.name==='orders'&&!!document.querySelector('#jtP4Refresh')")};
  let scopeOK=true;
  for(const mode of ['itinerary','hotel','transport']){
   await demoOpen(mode);
   const result=await runDemo('confirm-rejected');scopeOK=(result&&await evaluate("document.querySelectorAll('#jtPhase4Detail .jd-item').length===1&&!!document.querySelector('#jtP4Refund')&&!location.hash.includes('token')&&document.querySelector('#jtPhase4Detail').textContent.includes('Sebagian berhasil')"))&&scopeOK;
  }
  checks.push({viewport:width,check:'A4 demo works in A3, C2, C4 without excluded components or token URL',passed:scopeOK});
  await evaluate("(()=>{page('packages');pkgState.selected={id:'jogja-klasik',components:[{id:'stay',kind:'hotel',dayOffset:0},{id:'visit',kind:'wisata',dayOffset:0}],addOns:[]};pkgState.quote={available:true,items:[{item:{type:'hotel'},componentId:'stay',amount:850000},{item:{type:'wisata'},componentId:'visit',amount:180000}],pricing:{bundleDiscount:0,total:1030000}};pkgState.quoteAt=Date.now();JTPhase3Checkout.openPackage()})()");
  const packageDemo=await runDemo('confirm-rejected');
  const siblings=await evaluate("document.querySelectorAll('#jtPhase4Detail .jd-item').length===2&&document.querySelector('#jtPhase4Detail').textContent.includes('JogjaWisata')");
  if(!packageDemo||!siblings||!await evaluate("!!document.querySelector('#jtP4Refund')"))throw Error('Phase 4 package demo failed to enter partial status');
  await evaluate("document.querySelector('#jtP4Refund').click()");
  const refund=await accept()&&await until("document.querySelector('#jtPhase4Detail').textContent.includes('Dikembalikan sebagian (simulasi)')&&!document.querySelector('#jtP4Refund')");
  checks.push({viewport:width,check:'B2 partial refund preserves confirmed sibling and exact refund',passed:packageDemo&&siblings&&refund&&await evaluate("document.querySelector('#jtPhase4Detail').textContent.includes('Terkonfirmasi')")});
  await evaluate("page('orders','bukti',jtActiveRoute.packageId)");
  const voucher=await until("!!document.querySelector('#jtP4Voucher svg')");
  checks.push({viewport:width,check:'A5 only confirmed voucher after refund, explicit QR example',passed:voucher&&await evaluate("document.querySelector('#jtP4Ticket').options.length===1&&document.querySelector('#jtP4Voucher').textContent.includes('QR contoh')")});
  await evaluate("page('orders','perubahan',jtActiveRoute.packageId)");
  const schedule=await until("!!document.querySelector('[data-p4-action=accept-schedule]')");
  await evaluate("document.querySelector('[data-p4-action=accept-schedule]').click()");
  const applied=await accept()&&await until("!!document.querySelector('[data-p4-action=undo-schedule]')");
  await evaluate("document.querySelector('[data-p4-action=undo-schedule]').click()");
  const undone=await accept()&&await until("!!document.querySelector('[data-p4-action=accept-schedule]')");
  checks.push({viewport:width,check:'A6 schedule proposal, consent and undo retain history',passed:schedule&&applied&&undone&&await evaluate("document.querySelector('#jtPhase4Detail').textContent.includes('undo-schedule')")});

  const openPackageDemo=()=>evaluate("(()=>{page('packages');pkgState.selected={id:'jogja-klasik',components:[{id:'stay',kind:'hotel',dayOffset:0},{id:'visit',kind:'wisata',dayOffset:0}],addOns:[]};pkgState.quote={available:true,items:[{item:{type:'hotel'},componentId:'stay',amount:850000},{item:{type:'wisata'},componentId:'visit',amount:180000}],pricing:{bundleDiscount:0,total:1030000}};pkgState.quoteAt=Date.now();JTPhase3Checkout.openPackage()})()");
  await openPackageDemo();const replacementDemo=await runDemo('confirm-rejected');
  if(!replacementDemo)throw Error('Phase 4 replacement scenario failed');
  await evaluate("(()=>{const r=document.querySelector('[name=p4Alt][value=near]');r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#jtP4Replace').click()})()");
  const replaced=await accept()&&await until("!document.querySelector('#jtP4Replace')&&document.querySelector('#jtPhase4Detail').textContent.includes('Diganti')");
  checks.push({viewport:width,check:'A4 replacement requires choice and consent; sibling retained',passed:replaced&&await evaluate("document.querySelector('#jtPhase4Detail').textContent.includes('Terkonfirmasi')")});
  await evaluate("page('orders','bukti',jtActiveRoute.packageId)");
  const both=await until("document.querySelector('#jtP4Ticket')?.options.length===2");
  checks.push({viewport:width,check:'A5 ticket selection changes deterministic QR pattern and retains 44px targets',passed:both&&await evaluate("(()=>{const s=document.querySelector('#jtP4Ticket'),p=document.querySelector('#jtP4Voucher'),first=p.innerHTML;s.value='1';s.dispatchEvent(new Event('change',{bubbles:true}));const second=p.innerHTML;s.value='0';s.dispatchEvent(new Event('change',{bubbles:true}));return first!==second&&first===p.innerHTML&&document.querySelector('#jtP4CopyVoucher').getBoundingClientRect().height>=44})()")});
  await demoOpen('hotel');const uncertain=await runDemo('unknown');
  checks.push({viewport:width,check:'A4 UNKNOWN has no refund, replace, or pay retry action',passed:uncertain&&await evaluate("!document.querySelector('#jtP4Refund,#jtP4Replace')&&document.querySelector('#jtPhase4Detail').textContent.includes('Jangan membayar atau memesan ulang')")});
  await evaluate("JTPhase4Orders.setEnabled(false);page('orders')");
  // A-D actual DOM using local fixture only, no provider/transaction routes.
  await demoOpen('hotel');
  const adForm=await evaluate(`(()=>{const q=id=>document.getElementById(id),phase=()=>q('jtCheckoutProgress').querySelector('[aria-current="step"]').dataset.checkoutStep;
   const set=(id,value)=>{q(id).value=value;q(id).dispatchEvent(new Event('input',{bubbles:true}))};
   set('ibName','A');const invalid=q('ibName').getAttribute('aria-invalid')==='true'&&phase()==='0';
   set('ibName','Fixture Guest');set('ibEmail','fixture@example.test');set('ibPhone','081234567890');
   return invalid&&phase()==='1'&&q('ibName').getAttribute('aria-invalid')===null&&q('ibBook').disabled&&document.documentElement.scrollWidth<=document.documentElement.clientWidth})()`);
  checks.push({viewport:width,check:'Phase11 A-D shared form validation and progress in actual DOM',passed:adForm});
  await evaluate("window.scrollTo(0,0)");
  const checkoutImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-phase11-ad-checkout-fixture.png'),Buffer.from(checkoutImage.data,'base64'));
  const adProgress=await evaluate(`(()=>{const phase=()=>document.querySelector('#jtCheckoutProgress [aria-current="step"]').dataset.checkoutStep;
   const proof={source:{kind:'plan',id:'FIXTURE-PLAN'},verifiedBy:'D1_JOURNAL',paymentMode:'simulated',status:'AWAITING_CONFIRMATION',ledgerState:'unpaid',holdExpiresAt:new Date(Date.now()+300000).toISOString(),pricing:{payable:95000},items:[]};
   JTPhase3Checkout.showVerifiedHold(proof);const held=phase()==='2'&&document.querySelector('#jtCheckoutTotal').textContent.replace(/\\s/g,'').includes('Rp95.000');
   JTPhase3Checkout.showVerifiedHold({...proof,status:'UNKNOWN'});const unknown=phase()==='3';
   JTPhase3Checkout.showVerifiedHold({...proof,status:'CONFIRMED',ledgerState:'paid',paymentVerified:true,items:[{state:'CONFIRMED',paymentVerified:true,paymentState:'paid',reservationState:'reserved'}]});return held&&unknown&&phase()==='4'&&document.querySelector('#ibBook').disabled})()`);
  checks.push({viewport:width,check:'Phase11 A-D evidence stages and server amount, mutations still disabled',passed:adProgress});
  efResponse=adDetail;efUnavailable=false;
  await evaluate("JTPhase4Orders.openJournal("+JSON.stringify(adId)+","+JSON.stringify(adToken)+")");
  const loaded=await until("!!document.querySelector('.jt-financial-summary')");
  const finance=loaded&&await evaluate(`(()=>{const p=document.querySelector('.jt-financial-summary'),s=p.textContent.replace(/\\s/g,''),client=document.documentElement.clientWidth,scroll=document.documentElement.scrollWidth;return {amounts:s.includes('Rp289.000')&&s.includes('Rp1.521.000')&&s.includes('Rp21.000'),client,scroll,overflow:[...document.querySelectorAll('#jtPhase4Detail *')].filter(x=>x.getBoundingClientRect().right>client+1).slice(0,5).map(x=>x.tagName+'.'+x.className)}})()`);
  checks.push({viewport:width,check:'Phase11 A-D authenticated synthetic refund detail and retained amount',passed:!!finance&&finance.amounts&&finance.scroll<=finance.client,details:finance});
  await evaluate("window.scrollTo(0,0)");
  const refundImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-phase11-ad-refund-fixture.png'),Buffer.from(refundImage.data,'base64'));
  await evaluate("page('orders','bukti',"+JSON.stringify(adId)+")");
  const voucherReady=await until("!!document.querySelector('#jtP4Ticket')");
  checks.push({viewport:width,check:'Phase11 A-D invoice print and provider voucher only (no stale canceled voucher)',passed:voucherReady&&await evaluate("document.querySelector('#jtP4Ticket').options.length===1&&document.querySelector('#jtP4Voucher').textContent.includes('FIXTURE-HOTEL-VOUCHER')&&!document.querySelector('#jtP4Voucher').textContent.includes('STALE-TEST-VOUCHER')&&!!document.querySelector('.jt-print-summary')&&document.querySelectorAll('.jt-receipt-item').length===3&&!document.querySelector('.jt-receipt-items').textContent.includes('STALE-TEST-VOUCHER')")});
  // E-F: same owner-authenticated local GET changes, no live provider feed.
  const baselineNotice=voucherReady&&await evaluate("document.querySelector('#jtJournalChanges').textContent.includes('Belum ada perubahan baru')");
  efResponse={...adDetail,status:'COMPENSATED',orderStatus:'cancelled',financial:{verified:true,state:'partially_refunded',paid:1810000,refunded:1789000,netPaid:21000},items:[{...adDetail.items[0],state:'CANCELLED',reservationState:'cancelled',paymentState:'refunded',paymentVerified:false,cancellationState:'done',refundState:'done',refundAmount:1500000},...adDetail.items.slice(1)]};
  const beforeReads=efReads;
  await evaluate("document.querySelector('#jtJournalRefresh').click()");
  const changedNotice=await until("document.querySelector('#jtJournalChanges')?.textContent.includes('Rp1.500.000')&&!document.querySelector('#jtP4Ticket')");
  checks.push({viewport:width,check:'Phase11 E-F new verified refund notice and stale voucher removed',passed:baselineNotice&&changedNotice&&efReads===beforeReads+1});
  const efImage=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(path.join(out,width+'-phase11-ef-notification-fixture.png'),Buffer.from(efImage.data,'base64'));
  await evaluate("document.querySelector('#jtJournalDismiss').click()");
  const cleared=await evaluate("document.querySelector('#jtJournalChanges').textContent.includes('Belum ada perubahan baru')");
  const beforeRepeat=efReads;
  await evaluate("document.querySelector('#jtJournalRefresh').click()");
  for(let i=0;i<40&&efReads===beforeRepeat;i++)await wait(50);
  await wait(100);
  checks.push({viewport:width,check:'Phase11 E-F mark read and unchanged response do not duplicate notices',passed:cleared&&efReads===beforeRepeat+1&&await evaluate("document.querySelector('#jtJournalChanges').textContent.includes('Belum ada perubahan baru')")});
  const beforePoll=efReads;
  await evaluate("window.__efClock=Date.now;Date.now=()=>window.__efClock()+121000");
  for(let i=0;i<40&&efReads===beforePoll;i++)await wait(50);
  await evaluate("Date.now=window.__efClock;delete window.__efClock");
  await wait(100);
  checks.push({viewport:width,check:'Phase11 E-F visible detail polls same GET after 120 seconds',passed:efReads===beforePoll+1});
  efUnavailable=true;
  await evaluate("document.querySelector('#jtJournalRefresh').click()");
  const failedRead=await until("!!document.querySelector('#jtP4Retry')&&!document.querySelector('.jt-financial-summary,#jtP4Voucher,.jt-print-summary,#jtJournalNotice')");
  checks.push({viewport:width,check:'Phase11 E-F failed read removes stale proofs and requires token again',passed:failedRead});
  await evaluate("page('orders')");
  const stopped=efReads;
  await evaluate("window.__efClock=Date.now;Date.now=()=>window.__efClock()+121000");await wait(1100);
  await evaluate("Date.now=window.__efClock;delete window.__efClock");
  checks.push({viewport:width,check:'Phase11 E-F no detail polling after leaving order',passed:efReads===stopped});
  efUnavailable=false;efResponse=adDetail;

 }
 await fs.writeFile(path.join(out,'report.json'),JSON.stringify({fixture:true,report,checks,errors,mutationRequests,demoRequests},null,2));
 console.log(JSON.stringify({screenshots:report.length,mutationRequests,demoRequests,overflow:report.filter(x=>x.overflow),runtimeErrors:errors,checks:checks.map(({viewport,check,passed})=>({viewport,check,passed}))},null,2));
 if(mutationRequests||errors.length||report.some(x=>x.overflow||x.active!==(x.page==='wisata-handoff'?'explore':x.page==='orders-filled'?'orders':x.page==='planner-filled'?'journey':['hotel','transport'].includes(x.page)?'services':['journey-day2','journey-filled'].includes(x.page)?'journey':x.page))||checks.some(x=>!x.passed))process.exitCode=1;
}finally{ws?.close();chrome.kill();server.close()}
