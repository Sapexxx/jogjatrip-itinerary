/** Approval/time-bound Window A gate. Offline tests never send requests or inspect token values. */
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const isoUtc=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
function checkedDate(value,label){
 assert.ok(isoUtc.test(value||''),label+' requires strict UTC ISO timestamp');
 const time=Date.parse(value);
 assert.ok(Number.isFinite(time),label+' is not a valid UTC time');
 assert.equal(new Date(time).toISOString().replace(/\.000Z$/,'Z'),value.replace(/\.000Z$/,'Z'),label+' must be canonical UTC');
 return time;
}
function evidenceLink(url,label){
 assert.ok(typeof url==='string'&&url.length<=800,label+' evidence link required');
 const u=new URL(url);
 assert.equal(u.protocol,'https:',label+' HTTPS only');
 assert.equal(u.hostname,'github.com',label+' GitHub approval comment only');
 assert.ok(!u.username&&!u.password&&!u.search&&!u.port,label+' must not carry token/query/port');
 assert.equal(u.pathname.toLowerCase(),'/sapexxx/jogjatrip-itinerary/issues/65',label+' must reference coordination Issue #65');
 assert.match(u.hash,/^#issuecomment-\d+$/,label+' direct approval comment required');
 return u.href;
}
export function verifyWindowA(input,now=Date.now()){
 assert.match(input?.owner||'',/^[A-Za-z0-9-]{1,39}$/,'Repository owner identity required');
 assert.equal(input?.actor,input?.owner,'Only repository owner can authorize Window A');
 assert.equal(input?.triggeringActor,input?.owner,'Only repository owner may dispatch Window A');
 assert.equal(input?.runAttempt,'1','Fresh dispatch required; re-run attempts are not authorized');
 assert.equal(input?.ref,'refs/heads/main','Window A can only run from main');
 assert.equal(input?.ack,'APPROVED_WINDOW_A_GET_ONLY','Explicit read-only authorization required');
 assert.ok(['partner','booking'].includes(input.scope),'Unsupported Window A probe');
 const start=checkedDate(input.start,'start'),end=checkedDate(input.end,'end');
 assert.ok(end>start&&end-start<=3600000,'Window A maximum 60 minutes');
 assert.ok(start<=now&&now+540000<=end,'Window must be open with at least 9 minutes remaining');
 const links={
  provider:evidenceLink(input.providerApproval,'Provider owner approval'),
  trip:evidenceLink(input.tripApproval,'JogjaTrip owner approval'),
  pm:evidenceLink(input.pmApproval,'PM approval'),
 };
 assert.equal(new Set(Object.values(links).map(url=>new URL(url).hash)).size,3,'Three distinct role-attributed approval comments required');
 if(input.scope==='partner'){
  assert.equal(input.readReview,'PROVIDER_OFFERS_GET_NO_WRITE_REVIEWED','Provider offers GET write-on-read audit required');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(input.fixtureStart||''),'Approved future fixture start required');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(input.fixtureEnd||''),'Approved future fixture end required');
  assert.ok(input.fixtureEnd>input.fixtureStart,'Fixture end must follow start');
 }else{
  assert.equal(input.readReview,'BOOKING_READER_ONLY','Booking mode must exclude offers/catalog');
 }
 return Object.freeze({status:'WINDOW_A_OPERATOR_INPUTS_VALIDATED_NOT_OWNER_EVIDENCE_VERIFIED',scope:input.scope,startUtc:input.start,endUtc:input.end,approvalLinks:links,catalogEvents:'EXCLUDED_UNTIL_EXPLICIT_CREDENTIAL_SCOPE_APPROVAL',interopLog:'PENDING_SEPARATE_SCOPE',providerMutationsAuthorized:false,workerEventSyncAuthorized:false,transactionAuthorized:false,productionRelease:'NO_GO'});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const input={actor:process.env.GITHUB_ACTOR,triggeringActor:process.env.GITHUB_TRIGGERING_ACTOR,runAttempt:process.env.GITHUB_RUN_ATTEMPT,owner:process.env.GITHUB_REPOSITORY_OWNER,ref:process.env.GITHUB_REF,ack:process.env.WINDOW_A_OWNER_ACK,scope:process.env.WINDOW_A_SCOPE,start:process.env.WINDOW_A_START_UTC,end:process.env.WINDOW_A_END_UTC,providerApproval:process.env.WINDOW_A_PROVIDER_APPROVAL_URL,tripApproval:process.env.WINDOW_A_TRIP_APPROVAL_URL,pmApproval:process.env.WINDOW_A_PM_APPROVAL_URL,readReview:process.env.WINDOW_A_READ_REVIEW,fixtureStart:process.env.READONLY_START_DATE,fixtureEnd:process.env.READONLY_END_DATE};
 const report=verifyWindowA(input);
 writeFileSync('window-a-approval-metadata.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,scope:report.scope,startUtc:report.startUtc,endUtc:report.endUtc,catalogEvents:report.catalogEvents,transactionAuthorized:false,productionRelease:'NO_GO'}));
}
