/** Offline review of independently collected redacted timestamps. No API, no automatic acceptance. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const providers=['hotel','transport','wisata'];
const utc=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const exact=(o,keys)=>assert.ok(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...keys].sort().join('|'),'Unexpected input shape');
const p95=xs=>xs.length?[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*.95)-1]:null;
export function reviewObservation(input){
 exact(input,['scope','startUtc','endUtc','samples','heartbeats']);assert.equal(input.scope,'staging');assert.ok(utc(input.startUtc)&&utc(input.endUtc));
 const start=Date.parse(input.startUtc),end=Date.parse(input.endUtc);assert.ok(end>start&&end<=Date.now());
 assert.ok(Array.isArray(input.samples)&&Array.isArray(input.heartbeats));const seen=new Set(),events=Object.fromEntries(providers.map(p=>[p,[]])),polls=Object.fromEntries(providers.map(p=>[p,[]]));
 for(const s of input.samples){exact(s,['provider','sequence','occurredAt','receivedAt']);assert.ok(providers.includes(s.provider)&&Number.isSafeInteger(s.sequence)&&s.sequence>1000000000000&&utc(s.occurredAt)&&utc(s.receivedAt));const a=Date.parse(s.occurredAt),b=Date.parse(s.receivedAt),id=s.provider+':'+s.sequence;assert.ok(a>=start&&a<=b&&b<=end&&!seen.has(id),'Historical catch-up, duplicate, or invalid timestamp');seen.add(id);events[s.provider].push((b-a)/60000);}
 for(const h of input.heartbeats){exact(h,['provider','at','status','failureCount','hasMore']);assert.ok(providers.includes(h.provider)&&utc(h.at)&&['ok','unavailable','disabled','not_checked'].includes(h.status)&&Number.isSafeInteger(h.failureCount)&&h.failureCount>=0&&typeof h.hasMore==='boolean');const t=Date.parse(h.at);assert.ok(t>=start&&t<=end);polls[h.provider].push({t,status:h.status,failureCount:h.failureCount,hasMore:h.hasMore});}
 const peers=Object.fromEntries(providers.map(p=>{const h=polls[p].sort((a,b)=>a.t-b.t);assert.equal(new Set(h.map(x=>x.t)).size,h.length,'Duplicate heartbeat');const times=[start,...h.map(x=>x.t),end];const gaps=times.slice(1).map((t,i)=>(t-times[i])/60000);return [p,{samples:events[p].length,p95Minutes:p95(events[p]),maxLagMinutes:events[p].length?Math.max(...events[p]):null,heartbeats:h.length,maxGapMinutes:Math.max(...gaps),failedPolls:h.filter(x=>x.status!=='ok'||x.failureCount>0).length,backlogPolls:h.filter(x=>x.hasMore).length}];}));
 const hours=(end-start)/3600000,workersP95Minutes=events.hotel.length&&events.transport.length?Math.max(peers.hotel.p95Minutes,peers.transport.p95Minutes):null;
 const coverage=hours>=24&&providers.every(p=>peers[p].samples>0&&peers[p].heartbeats>0&&peers[p].maxGapMinutes<=5&&peers[p].failedPolls===0);
 return {kind:'OBSERVATION_METRICS_REVIEW_REQUIRED',hours,peers,workersP95Minutes,wisataActualLagMinutes:peers.wisata.maxLagMinutes,coverageThresholdMet:coverage,workerLagThresholdMet:workersP95Minutes!==null&&workersP95Minutes<=5,acceptanceVerified:false,release:'NO_GO'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [input]=process.argv.slice(2);assert.ok(input);const report=reviewObservation(JSON.parse(await fs.readFile(input,'utf8')));await fs.mkdir('phase11-runtime-evidence',{recursive:true});await fs.writeFile('phase11-runtime-evidence/observation-'+Date.now()+'.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));}
 catch{console.error('STOP: invalid observation evidence');process.exitCode=1;}
}
