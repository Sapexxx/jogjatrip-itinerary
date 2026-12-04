import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyWindowA} from '../tools/phase11-window-a-approval.mjs';
const now=Date.parse('2026-12-05T07:10:00Z');
const approvals={
 providerApproval:'https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-123456789',
 tripApproval:'https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-123456790',
 pmApproval:'https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-123456791',
};
const base={actor:'Sapexxx',triggeringActor:'Sapexxx',runAttempt:'1',owner:'Sapexxx',ref:'refs/heads/main',ack:'APPROVED_WINDOW_A_GET_ONLY',scope:'booking',start:'2026-12-05T07:00:00Z',end:'2026-12-05T08:00:00Z',readReview:'BOOKING_READER_ONLY',...approvals};
test('owner-only bounded booking reader preflight is no-mutation and excludes catalog',()=>{
 const r=verifyWindowA(base,now);
 assert.equal(r.scope,'booking');
 assert.equal(r.catalogEvents,'EXCLUDED_UNTIL_EXPLICIT_CREDENTIAL_SCOPE_APPROVAL');
 assert.equal(r.workerEventSyncAuthorized,false);
 assert.equal(r.transactionAuthorized,false);
 assert.equal(r.productionRelease,'NO_GO');
});
test('partner GET scope requires explicit offers write-on-read review',()=>{
 const partner={...base,scope:'partner',readReview:'PROVIDER_OFFERS_GET_NO_WRITE_REVIEWED',fixtureStart:'2026-12-18',fixtureEnd:'2026-12-20'};
 assert.equal(verifyWindowA(partner,now).scope,'partner');
 assert.throws(()=>verifyWindowA({...partner,readReview:'BOOKING_READER_ONLY'},now));
 assert.throws(()=>verifyWindowA({...partner,fixtureEnd:partner.fixtureStart},now));
 assert.throws(()=>verifyWindowA({...partner,fixtureStart:''},now));
});
test('reject any missing owner, forged ack or unapproved mode',()=>{
 for(const changes of [{actor:'someone-else'},{ref:'refs/heads/other'},{owner:''},{actor:'',owner:''},{ack:'APPROVED_EVENT_GET'},{scope:'catalog'},{scope:'log'},{readReview:'PROVIDER_OFFERS_GET_NO_WRITE_REVIEWED'}]){
  assert.throws(()=>verifyWindowA({...base,...changes},now),JSON.stringify(changes));
 }
});
test('reject early, expired, >60 minute, or too-late Window A',()=>{
 assert.throws(()=>verifyWindowA(base,now-11*60000));
 assert.throws(()=>verifyWindowA(base,Date.parse(base.end)-8*60000));
 assert.throws(()=>verifyWindowA({...base,end:'2026-12-05T08:00:01Z'},now));
 assert.throws(()=>verifyWindowA({...base,start:'2026-12-05T08:00:00Z',end:'2026-12-05T07:00:00Z'},now));
 assert.throws(()=>verifyWindowA({...base,start:'not a date'},now));
});
test('reject non-comment or token-bearing approval links',()=>{
 for(const uri of ['http://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-1','https://github.com/Sapexxx/jogjatrip-itinerary/issues/65','https://evil.example/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-1','https://github.com/Sapexxx/jogjatrip-itinerary/issues/65?token=secret#issuecomment-1','https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#incorrect']){
  assert.throws(()=>verifyWindowA({...base,pmApproval:uri},now));
 }
});

test('requires a fresh owner dispatch, never a rerun even by owner',()=>{
 for(const changes of [{runAttempt:'2'},{runAttempt:undefined},{triggeringActor:'someone-else'},{triggeringActor:undefined}])assert.throws(()=>verifyWindowA({...base,...changes},now));
});
test('requires three distinct approvals on the actual coordination issue',()=>{
 for(const changes of [
  {tripApproval:base.providerApproval},
  {pmApproval:base.tripApproval.replace('Sapexxx','sapexxx')},
  {providerApproval:'https://github.com/other/repo/issues/65#issuecomment-123456789'},
  {tripApproval:'https://github.com/Sapexxx/jogjatrip-itinerary/issues/66#issuecomment-123456790'},
  {pmApproval:'https://github.com:8443/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-123456791'},
 ])assert.throws(()=>verifyWindowA({...base,...changes},now));
});
