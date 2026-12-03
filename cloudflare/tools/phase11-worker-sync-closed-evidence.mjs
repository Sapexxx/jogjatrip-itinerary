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
const [settings,schedule,rows]=await Promise.all([
 request(worker+'/settings'),request(worker+'/schedules'),
 request('/d1/database/80b97a6c-12d6-4906-940f-09af6b9aa9a8/query',{sql:'SELECT (SELECT COUNT(*) FROM jt_booking_event_feed) AS event_count,(SELECT COUNT(*) FROM jt_booking_event_sync) AS sync_count,(SELECT COUNT(*) FROM interop_log) AS log_count'})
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
console.log(JSON.stringify({stage,pollMode,counts,crons,secrets,providerRequests:0,release:'NO_GO'},null,2));
