/* Prompt 2 domain-facing UI rules. Pure helpers, no provider calls or payment effects.
 * Server/provider state is authoritative; these helpers never create holds or vouchers.
 */
(function(root){
'use strict';
const PROVIDERS=Object.freeze(['hotel','transport','wisata']);
const STATES=Object.freeze(['NOT_ORDERED','DRAFT','HOLD_PENDING','HELD','CONFIRMED','PARTIAL','FAILED','UNKNOWN','REFUND_PENDING','REFUNDED']);
function money(n){return 'Rp'+n.toLocaleString('id-ID')}
function scope(input){
 const value=input||{};
 return Object.freeze(Object.fromEntries(PROVIDERS.map(key=>[key,value[key]!==false])));
}
function integer(n){return Number.isSafeInteger(n)&&n>=0}
function priceSummary({selected,prices,mode='custom',packagePrice=null,serviceFee=null}={}){
 const enabled=scope(selected);
 if(mode!=='custom'&&mode!=='package')throw Error('INVALID_MODE');
 if(mode==='package'){
  if(!integer(packagePrice))throw Error('INVALID_PACKAGE_TOTAL');
  // PDF package totals INCLUDE service fee. Do not add it twice.
  return {mode,selected:enabled,subtotal:packagePrice,serviceFeeIncluded:true,feeAdded:0,total:packagePrice,
   label:'Total paket termasuk biaya layanan'};
 }
 const values={};
 for(const key of PROVIDERS){
  if(!integer(prices?.[key]??0))throw Error('INVALID_PRICE_'+key.toUpperCase());
  values[key]=enabled[key]?prices?.[key]??0:null;
 }
 const any=PROVIDERS.some(key=>enabled[key]);
 const fee=any?(serviceFee??40000):0;
 if(!integer(fee))throw Error('INVALID_SERVICE_FEE');
 const subtotal=PROVIDERS.reduce((n,key)=>n+(values[key]??0),0);
 if(!Number.isSafeInteger(subtotal+fee))throw Error('TOTAL_OVERFLOW');
 return {mode,selected:enabled,lines:values,subtotal,feeAdded:fee,serviceFeeIncluded:false,total:subtotal+fee,
  label:any?'Total termasuk biaya layanan':'Belum ada layanan dipesan'};
}
function holdDisplay(hold,now=Date.now()){
 // A countdown must be sourced from a backend-confirmed, explicit expiry.
 if(!hold||hold.confirmedByServer!==true||hold.state!=='HELD'||!Number.isFinite(hold.expiresAt)){
  return {state:'NOT_HELD',label:'Belum ditahan',remainingSeconds:null};
 }
 const remainingSeconds=Math.max(0,Math.ceil((hold.expiresAt-now)/1000));
 if(!remainingSeconds)return {state:'EXPIRED',label:'Penahanan berakhir',remainingSeconds:0};
 const mm=String(Math.floor(remainingSeconds/60)).padStart(2,'0');
 const ss=String(remainingSeconds%60).padStart(2,'0');
 return {state:'HELD',label:'Stok ditahan oleh penyedia: '+mm+':'+ss,remainingSeconds};
}
function changeRequest({before,after,approved=false}={}){
 if(!before||!after||before.provider!==after.provider)throw Error('INVALID_CHANGE');
 const major=before.id!==after.id||before.price!==after.price||before.date!==after.date;
 if(major&&!approved)return {allowed:false,reason:'Perlu persetujuan untuk perubahan destinasi, tanggal, atau biaya'};
 if(!major&&before.time!==after.time){
  // A minor change may be applied only when it is within +/- 30 minutes and undoable.
  const parse=s=>{if(!/^\d{2}:\d{2}$/.test(s||''))return null;const [h,m]=s.split(':').map(Number);return h<24&&m<60?h*60+m:null};
  const x=parse(before.time),y=parse(after.time);
  if(x===null||y===null||Math.abs(x-y)>30)return {allowed:false,reason:'Perubahan jam di luar batas otomatis'};
  return {allowed:true,undoRequired:true};
 }
 return {allowed:true,undoRequired:major};
}
function componentState(row){
 const state=String(row?.state||'NOT_ORDERED').toUpperCase();
 if(!STATES.includes(state))return {state:'UNKNOWN',action:'Periksa status penyedia; jangan ulangi checkout'};
 if(state==='UNKNOWN'||state==='PARTIAL')return {state,action:'Rekonsiliasi diperlukan; jangan ulangi checkout'};
 if(state==='FAILED')return {state,action:'Tawarkan pengganti atau refund untuk komponen ini saja'};
 return {state,action:null};
}
function resolution({failedComponent,choice,confirmedOthers=[]}={}){
 if(!PROVIDERS.includes(failedComponent))throw Error('INVALID_COMPONENT');
 if(!['REPLACE','REFUND'].includes(choice))throw Error('INVALID_CHOICE');
 // Never cancel confirmed siblings or report refund settled without provider confirmation.
 return {target:failedComponent,action:choice==='REPLACE'?'REQUEST_REPLACEMENT':'REQUEST_REFUND',
  preserved:confirmedOthers.filter(x=>PROVIDERS.includes(x)&&x!==failedComponent),
  settled:false};
}
function routeForPackage(id){
 if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(id||'')))throw Error('INVALID_PACKAGE_ID');
 return '#/paket/'+id;
}
function parsePackageRoute(hash){
 const match=/^#\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(String(hash||''));
 return match?match[1]:null;
}
function createQuoteGuard(){
 let revision=0;
 return Object.freeze({
  invalidate(){revision++;},
  begin(){return ++revision;},
  current(ticket){return ticket===revision;}
 });
}
const api=Object.freeze({scope,priceSummary,holdDisplay,changeRequest,componentState,resolution,routeForPackage,parsePackageRoute,createQuoteGuard,money});
root.JTHybridPrompt2=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
