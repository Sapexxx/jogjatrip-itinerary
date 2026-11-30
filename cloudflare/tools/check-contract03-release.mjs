/** Evidence shape checker only. Does not verify links/signatures, mutate or deploy. */
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
export function releaseBlockers(d){
 const failures=[],systems=['hotel','transport','wisata','itinerary'],providers=systems.slice(0,3),url=x=>typeof x==='string'&&/^https:\/\/[^\s]+$/.test(x),corr=x=>typeof x==='string'&&/^(STY|TRN|WIS|TRP)-[A-Za-z0-9-]{4,52}$/.test(x),at=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
 const require=(condition,reason)=>{if(!condition)failures.push(reason)};
 require(d?.schemaVersion===1&&d?.contract==='0.3.0','Manifest version');
 require(d?.status==='GO'&&d?.developmentDecision==='ACCEPTANCE_VERIFIED','Actual acceptance not approved');
 for(const k of providers){const p=d?.providers?.[k];require(p?.productionReadonly==='PASS'&&p?.stagingMutation==='PASS'&&p?.durableStorage==='PASS'&&p?.partnerTokenInstalled===true&&url(p?.evidenceUrl)&&url(p?.ownerApprovalUrl),k+' provider evidence');}
 for(const k of systems){const p=d?.dualConsumers?.[k];require(p?.status==='PASS'&&url(p?.evidenceUrl),k+' dual consumer');}
 const prefix={hotel:'STY-',transport:'TRN-',wisata:'WIS-',itinerary:'TRP-'};
 const seen=new Set(),verify=(r,label)=>{require(r?.status==='PASS'&&corr(r?.correlationId)&&r.correlationId.startsWith(prefix[r.origin]??'INVALID-')&&at(r?.at)&&url(r?.screenshotUrl)&&url(r?.logUrl)&&!seen.has(r?.correlationId),label);if(r?.correlationId)seen.add(r.correlationId)};
 require(Array.isArray(d?.e2e)&&d.e2e.length===24,'Exactly 24 E2E cases');for(const origin of systems)for(let n=1;n<=6;n++){const matches=(Array.isArray(d?.e2e)?d.e2e:[]).filter(r=>r?.origin===origin&&r.case==='E'+n);require(matches.length===1,origin+' E'+n+' unique case');verify(matches[0],origin+' E'+n+' actual evidence');}
 require(Array.isArray(d?.independence)&&d.independence.length===3,'Exactly 3 independence cases');for(const origin of providers){const matches=(Array.isArray(d?.independence)?d.independence:[]).filter(r=>r?.origin===origin&&r.case==='E1_TRIP_OFF');require(matches.length===1,origin+' independence unique case');verify(matches[0],origin+' independence actual evidence')}
 const o=d?.observation;require(o?.status==='PASS'&&Number.isFinite(o.hours)&&o.hours>=24&&Number.isFinite(o.workersP95Minutes)&&o.workersP95Minutes>=0&&o.workersP95Minutes<=5&&Number.isFinite(o.wisataActualLagMinutes)&&o.wisataActualLagMinutes>=0&&url(o.evidenceUrl),'24h observed sync evidence');
 require(d?.productionExecutor?.status==='PASS'&&url(d?.productionExecutor?.evidenceUrl),'Production executor review and testing');
 require(url(d?.approvals?.pm)&&url(d?.approvals?.owner),'PM and owner approvals');
 return failures;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 try{const d=JSON.parse(fs.readFileSync(process.argv[2]||new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));const blockers=releaseBlockers(d);if(blockers.length){console.error('NO-GO: '+blockers.join('; '));process.exitCode=1}else console.log('Evidence shape complete only. Independent review required; no flags modified.')}
 catch{console.error('NO-GO: unreadable evidence manifest');process.exitCode=1}
}
