// Real Chromium audit for the 13 PDF pages (10 screen types), synthetic data only.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('../web/',import.meta.url)));
const out=process.env.PDF_UI_REPORT_DIR||'pdf-ui-report';await fs.mkdir(out,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
let apiCalls=0;
const server=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname.startsWith('/api/')){apiCalls++;res.writeHead(403);res.end('No API access in PDF audit');return;}
 try{const p=path.resolve(root,'.'+u.pathname);if(!p.startsWith(root+path.sep))throw Error('outside web root');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p));}catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'jt-pdf-browser-'));
const chrome=spawn(process.env.CHROME_BIN||'google-chrome',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--remote-allow-origins=*','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));const checks=[],screenshots=[],errors=[];let ws;
try{
 let port;for(let i=0;i<150;i++){try{port=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await wait(100)}}
 if(!port)throw Error('Chromium startup failed');
 const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise((ok,bad)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',bad,{once:true})});
 let seq=0;const pending=new Map();
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [ok,bad]=pending.get(m.id);pending.delete(m.id);m.error?bad(Error(m.error.message)):ok(m.result)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)});
 const call=(method,params={})=>new Promise((ok,bad)=>{const id=++seq;pending.set(id,[ok,bad]);ws.send(JSON.stringify({id,method,params}))});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
 const until=async expression=>{for(let i=0;i<80;i++){if(await ev(expression).catch(()=>false))return;await wait(100)}throw Error('Timed out: '+expression)};
 const route=async hash=>{await ev('location.hash='+JSON.stringify('#/'+hash));await until('location.hash==='+JSON.stringify('#/'+hash));await wait(100)};
 const click=async(action,value)=>{const selector='[data-action="'+action+'"]'+(value===undefined?'':'[data-value="'+value+'"]');await ev('(()=>{const b=document.querySelector('+JSON.stringify(selector)+');if(!b||b.disabled)throw Error("missing/disabled "+'+JSON.stringify(selector)+');b.click()})()');await wait(100)};
 const change=async(field,value)=>{await ev('(()=>{const n=document.querySelector('+JSON.stringify('[data-field="'+field+'"]')+');if(!n)throw Error("missing field");'+(typeof value==='boolean'?'n.checked='+value:'n.value='+JSON.stringify(value))+';n.dispatchEvent(new Event("change",{bubbles:true}))})()');await wait(50)};
 const check=async(width,name,expression)=>{const passed=!!(await ev(expression));checks.push({width,name,passed});if(!passed)console.error('FAIL',width,name)};
 const capture=async(width,page,expected)=>{
  await until('document.querySelector("#demoMain")?.innerText.includes('+JSON.stringify(expected)+')');
  const state=await ev('({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,heading:document.querySelector("h1")?.innerText,notice:document.querySelector(".demo-notice")?.innerText.includes("Mode simulasi akademik"),controls:[...document.querySelectorAll("button:not([disabled])")].filter(b=>b.getBoundingClientRect().height<43.5).map(b=>b.textContent)})');
  const metrics=await call('Page.getLayoutMetrics');const height=Math.ceil(metrics.cssContentSize.height);
  const pic=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width,height,scale:1}});
  const file=width+'-pdf-'+String(page).padStart(2,'0')+'.png';await fs.writeFile(path.join(out,file),Buffer.from(pic.data,'base64'));screenshots.push({width,page,file,...state,overflow:state.scrollWidth>state.width});
 };
 await call('Page.enable');await call('Runtime.enable');
 for(const width of [375,768,1440]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  const nav=await call('Page.navigate',{url:base+'/pdf-demo.html?auditViewport='+width+'#/susun'});if(nav.errorText)throw Error('Navigation failed: '+nav.errorText);
  await until('document.readyState==="complete"&&!!document.querySelector("#demoMain h1")');await capture(width,1,'Susun liburan Jogja');
  await click('go','rencana');await capture(width,2,'Rencana perjalanan');
  await check(width,'default total','document.body.innerText.includes("Rp1.300.000")');
  await click('scope','hotel');await check(width,'partial scope','document.body.innerText.includes("Rp450.000")');await click('scope','hotel');
  await click('checkout-custom');await capture(width,3,'Tinjau dan bayar');
  await check(width,'no hold before consent','document.body.innerText.includes("Belum ditahan")&&document.querySelector("[data-action=pay-start]").disabled');
  await change('consent',true);await click('pay-start');await check(width,'hold after explicit action','document.querySelector("#holdStatus").textContent.includes("Hold simulasi")');await click('pay-confirm');
  await capture(width,4,'Perlu tindakan');await click('replace-hotel','1');await click('go','voucher');await capture(width,5,'Bukti pesanan');await check(width,'confirmed replacement','document.body.innerText.includes("Hotel Sekar")');
  await click('go','perubahan');await capture(width,6,'Ada perubahan');await click('change','accepted');await check(width,'large change approved','document.body.innerText.includes("Disetujui")');await click('change','pending');
  await route('paket/heritage');await capture(width,7,'Heritage & Merapi');await check(width,'fresh package default total','document.body.innerText.includes("Rp2.840.000")');await click('pkg-date','19');await check(width,'replacement requires approval','document.querySelector("[data-action=checkout-package]").disabled');await click('pkg-approve');await click('checkout-package','heritage');await capture(width,8,'Tinjau dan bayar');
  await route('hotel');await capture(width,9,'Pesan hotel saja');await check(width,'fresh hotel selection','document.body.innerText.includes("Pilih satu hotel")');await click('hotel-pick','0');await click('checkout-single','hotel');await capture(width,10,'Tinjau dan bayar');await check(width,'hotel only','!document.body.innerText.includes("Sistem Transportasi")');
  await route('kendaraan');await capture(width,11,'Pesan kendaraan saja');await check(width,'fresh vehicle selection','document.body.innerText.includes("Pilih satu kendaraan")');await click('car-pick','1');await click('checkout-single','transport');await capture(width,12,'Tinjau dan bayar');await check(width,'vehicle only','!document.body.innerText.includes("Sistem Hotel")');
  await route('hotel-system');await capture(width,13,'Selesaikan reservasi kamar');await check(width,'addons default off','document.querySelectorAll("[data-addon]:checked").length===0');
  await check(width,'keyboard focus','(()=>{const n=document.querySelector("[data-addon]");n.focus();return document.activeElement===n})()');
 }
}finally{
 await fs.writeFile(path.join(out,'report.json'),JSON.stringify({screenshots,checks,errors,apiCalls},null,2));
 ws?.close();chrome.kill();server.close();
}
const failed=checks.filter(x=>!x.passed),bad=screenshots.filter(x=>x.overflow||!x.notice||x.controls.length);
console.log(JSON.stringify({screenshots:screenshots.length,checks:checks.length,failed,bad,errors,apiCalls},null,2));
if(screenshots.length!==39||failed.length||bad.length||errors.length||apiCalls)process.exitCode=1;
