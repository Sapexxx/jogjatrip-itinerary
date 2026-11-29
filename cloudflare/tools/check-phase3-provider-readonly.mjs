/** Read-only Stage 3 interoperability evidence. Never POST or use production.
 * Public probe distinguishes transport reachability from authentication.
 * Authenticated checks use separate staging-only CI secrets, never log tokens.
 */
import {createInteropClient} from '../src/interop.ts';
import {writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const providers={hotel:'https://jogjastay-interop-02.jogjawisata.workers.dev',wisata:'https://jogjawisata-interop-staging.vercel.app',transport:'https://jogjatrans-interop-02.jogjawisata.workers.dev'};
const report={checkedAt:new Date().toISOString(),candidate:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),mode:'read-only',providers:{},passed:false};
const today=new Date(),date=days=>new Date(today.getTime()+days*86400000).toISOString().slice(0,10);
const tokens=Object.keys(providers).map(k=>process.env['INTEROP_STAGING_'+k.toUpperCase()+'_TOKEN']);
const present=tokens.filter(Boolean);
const distinct=new Set(present).size===present.length;
for(const [kind,origin] of Object.entries(providers)){
 const row=report.providers[kind]={origin,publicProbe:{},authenticated:false,passed:false};
 try{
  const r=await fetch(origin+'/api/v1/interop/capabilities',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  row.publicProbe={httpStatus:r.status,reachable:true};await r.body?.cancel();
 }catch(e){row.publicProbe={reachable:false,error:e.name}}
 const token=process.env['INTEROP_STAGING_'+kind.toUpperCase()+'_TOKEN'];
 if(!token||token.length<32){row.blocker='STAGING_PARTNER_SECRET_MISSING_OR_INVALID';continue}
 if(!distinct){row.blocker='STAGING_PARTNER_SECRETS_NOT_DISTINCT';continue}
 const getOnly=async(url,init)=>{
  const u=new URL(url);
  if(init.method!=='GET'||u.origin!==origin||!['/api/v1/interop/capabilities','/api/v1/interop/offers'].includes(u.pathname))throw Error('READ_ONLY_ROUTE_DENIED');
  return fetch(url,{...init,redirect:'error',cache:'no-store'});
 };
 try{
  const c=createInteropClient({provider:kind,baseUrl:origin,token,fetcher:getOnly,capabilitiesTimeoutMs:10000,timeoutMs:15000});
  const cap=await c.capabilities();row.authenticated=true;
  row.capabilities={contract:cap.contract,holds:cap.holds,durableStorage:cap.durableStorage,holdTtlMinutes:cap.holdTtlMinutes,paymentSupported:cap.paymentSupported??false,paymentMode:cap.paymentMode??'none'};
  const query={startDate:date(14),...(kind==='wisata'?{}:{endDate:date(16)}),quantity:1,limit:20};
  const offers=await c.offers(query);row.offersCount=offers.offers.length;
  row.passed=cap.holds===true&&cap.durableStorage===true&&cap.holdTtlMinutes===15&&cap.paymentSupported===true&&cap.paymentMode==='simulated'&&offers.offers.length>0;
  if(!row.passed)row.blocker='CAPABILITY_OR_OFFERS_NOT_READY';
 }catch(e){row.blocker=typeof e?.code==='string'?e.code:'AUTHENTICATED_CHECK_FAILED'}
}
report.passed=Object.values(report.providers).every(x=>x.passed);
await writeFile('phase3-provider-readonly-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=1;
