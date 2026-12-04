/** Read-only extra evidence for closed Worker refresh. No provider requests. */
import assert from 'node:assert/strict';
const stage=process.argv[2];
assert.ok(['before','after'].includes(stage));
const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
assert.equal(account,'50c5789f4e6e123745c2fbf3004e1c44');assert.ok(token,'staging API credential required');
const api='https://api.cloudflare.com/client/v4/accounts/'+account;
const worker='/workers/scripts/jogjatrip-phase3-staging';
async function request(suffix,body){
 const r=await fetch(api+suffix,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.ok(r.ok,'Cloudflare staging audit HTTP '+r.status);const j=await r.json();assert.equal(j.success,true);return j.result;
}
const [settings,schedule,rows,deployments]=await Promise.all([
 request(worker+'/settings'),request(worker+'/schedules'),
 request('/d1/database/80b97a6c-12d6-4906-940f-09af6b9aa9a8/query',{sql:'SELECT (SELECT COUNT(*) FROM jt_booking_event_feed) AS event_count,(SELECT COUNT(*) FROM jt_booking_event_sync) AS sync_count,(SELECT COUNT(*) FROM interop_log) AS log_count'}),request(worker+'/deployments?per_page=1')
]);
const vars=Object.fromEntries(settings.bindings.filter(b=>b.type==='plain_text').map(b=>[b.name,b.text]));
assert.equal(vars.BOOKING_EVENT_SCOPE,'staging');for(const k of ['BOOKING_EVENT_ENABLED','INTEROP_LOG_ENABLED','INTEROP_MONITOR_ENABLED','BOOKING_ENABLED'])assert.equal(vars[k],'false');
const pollMode=vars.BOOKING_EVENT_POLL_MODE??'absent';
assert.ok(stage==='before'?['manual','absent'].includes(pollMode):pollMode==='manual');
const db=settings.bindings.filter(b=>b.type==='d1');assert.equal(db.length,1);assert.equal(db[0].id,'80b97a6c-12d6-4906-940f-09af6b9aa9a8');
const crons=schedule.schedules.map(x=>x.cron).sort();assert.deepEqual(crons,['*/2 * * * *']);
assert.ok(rows.length===1&&rows[0].success===true&&rows[0].results.length===1);
const counts=rows[0].results[0];for(const v of Object.values(counts))assert.ok(Number.isSafeInteger(v)&&v>=0);
const secrets=settings.bindings.filter(b=>b.type==='secret_text').map(b=>b.name).sort();
const required=['BOOKING_EVENT_HOTEL_TOKEN','BOOKING_EVENT_OPERATOR_TOKEN','BOOKING_EVENT_TRANSPORT_TOKEN','BOOKING_EVENT_WISATA_TOKEN','HOTEL_PARTNER_TOKEN','INTEROP_LOG_HOTEL_TOKEN','INTEROP_LOG_READ_TOKEN','INTEROP_LOG_TRANSPORT_TOKEN','INTEROP_LOG_WISATA_TOKEN','TRANSPORT_PARTNER_TOKEN','WISATA_PARTNER_TOKEN'];
assert.ok(required.every(n=>secrets.includes(n)),'Missing required reader/partner secret binding');
const versions=deployments.deployments[0]?.versions;
assert.ok(versions?.length===1&&versions[0].percentage===100);
const version=versions[0].version_id;
const active=await request(worker+'/versions/'+version);
assert.deepEqual(active.resources.bindings.filter(b=>b.type==='secret_text').map(b=>b.name).sort(),secrets);
const dbPath='/d1/database/80b97a6c-12d6-4906-940f-09af6b9aa9a8/query';
const tableRows=await request(dbPath,{sql:"SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"});
assert.ok(tableRows.length===1&&tableRows[0].success);
const tables=tableRows[0].results.map(x=>x.name).filter(n=>!n.startsWith('sqlite_')&&!n.startsWith('_cf_'));
assert.ok(tables.length>=18&&tables.every(n=>/^[a-zA-Z0-9_]+$/.test(n)));
const countRows=await request(dbPath,{sql:'SELECT '+tables.map(n=>'(SELECT COUNT(*) FROM "'+n+'") AS "'+n+'"').join(',')});
assert.ok(countRows.length===1&&countRows[0].success&&countRows[0].results.length===1);
const allTableCounts=countRows[0].results[0];
assert.ok(Object.values(allTableCounts).every(v=>Number.isSafeInteger(v)&&v>=0));
console.log(JSON.stringify({stage,version,pollMode,counts,allTableCounts,crons,secrets,providerRequests:0,release:'NO_GO'},null,2));
