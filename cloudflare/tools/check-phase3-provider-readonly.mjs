/** Authenticated staging GET-only check. No transactions, no release evidence writes. */
import {createInteropClient} from '../src/interop.ts';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const providers=Object.freeze({hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev'});
const names=Object.keys(providers);
const tokenOk=x=>typeof x==='string'&&/^jtr_ro_[A-Za-z0-9_-]{48}$/.test(x);
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function selectDates(start,end,now=new Date()){
 const plus=d=>new Date(now.getTime()+d*86400000).toISOString().slice(0,10);
 const s=start||plus(14),e=end||(start&&validDate(start)?new Date(Date.parse(start)+2*86400000).toISOString().slice(0,10):plus(16));
 if(!validDate(s)||!validDate(e)||e<=s||s<now.toISOString().slice(0,10))throw Error('INVALID_FUTURE_FIXTURE_DATES');
 return {startDate:s,endDate:e};
}
const safeCode=e=>['UNAUTHORIZED','FORBIDDEN','UPSTREAM_TIMEOUT','UPSTREAM_UNREACHABLE','UPSTREAM_HTTP_ERROR','INVALID_PROVIDER_RESPONSE','INVALID_REQUEST','NOT_AVAILABLE'].includes(e?.code)?e.code:'AUTHENTICATED_CHECK_FAILED';
export async function runReadOnly({tokens,dates,fetcher=fetch,candidate=null}){
 if(!names.every(k=>tokenOk(tokens?.[k]))||new Set(names.map(k=>tokens[k])).size!==3)throw Error('STAGING_READONLY_SECRETS_MISSING_INVALID_OR_DUPLICATE');
 if(!validDate(dates?.startDate)||!validDate(dates?.endDate)||dates.endDate<=dates.startDate)throw Error('INVALID_FIXTURE_DATES');
 const report={checkedAt:new Date().toISOString(),candidate,mode:'AUTHENTICATED_STAGING_GET_ONLY',providers:{},passed:false,transactionReadiness:'NOT_TESTED',liveMutationCount:0,release:'NO_GO'};
 for(const [kind,origin] of Object.entries(providers)){
  const row=report.providers[kind]={origin,publicProbe:{},authenticatedHttp:{},authenticated:false,authenticatedReadOnlyPassed:false,offersResponseVerified:false,offersCount:null,availableOffersCount:null,fixtureAvailable:false,advertisedTransactionCapabilitiesReady:false,transactionReady:false,transactionReadiness:'NOT_TESTED',passed:false};
  try{
   const r=await fetcher(origin+'/api/v1/interop/capabilities',{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
   row.publicProbe={httpStatus:r.status,reachable:true};await r.body?.cancel();
  }catch{row.publicProbe={reachable:false}}
  const getOnly=async(url,init)=>{
   const u=new URL(url);
   if(init.method!=='GET'||u.origin!==origin||u.username||u.password||u.hash||!['/api/v1/interop/capabilities','/api/v1/interop/offers'].includes(u.pathname)||init.body!==undefined)throw Error('READ_ONLY_ROUTE_DENIED');
   const r=await fetcher(url,{...init,redirect:'error',cache:'no-store'});
   row.authenticatedHttp[u.pathname.endsWith('/capabilities')?'capabilities':'offers']=r.status;
   return r;
  };
  try{
   const c=createInteropClient({provider:kind,baseUrl:origin,token:tokens[kind],fetcher:getOnly,capabilitiesTimeoutMs:10000,timeoutMs:15000});
   const cap=await c.capabilities();row.authenticated=true;
   row.capabilities={contract:cap.contract,holds:cap.holds,durableStorage:cap.durableStorage,holdTtlMinutes:cap.holdTtlMinutes,paymentSupported:cap.paymentSupported??false,paymentMode:cap.paymentMode??'none'};
   row.advertisedTransactionCapabilitiesReady=cap.holds===true&&cap.durableStorage===true&&cap.holdTtlMinutes===15&&cap.paymentSupported===true&&cap.paymentMode==='simulated';
   row.query={startDate:dates.startDate,...(kind==='wisata'?{}:{endDate:dates.endDate}),quantity:1,limit:20};
   const offers=await c.offers(row.query);row.offersResponseVerified=true;row.offersCount=offers.offers.length;row.availableOffersCount=offers.offers.filter(x=>x.available).length;row.fixtureAvailable=row.availableOffersCount>0;
   // HTTP/auth + contract shape is separate from inventory and mutation capabilities.
   row.authenticatedReadOnlyPassed=true;row.passed=true;
   if(!row.fixtureAvailable)row.fixtureBlocker='NO_AVAILABLE_OFFER_FOR_QUERY';
   if(!row.advertisedTransactionCapabilitiesReady)row.transactionBlocker='CLOSED_OR_UNADVERTISED_TRANSACTION_CAPABILITIES';
  }catch(e){row.blocker=safeCode(e)}
 }
 report.passed=Object.values(report.providers).every(x=>x.authenticatedReadOnlyPassed);
 report.allFixturesAvailable=Object.values(report.providers).every(x=>x.fixtureAvailable);
 report.allAdvertisedTransactionCapabilitiesReady=Object.values(report.providers).every(x=>x.advertisedTransactionCapabilitiesReady);
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const dates=selectDates(process.env.READONLY_START_DATE,process.env.READONLY_END_DATE);
 const tokens=Object.fromEntries(names.map(k=>[k,process.env['INTEROP_STAGING_'+k.toUpperCase()+'_TOKEN']]));
 const report=await runReadOnly({tokens,dates,candidate:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()});
 await writeFile('phase3-provider-readonly-report.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
 if(!report.passed)process.exitCode=1;
}
