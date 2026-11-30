/** Phase 3 read-only acceptance probe. No credentials, no POST, no reservation.
 * Probe deployed public catalog via JogjaTrip; evaluate candidate editorial recipes
 * against observed provider IDs, not synthetic data. Does not prove deployment of candidate.
 */
import {materializeCurated} from '../src/curated-catalog.ts';
import {writeFile} from 'node:fs/promises';
const origin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const paths={health:'/api/health',hotels:'/api/catalog/hotels',rooms:'/api/catalog/rooms',destinations:'/api/catalog/destinations'};
const report={checkedAt:new Date().toISOString(),candidate:process.env.GITHUB_SHA??null,source:origin,mode:'public-read-only',checks:{},passed:false};
const data={};
for(const [key,path] of Object.entries(paths)){
 try{
  const r=await fetch(origin+path,{method:'GET',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)});
  report.checks[key]={httpStatus:r.status};
  if(!r.ok)throw Error('HTTP_'+r.status);
  const raw=await r.text();if(raw.length>3000000)throw Error('RESPONSE_TOO_LARGE');
  const parsed=JSON.parse(raw);
  if(key==='health'){if(parsed?.status!=='ok'||parsed?.bookingEnabled!==false)throw Error('HEALTH_OR_BOOKING_GATE');}
  else if(!Array.isArray(parsed?.items)||!parsed.items.length||parsed.simulation===true||parsed.example===true)throw Error('UNVERIFIED_CATALOG');
  data[key]=parsed;
  report.checks[key].ok=true;
  if(key!=='health')report.checks[key].count=parsed.items.length;
 }catch(e){report.checks[key]={...report.checks[key],ok:false,error:e.name==='TypeError'?'NETWORK_OR_REDIRECT':String(e.message).slice(0,120)}}
}
if(Object.keys(data).length===4){
 const packages=await materializeCurated({},data.hotels.items,data.rooms.items,data.destinations.items,2);
 report.curated={target:12,activeCount:packages.length,ids:packages.map(p=>p.id),allCatalogVerified:packages.every(p=>p.catalogVerified===true&&p.active===true)};
 report.passed=report.curated.activeCount>=12&&report.curated.allCatalogVerified;
}
await writeFile('phase3-live-catalog-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(!report.passed)process.exitCode=1;
