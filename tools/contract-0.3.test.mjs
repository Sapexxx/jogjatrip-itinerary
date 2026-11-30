import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,copyFile,mkdir,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import {mockProvider,TOKEN,OTHER} from '../cloudflare/tests/fixtures/interop-provider.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const ajv=new Ajv({strict:false,allErrors:true});addFormats(ajv);
const schema=n=>ajv.compile(JSON.parse(readFileSync(join(root,'json-schema',n+'.schema.json'),'utf8')));
const reader='fixture-event-reader-token-1234567890';
const response=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
const error=(res,status,code)=>response(res,status,{code,message:'fixture rejection'});
// Adapter for the existing 0.2 fixture: its consumer tests use a frozen clock,
// explicit quantity and minimal operation responses. HTTP checker requires
// real-time TTL, default quantity, full Hold responses and validation errors.
async function serverFor(t,version,broken=false,partialRefund=false,options={}){
 const m=mockProvider('hotel',8,{simulatedPayment:version==='0.3.0'&&!options.noPaymentCapability});
 m.advance(Date.now()-Date.parse('2026-12-01T03:00:00Z'));
 const modern=version==='0.3.0',cancelled=new Map(),replay=new Map(),replayed=new Set(),calls=[];
 const snapshot=h=>modern&&options.notApplicable&&h.reservationState==='reserved'&&!h.payment?{...h,paymentState:'not_applicable'}:h;
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname.replace('/api/v1/interop',''),auth=req.headers.authorization,key=req.headers['idempotency-key'];
   let raw='';for await(const chunk of req)raw+=chunk;
   let body=raw?JSON.parse(raw):null;
   calls.push({method:req.method,p});
   if(p==='/booking-events'){
    if(auth!=='Bearer '+reader)return error(res,401,'UNAUTHORIZED');
    const after=Number(u.searchParams.get('after')??0),limit=Number(u.searchParams.get('limit')??50);
    if(!Number.isSafeInteger(after)||after<0||!Number.isInteger(limit)||limit<1||limit>100)return error(res,400,'INVALID_FILTER');
    const events=[1,2].filter(n=>n>after).slice(0,limit).map(sequence=>({eventId:'hotel:'+sequence,sequence,provider:'hotel',type:'booking.created',schemaVersion:'1',resourceId:'R-01',visitDate:'2026-12-12',quantity:1,status:'reserved',paymentState:'paid',occurredAt:'2026-12-01T03:00:00.000Z',...(broken?{email:'forbidden@example.test'}:{})}));
    const cursor=events.at(-1)?.sequence??after;return response(res,200,{events,nextCursor:cursor,hasMore:cursor<2});
   }
   if(!['Bearer '+TOKEN,'Bearer '+OTHER].includes(auth))return error(res,401,'UNAUTHORIZED');
   const fetcher=(path,method='GET',b=null,k=key)=>m.fetcher('https://fixture.invalid/api/v1/interop'+path,{method,headers:{Authorization:auth,...(k?{'Idempotency-Key':k}:{})},...(b?{body:JSON.stringify(b)}:{})});
   if(p==='/capabilities'){
    const r=await fetcher(p);const d=await r.json();return response(res,r.status,{...d,contract:version,...(modern?{bookingEvents:true,cancelSupported:true}:{})});
   }
   if(p==='/offers'&&!/^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get('startDate')??''))return error(res,400,'INVALID_DATES');
   if(p==='/holds'&&req.method==='POST'){
    if(!key)return error(res,400,'IDEMPOTENCY_REQUIRED');
    if(typeof body?.externalRef!=='string'||body.externalRef.length>64)return error(res,400,'INVALID_HOLD');
    body={...body,quantity:body.quantity??1};
   }
   const match=/^\/holds\/([^/]+)(?:\/(confirm|release|cancel))?$/.exec(p);
   if(match){
    const [,id,op]=match,route='/holds/'+id,g=await fetcher(route),h=snapshot(await g.json());
    if(g.status!==200)return response(res,g.status,h);
    const prior=cancelled.get(id);
    if(!op){
     if(!prior)return response(res,200,h);
     const result={...h,reservationState:'cancelled',paymentState:options.badGet&&!h.payment?'paid':prior.paymentState,refundAmount:prior.refundAmount};
     if((options.refundFaultTarget==='unpaid'&&!h.payment)||(options.refundFaultTarget!=='unpaid'&&h.payment)){
      if(options.refundFault==='missing')delete result.refundAmount;
      if(options.refundFault==='wrong')result.refundAmount=prior.refundAmount===0?1:prior.refundAmount-1;
      if(options.refundFault==='string')result.refundAmount=String(prior.refundAmount);
      if(options.refundFault==='negative')result.refundAmount=-1;
      if(options.refundFault==='fraction')result.refundAmount=0.5;
      if(options.refundFault==='unsafe')result.refundAmount=Number.MAX_SAFE_INTEGER+1;
      if(options.refundFault==='overpaid')result.refundAmount=h.totalPrice+1;
      if(options.refundFault==='receipt'&&h.payment)result.payment={...h.payment,paidAt:'2020-01-01T00:00:00.000Z'};
      if(options.refundFault==='after-replay'&&replayed.has(id))result.refundAmount=prior.refundAmount+1;
     }
     return response(res,200,result);
    }
    if(req.method==='POST'&&op&&key){
     const rkey=auth+':'+id+':'+op+':'+key,r=replay.get(rkey),serialized=JSON.stringify(body);
     if(r){
      if(serialized!==r.body)return error(res,409,'IDEMPOTENCY_CONFLICT');
      if(op==='cancel'&&prior&&options.refundFault==='after-replay')replayed.add(id);
      return response(res,200,r.result);
     }
     if(op==='cancel'){
      if(!modern||h.reservationState!=='reserved'||prior)return error(res,409,'CANCEL_NOT_ALLOWED');
      const paid=h.paymentState==='paid'&&!!h.payment;
      const refundAmount=paid?(options.zeroRefund?0:partialRefund?Math.floor(h.totalPrice/2):h.totalPrice):options.fakeRefund?h.totalPrice:0;
      const result={reservationState:'cancelled',paymentState:paid||options.fakeRefund?(refundAmount===h.totalPrice?'refunded':refundAmount===0?'paid':'partially_refunded'):h.paymentState,refundAmount};cancelled.set(id,result);replay.set(rkey,{body:serialized,result});return response(res,200,result);
     }
     if(op==='confirm'&&body?.payment&&body.payment.amount!==h.totalPrice)return error(res,400,'INVALID_PAYMENT');
     const r2=await fetcher(p,'POST',body,key),d=await r2.json();
     if(r2.ok){const full=snapshot(await (await fetcher(route)).json());replay.set(rkey,{body:serialized,result:full});return response(res,r2.status,full)}
     return response(res,r2.status,d);
    }
   }
   const r=await fetcher(p+u.search,req.method,body,key);return response(res,r.status,await r.json());
  }catch{return error(res,500,'FIXTURE_ERROR')}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 return {base:'http://127.0.0.1:'+server.address().port,calls};
}
async function checker(file,base,extra=[]){
 return new Promise((resolve,reject)=>{
  const p=spawn(process.execPath,[file,'--base',base,'--token',TOKEN,'--token2',OTHER,'--start','2026-12-12','--confirm',...extra],{env:{...process.env,INTEROP_EVENT_TOKEN:''}});
  let out='';p.stdout.on('data',b=>out+=b);p.stderr.on('data',b=>out+=b);p.on('error',reject);p.on('close',code=>resolve({code,out}));
 });
}
test('archived checker and candidate produce the same legacy PASS results against 0.2 fixture',async t=>{
 const dir=await mkdtemp(join(root,'tools','.contract-legacy-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 await mkdir(join(dir,'tools'));await mkdir(join(dir,'json-schema'));
 await copyFile(join(root,'contracts/0.2.0/tools/interop-contract-check.mjs'),join(dir,'tools/check.mjs'));
 for(const name of ['capabilities','hold-response','offers-response','error']){
  const original=['capabilities','hold-response'].includes(name)?'contracts/0.2.0/':'';
  await copyFile(join(root,original+'json-schema/'+name+'.schema.json'),join(dir,'json-schema/'+name+'.schema.json'));
 }
 const a=await serverFor(t,'0.2.0'),b=await serverFor(t,'0.2.0');
 const old=await checker(join(dir,'tools/check.mjs'),a.base);
 const next=await checker(join(root,'tools/interop-contract-check.mjs'),b.base,['--fixture','--staging-ack',b.base]);
 assert.equal(old.code,0,old.out);assert.equal(next.code,0,next.out);
 const passes=s=>s.split('\n').filter(l=>/^PASS  (0[1-9]|10) /.test(l)).map(l=>l.replace('contract 0.2.0 or 0.3.0','contract 0.2.0'));
 assert.deepEqual(passes(next.out),passes(old.out));assert.ok(passes(old.out).length>=20);
 assert.match(next.out,/SKIP  11 event feed/);assert.match(next.out,/SKIP  12 simulated payment/);assert.match(next.out,/SKIP  13 cancel/);
 console.log('Legacy checker: '+passes(old.out).length+' PASS; candidate same legacy assertions, three optional SKIPs');
});
test('0.3 fixture passes legacy plus advertised optional payment, event and cancellation',async t=>{
 const s=await serverFor(t,'0.3.0');
 const r=await checker(join(root,'tools/interop-contract-check.mjs'),s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
 assert.equal(r.code,0,r.out);assert.match(r.out,/PASS  12 wrong amount/);assert.match(r.out,/PASS  13 reserved cancel replay/);assert.match(r.out,/PASS  13 empty-confirm cancellation with refund policy/);assert.match(r.out,/PASS  11 cursor and event identity/);console.log(r.out.split('\n').filter(x=>/passed,/.test(x)).join('\n'));
});
test('read-only mode never sends POST; advertised event PII is rejected',async t=>{
 const a=await serverFor(t,'0.3.0'),b=await serverFor(t,'0.3.0',true);
 const file=join(root,'tools/interop-contract-check.mjs');
 const ok=await checker(file,a.base,['--fixture','--read-only','--event-token',reader]);
 assert.equal(ok.code,0,ok.out);assert.ok(a.calls.every(x=>x.method==='GET'));
 const fail=await checker(file,b.base,['--fixture','--read-only','--event-token',reader]);
 assert.notEqual(fail.code,0);assert.ok(b.calls.every(x=>x.method==='GET'));
 const missing=await checker(file,a.base,['--fixture','--read-only']);
 assert.notEqual(missing.code,0);assert.ok(a.calls.every(x=>x.method==='GET'));
 const count=a.calls.length,denied=await checker(file,a.base,['--fixture']);
 assert.equal(denied.code,2);assert.equal(a.calls.length,count);
});
test('schemas reject invalid payment, event and cancellation shape and keep 0.2 wire states',()=>{
 const pay=schema('confirm-request'),event=schema('booking-event'),cancel=schema('cancel-request'),result=schema('cancel-response'),status=schema('status-vocabulary');
 assert.ok(pay({}));assert.ok(pay({payment:{method:'simulated',reference:'PAY-1',amount:0}}));
 for(const payment of [{method:'card',reference:'PAY-1',amount:1},{method:'simulated',reference:'a'.repeat(65),amount:1},{method:'simulated',reference:'PAY-1',amount:-1},{method:'simulated',reference:'PAY-1',amount:1.5}])assert.equal(pay({payment}),false);
 const e={eventId:'hotel:1',sequence:1,provider:'hotel',type:'booking.created',schemaVersion:'1',resourceId:'R-01',visitDate:'2026-12-12',quantity:1,status:'reserved',occurredAt:'2026-12-01T03:00:00.000Z'};
 assert.ok(event(e));for(const patch of [{email:'x@y.test'},{schemaVersion:1},{sequence:0},{status:'PAID'},{occurredAt:'2026-12-01T03:00:00Z'}])assert.equal(event({...e,...patch}),false);
 assert.ok(cancel({reason:'customer_request',refund:{method:'simulated',reference:'PAY-1'}}));assert.equal(cancel({reason:'wrong',refund:{method:'simulated',reference:'PAY-1'}}),false);
 for(const paymentState of ['unpaid','not_applicable','paid']){
  assert.ok(result({reservationState:'cancelled',paymentState,refundAmount:0}));
  assert.equal(result({reservationState:'cancelled',paymentState,refundAmount:1}),false);
 }
 assert.equal(result({reservationState:'cancelled',paymentState:'partially_refunded',refundAmount:0}),false);
 assert.ok(result({reservationState:'cancelled',paymentState:'paid',refundAmount:0}));assert.equal(result({reservationState:'reserved',paymentState:'paid',refundAmount:0}),false);
 assert.ok(status({reservationState:'released',paymentState:'failed'}));assert.ok(status({paymentState:'partially_refunded',orderStatus:'pending_confirmation'}));
 assert.ok(status({paymentState:'not_applicable'}));assert.equal(status({orderStatus:'UNKNOWN'}),false);
 assert.ok(event({...e,type:'booking.changed',status:'cancelled',paymentState:'partially_refunded'}));
 assert.ok(result({reservationState:'cancelled',paymentState:'partially_refunded',refundAmount:5}));
 assert.equal(result({reservationState:'cancelled',paymentState:'partially_refunded',refundAmount:-1}),false);
 const page=schema('booking-event-page');assert.ok(page({events:[{...e,status:'cancelled',paymentState:'partially_refunded'}],nextCursor:1,hasMore:false}));
 const log=schema('interop-log-response');assert.ok(log({logs:[],nextCursor:null,hasMore:false}));assert.equal(log({logs:[]}),false);
 const hold=schema('hold-response');
 const base={holdId:'H1',offerId:'O',externalRef:'REF',reservationState:'cancelled',paymentState:'unpaid',totalPrice:10,currency:'IDR',expiresAt:null};
 const payment={method:'simulated',reference:'PAY-1',paidAt:'2026-12-01T00:00:00.000Z'};
 assert.ok(hold(base)); // legacy release, no new required field
 assert.ok(hold({...base,refundAmount:0}));
 assert.ok(hold({...base,paymentState:'partially_refunded',payment,refundAmount:5}));
 assert.equal(hold({...base,paymentState:'partially_refunded',payment}),false);
 assert.equal(hold({...base,paymentState:'refunded',payment}),false);
 assert.equal(hold({...base,paymentState:'paid',payment}),false);
 assert.ok(hold({...base,paymentState:'paid',payment,refundAmount:0}));
 for(const refundAmount of [-1,0.5,'0',null,Number.MAX_SAFE_INTEGER+1])assert.equal(hold({...base,refundAmount}),false);
 assert.equal(hold({...base,refundAmount:1}),false);
 assert.equal(hold({...base,reservationState:'awaiting_payment',refundAmount:0}),false);
});

test('PM refund policy: partial refund checker accepts correct state and idempotent replay',async t=>{
 const s=await serverFor(t,'0.3.0',false,true);
 const r=await checker(join(root,'tools/interop-contract-check.mjs'),s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
 assert.equal(r.code,0,r.out);
 assert.match(r.out,/PASS  13 reserved cancellation with refund policy/);
 assert.match(r.out,/PASS  13 reserved cancel replay unchanged/);
});

test('legacy unpaid and not_applicable cancellation require zero refund, replay and GET (with and without payment capability)',async t=>{
 const file=join(root,'tools/interop-contract-check.mjs');
 for(const noPaymentCapability of [false,true])for(const notApplicable of [false,true]){
  const s=await serverFor(t,'0.3.0',false,false,{noPaymentCapability,notApplicable});
  const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
  assert.equal(r.code,0,r.out);
  const tag=noPaymentCapability?'legacy-unpaid':'empty-confirm';
  for(const suffix of ['persisted payment evidence','cancellation with refund policy','cancel replay unchanged','cancellation reconciles via GET'])assert.ok(r.out.includes('PASS  13 '+tag+' '+suffix),r.out);
 }
});
test('checker rejects fictitious refund after empty confirm, even when refund response is schema-valid',async t=>{
 const file=join(root,'tools/interop-contract-check.mjs');
 for(const noPaymentCapability of [false,true]){
  const s=await serverFor(t,'0.3.0',false,false,{noPaymentCapability,fakeRefund:true});
  const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
  assert.notEqual(r.code,0,r.out);
  assert.ok(r.out.includes('FAIL  13 '+(noPaymentCapability?'legacy-unpaid':'empty-confirm')+' cancellation with refund policy'),r.out);
 }
 const s=await serverFor(t,'0.3.0',false,false,{badGet:true});
 const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
 assert.notEqual(r.code,0,r.out);assert.match(r.out,/FAIL  13 empty-confirm cancellation reconciles via GET/);
});

test('refund journal GET: full, partial and zero paid refund survive replay and conflict',async t=>{
 const file=join(root,'tools/interop-contract-check.mjs');
 for(const [partialRefund,zeroRefund] of [[false,false],[true,false],[false,true]]){
  const s=await serverFor(t,'0.3.0',false,partialRefund,{zeroRefund});
  const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
  assert.equal(r.code,0,r.out);
  assert.match(r.out,/PASS  13 reserved cancellation reconciles via GET/);
  assert.match(r.out,/PASS  13 reserved GET unchanged after replay and conflict/);
 }
});
test('refund journal GET rejects missing, incorrect, malformed, unsafe or excessive amounts and altered receipt',async t=>{
 const file=join(root,'tools/interop-contract-check.mjs');
 for(const refundFault of ['missing','wrong','string','negative','fraction','unsafe','overpaid','receipt','after-replay']){
  const s=await serverFor(t,'0.3.0',false,true,{refundFault});
  const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
  assert.notEqual(r.code,0,r.out);
  assert.ok(r.out.includes('FAIL  13 reserved '+(refundFault==='after-replay'?'GET unchanged after replay and conflict':'cancellation reconciles via GET')),refundFault+'\n'+r.out);
 }
 for(const refundFault of ['missing','wrong']){
  const s=await serverFor(t,'0.3.0',false,false,{refundFault,refundFaultTarget:'unpaid'});
  const r=await checker(file,s.base,['--fixture','--staging-ack',s.base,'--event-token',reader]);
  assert.notEqual(r.code,0,r.out);
  assert.match(r.out,/FAIL  13 empty-confirm cancellation reconciles via GET/);
 }
});
