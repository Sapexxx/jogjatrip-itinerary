import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {productionReleaseReady,productionPrerequisitesConfigured,bookingReleaseAllowed} from '../src/contract03-release-gate.ts';
import {releaseBlockers} from '../tools/check-contract03-release.mjs';
const origin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const env={BOOKING_ENABLED:'true',BOOKING_EVENT_SCOPE:'production',PRODUCTION_RELEASE_APPROVED:'true',HOTEL_API_URL:'https://jogjastay-hotel-service.jogjawisata.workers.dev',TRANSPORT_API_URL:'https://jogjatrans-service.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-service.vercel.app',HOTEL_PARTNER_TOKEN:'h'.repeat(48),TRANSPORT_PARTNER_TOKEN:'t'.repeat(48),WISATA_NEW_PARTNER_TOKEN:'w'.repeat(48),INTEROP_CONTRACT03_PRICING_ENABLED:'true',INTEROP_CONTRACT03_CHECKOUT_ENABLED:'true',INTEROP_LOG_ENABLED:'true',BOOKING_EVENT_ENABLED:'true',INTEROP_MONITOR_ENABLED:'true',SINGLE_SERVICE_BUILDER_ENABLED:'true',BOOKING_EVENT_OPERATOR_TOKEN:'o'.repeat(48),BOOKING_EVENT_HOTEL_TOKEN:'a'.repeat(48),BOOKING_EVENT_TRANSPORT_TOKEN:'b'.repeat(48),BOOKING_EVENT_WISATA_TOKEN:'c'.repeat(48),INTEROP_LOG_READ_TOKEN:'r'.repeat(48),INTEROP_LOG_HOTEL_TOKEN:'d'.repeat(48),INTEROP_LOG_TRANSPORT_TOKEN:'e'.repeat(48),INTEROP_LOG_WISATA_TOKEN:'f'.repeat(48)};
test('release gate fails closed without explicit approval, pinned origins, unique production credentials and prerequisites',()=>{
 assert.equal(productionPrerequisitesConfigured(env,origin),true);
 assert.equal(productionReleaseReady(env,origin),false); // production executor is absent
 assert.equal(bookingReleaseAllowed(env,origin),false);
 for(const k of ['BOOKING_EVENT_OPERATOR_TOKEN','BOOKING_EVENT_HOTEL_TOKEN','BOOKING_EVENT_TRANSPORT_TOKEN','BOOKING_EVENT_WISATA_TOKEN','INTEROP_LOG_READ_TOKEN','INTEROP_LOG_HOTEL_TOKEN','INTEROP_LOG_TRANSPORT_TOKEN','INTEROP_LOG_WISATA_TOKEN']){assert.equal(productionPrerequisitesConfigured({...env,[k]:undefined},origin),false,k);assert.equal(productionPrerequisitesConfigured({...env,[k]:env.HOTEL_PARTNER_TOKEN},origin),false,k)}
 assert.equal(productionPrerequisitesConfigured({...env,INTEROP_STAGING_APPROVED:'true'},origin),false);
 for(const k of ['PRODUCTION_RELEASE_APPROVED','INTEROP_CONTRACT03_PRICING_ENABLED','INTEROP_CONTRACT03_CHECKOUT_ENABLED','INTEROP_LOG_ENABLED','BOOKING_EVENT_ENABLED'])assert.equal(productionPrerequisitesConfigured({...env,[k]:'false'},origin),false,k);
 assert.equal(productionPrerequisitesConfigured({...env,WISATA_NEW_PARTNER_TOKEN:undefined},origin),false);
 assert.equal(productionPrerequisitesConfigured({...env,WISATA_NEW_PARTNER_TOKEN:env.HOTEL_PARTNER_TOKEN},origin),false);
 assert.equal(productionPrerequisitesConfigured({...env,WISATA_API_URL:'https://example.invalid'},origin),false);
 assert.equal(bookingReleaseAllowed(env,'https://example.invalid'),false);
 assert.equal(bookingReleaseAllowed({...env,BOOKING_ENABLED:'false'},origin),false);
});
test('all eighteen flags are explicitly OFF across candidate environments',()=>{
 const flags=['BOOKING_ENABLED','BOOKING_EVENT_ENABLED','INTEROP_STAGING_APPROVED','INTEROP_HOLDS','INTEROP_PREPARE_ENABLED','INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED','INTEROP_SIMULATION_EXECUTION_ENABLED','INTEROP_SIMULATION_CUSTOMER_ENABLED','PHASE4_DEMO_ENABLED','INTEROP_CONTRACT03_PRICING_ENABLED','INTEROP_CONTRACT03_CHECKOUT_ENABLED','INTEROP_CONTRACT03_CANCEL_ENABLED','INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED','INTEROP_CONTRACT03_MAINTENANCE_ENABLED','SINGLE_SERVICE_BUILDER_ENABLED','INTEROP_LOG_ENABLED','INTEROP_MONITOR_ENABLED','PRODUCTION_RELEASE_APPROVED'];
 const prod=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')),stage=JSON.parse(readFileSync(new URL('../wrangler.phase3-staging.jsonc',import.meta.url),'utf8'));
 for(const v of [prod.vars,prod.previews.vars,stage.vars])for(const k of flags)assert.equal(v[k],'false',k);
});
test('deferred acceptance cannot satisfy release manifest even with GO written on it',()=>{
 const m=JSON.parse(readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));
 assert.equal(m.e2e.length,24);assert.equal(m.independence.length,3);assert.ok(releaseBlockers(m).length>24);
 assert.ok(releaseBlockers({...m,status:'GO',developmentDecision:'ACCEPTANCE_VERIFIED'}).length>24);
});

test('evidence shape requires origin-specific unique correlation and canonical UTC dates',()=>{
 const m=JSON.parse(readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));const u='https://fixture.invalid/evidence',prefix={hotel:'STY-',transport:'TRN-',wisata:'WIS-',itinerary:'TRP-'};
 m.status='GO';m.developmentDecision='ACCEPTANCE_VERIFIED';for(const p of Object.values(m.providers))Object.assign(p,{productionReadonly:'PASS',stagingMutation:'PASS',durableStorage:'PASS',partnerTokenInstalled:true,evidenceUrl:u,ownerApprovalUrl:u});for(const p of Object.values(m.dualConsumers))Object.assign(p,{status:'PASS',evidenceUrl:u});
 [...m.e2e,...m.independence].forEach((r,i)=>Object.assign(r,{status:'PASS',correlationId:prefix[r.origin]+'fixture-'+i,at:'2026-11-30T12:00:00.000Z',screenshotUrl:u,logUrl:u}));Object.assign(m.observation,{status:'PASS',hours:24,workersP95Minutes:4,wisataActualLagMinutes:2,evidenceUrl:u});Object.assign(m.productionExecutor,{status:'PASS',evidenceUrl:u});Object.assign(m.approvals,{pm:u,owner:u});
 assert.deepEqual(releaseBlockers(m),[]); // synthetic shape only, never real acceptance
 const first=m.e2e[0];assert.ok(releaseBlockers({...m,e2e:[{...first,correlationId:'TRP-fixture-0'},...m.e2e.slice(1)]}).length);assert.ok(releaseBlockers({...m,e2e:[{...first,at:'2026-02-30T12:00:00.000Z'},...m.e2e.slice(1)]}).length);assert.ok(releaseBlockers({...m,e2e:[null,...m.e2e.slice(1)]}).length);
});
