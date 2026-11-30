import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {productionReleaseReady,bookingReleaseAllowed} from '../src/contract03-release-gate.ts';
import {releaseBlockers} from '../tools/check-contract03-release.mjs';
const origin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const env={BOOKING_ENABLED:'true',BOOKING_EVENT_SCOPE:'production',PRODUCTION_RELEASE_APPROVED:'true',HOTEL_API_URL:'https://jogjastay-hotel-service.jogjawisata.workers.dev',TRANSPORT_API_URL:'https://jogjatrans-service.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-service.vercel.app',HOTEL_PARTNER_TOKEN:'h'.repeat(48),TRANSPORT_PARTNER_TOKEN:'t'.repeat(48),WISATA_NEW_PARTNER_TOKEN:'w'.repeat(48),INTEROP_CONTRACT03_PRICING_ENABLED:'true',INTEROP_CONTRACT03_CHECKOUT_ENABLED:'true',INTEROP_LOG_ENABLED:'true',BOOKING_EVENT_ENABLED:'true'};
test('release gate fails closed without explicit approval, pinned origins, unique production credentials and prerequisites',()=>{
 assert.equal(productionReleaseReady(env,origin),true);
 for(const k of ['PRODUCTION_RELEASE_APPROVED','INTEROP_CONTRACT03_PRICING_ENABLED','INTEROP_CONTRACT03_CHECKOUT_ENABLED','INTEROP_LOG_ENABLED','BOOKING_EVENT_ENABLED'])assert.equal(bookingReleaseAllowed({...env,[k]:'false'},origin),false,k);
 assert.equal(bookingReleaseAllowed({...env,WISATA_NEW_PARTNER_TOKEN:undefined},origin),false);
 assert.equal(bookingReleaseAllowed({...env,WISATA_NEW_PARTNER_TOKEN:env.HOTEL_PARTNER_TOKEN},origin),false);
 assert.equal(bookingReleaseAllowed({...env,WISATA_API_URL:'https://example.invalid'},origin),false);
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
