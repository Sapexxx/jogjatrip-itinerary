#!/usr/bin/env node
// Shared Contract 0.2/0.3 test: run the SAME checks against any provider (Transport, Hotel, Wisata).
//   node interop-contract-check.mjs --base https://provider.example --token <partner token>
//        [--token2 <another partner's token>] [--start 2026-12-20] [--region diy:kabupaten-sleman]
//        [--entity vehicle_rental] [--confirm]
// Without --confirm nothing is ever confirmed (holds are created and released only).
// Mutating checks require --staging-ack <exact origin>; --read-only never sends POST.
// Use --event-token (or INTEROP_EVENT_TOKEN) for advertised event feeds. --confirm exercises paid/cancel paths on approved staging.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {randomUUID} from 'node:crypto';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
// Change a character in the middle of the id. The last base64url character of a signature carries unused bits,
// so altering only that one can decode to the same bytes (about 1 in 16 ids) and wrongly stay valid.
function tamper(id) { const i = Math.floor(id.length / 2); return id.slice(0, i) + (id[i] === 'A' ? 'B' : 'A') + id.slice(i + 1); }

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, all) => {
  if (x.startsWith('--')) a.push([x.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return a;
}, []));
args.token ??= process.env.INTEROP_PARTNER_TOKEN;
args['event-token'] ??= process.env.INTEROP_EVENT_TOKEN;
if (!args.base || !args.token) { console.error('usage: --base URL --token TOKEN [--token2 T] [--start YYYY-MM-DD] [--region diy:...] [--entity TYPE] [--confirm]'); process.exit(2); }
const origin = new URL(String(args.base));
if (origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash ||
    !(origin.protocol === 'https:' || (args.fixture === true && origin.protocol === 'http:' && origin.hostname === '127.0.0.1'))) {
  console.error('Use a bare HTTPS origin (loopback HTTP only with --fixture)'); process.exit(2);
}
if (!args['read-only'] && args['staging-ack'] !== origin.origin) {
  console.error('Mutations require --staging-ack with the exact approved isolated staging origin; otherwise use --read-only'); process.exit(2);
}
if (args.fixture && origin.hostname !== '127.0.0.1') { console.error('Fixture must be loopback'); process.exit(2); }
const base = origin.origin + '/api/v1/interop';
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'json-schema');
const ajv = new Ajv({allErrors: true, strict: false}); addFormats(ajv);
const schema = n => ajv.compile(JSON.parse(readFileSync(join(dir, n + '.schema.json'), 'utf8')));
const V = {caps: schema('capabilities'), offers: schema('offers-response'), hold: schema('hold-response'), error: schema('error'), eventPage: schema('booking-event-page'), cancel: schema('cancel-response'), confirmRequest: schema('confirm-request')};
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const start = args.start || day(30), end = day(Math.round((Date.parse(start) - Date.now()) / 864e5) + 2);

async function call(path, {method = 'GET', body, key, token = args.token, headers = {}} = {}) {
  if (args['read-only'] && method !== 'GET') throw Error('READ_ONLY_MUTATION_DENIED');
  const res = await fetch(base + path, {method, redirect:'error', signal:AbortSignal.timeout(15000), headers: {Accept: 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body ? {'Content-Type': 'application/json'} : {}), ...(key ? {'Idempotency-Key': key} : {}), ...headers}, ...(body ? {body: JSON.stringify(body)} : {})});
  let data = null; try { data = await res.json(); } catch { /* non-JSON */ }
  return {status: res.status, data};
}
const results = []; const rec = (id, ok, note = '') => { results.push({id, ok, note}); console.log(`${ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL'}  ${id}${note ? '  - ' + note : ''}`); };
const check = (id, cond, note) => rec(id, !!cond, cond ? '' : note);
const schemaOk = (id, v, data) => { const ok = v(data); rec(id, ok, ok ? '' : JSON.stringify(v.errors?.slice(0, 3))); return ok; };
const newKey = () => randomUUID().replaceAll('-', '');
const cleanup = [];

// Verify the persisted reservation, not the provider's advertised capability.
// The exact paid confirm amount is the immutable hold price in this contract.
async function verifyCancellation(route,id,expectedReceipt,expectedTotal,tag) {
  const before=await call(route);
  const h=before.data;
  const paid=expectedReceipt!==null;
  const valid=before.status===200&&V.hold(h)&&h.holdId===id&&h.reservationState==='reserved'&&h.totalPrice===expectedTotal&&Number.isSafeInteger(h.totalPrice)&&
    (paid?h.paymentState==='paid'&&h.payment?.method==='simulated'&&h.payment?.reference===expectedReceipt&&!!h.payment?.paidAt:
      ['unpaid','not_applicable'].includes(h.paymentState)&&!h.payment);
  check('13 '+tag+' persisted payment evidence',valid,'GET does not match expected confirmation/payment');
  if(!valid)return;
  const ref='PAY-CT-'+randomUUID().slice(0,12);
  const body={reason:'customer_request',refund:{method:'simulated',reference:ref}};
  const k=newKey(),c=await call(route+'/cancel',{method:'POST',key:k,body});
  const d=c.data;
  const correct=c.status===200&&V.cancel(d)&&
    (paid?d.refundAmount<=h.totalPrice&&(d.refundAmount===0?
      d.paymentState==='paid'||(h.totalPrice===0&&d.paymentState==='refunded'):
      d.refundAmount===h.totalPrice?d.paymentState==='refunded':d.paymentState==='partially_refunded'):
      d.refundAmount===0&&d.paymentState===h.paymentState);
  check('13 '+tag+' cancellation with refund policy',correct,'invalid cancellation response or refund without payment');
  const matchesGet=(get)=>correct&&get.status===200&&V.hold(get.data)&&get.data.holdId===id&&
    get.data.reservationState==='cancelled'&&get.data.paymentState===d.paymentState&&
    get.data.totalPrice===h.totalPrice&&Number.isSafeInteger(get.data.refundAmount)&&get.data.refundAmount===d.refundAmount&&
    (paid?get.data.payment?.method===h.payment.method&&get.data.payment?.reference===h.payment.reference&&get.data.payment?.paidAt===h.payment.paidAt:!get.data.payment);
  // GET must expose the journal before any replay; a lost CANCEL response is recoverable.
  check('13 '+tag+' cancellation reconciles via GET',matchesGet(await call(route)),'missing/mismatched persisted refund, state or receipt');
  const replay=await call(route+'/cancel',{method:'POST',key:k,body});
  check('13 '+tag+' cancel replay unchanged',correct&&replay.status===200&&V.cancel(replay.data)&&replay.data.refundAmount===d.refundAmount&&replay.data.paymentState===d.paymentState,'refund replay mismatch');
  const conflict=await call(route+'/cancel',{method:'POST',key:k,body:{...body,refund:{...body.refund,reference:ref+'-other'}}});
  check('13 '+tag+' conflicting cancellation replay rejected',conflict.status===409&&conflict.data?.code==='IDEMPOTENCY_CONFLICT','expected conflict');
  check('13 '+tag+' GET unchanged after replay and conflict',matchesGet(await call(route)),'replay/conflict changed persisted refund, state or receipt');
}

try {
  // 1. Capabilities and auth
  check('01 no token -> 401', (await call('/capabilities', {token: null})).status === 401, 'expected 401');
  check('01 wrong token -> 401', (await call('/capabilities', {token: 'x'.repeat(30)})).status === 401, 'expected 401');
  const caps = await call('/capabilities');
  if (!schemaOk('02 capabilities match schema', V.caps, caps.data)) throw new Error('capabilities unusable');
  check('02 holds=true, TTL 15, contract 0.2.0 or 0.3.0', caps.data.holds === true && caps.data.holdTtlMinutes === 15 && ['0.2.0','0.3.0'].includes(caps.data.contract), JSON.stringify(caps.data));
  rec('02 durableStorage is honest (info)', caps.data.durableStorage ? true : null, caps.data.durableStorage ? '' : 'false: consumers will not enable booking');
  const fields = [...new Set([...(caps.data.requiredCustomerFields || ['name', 'phone']), ...(caps.data.optionalCustomerFields?.includes('email') ? ['email'] : [])])];
  const dummy = {name: 'Dummy QA', phone: '081234567890', email: 'qa-dummy@example.test'};
  const customer = Object.fromEntries(fields.map(f => [f, dummy[f]]));
  const entity = args.entity || caps.data.entityTypes[0];

  // 2. Offers
  const qs = new URLSearchParams({startDate: start, endDate: end, entityType: entity, quantity: '1', limit: '20', ...(args.region ? {regionId: args.region} : {})});
  const offers = await call('/offers?' + qs);
  if (!schemaOk('03 offers match schema', V.offers, offers.data)) throw new Error('offers unusable');
  const offer = offers.data.offers[0];
  if (!offer) { rec('03 at least one offer for the chosen dates', args['read-only'] ? null : false, 'no offer: pick other --start/--region'); if(!args['read-only']) throw new Error('no offer'); }
  const stockBefore = offer?.remaining;
  check('03 bad dates -> 400', (await call('/offers?startDate=not-a-date')).status === 400, 'expected 400');

  // Optional event feed: independent reader credential, strict page and cursor semantics.
  if (caps.data.bookingEvents !== true) rec('11 event feed', null, 'capability not advertised');
  else if (!args['event-token'] || args['event-token'] === args.token || args['event-token'] === args.token2) rec('11 event feed credentials', false, 'distinct reader token required');
  else {
    const reader = args['event-token'];
    check('11 event feed rejects transaction token', (await call('/booking-events?after=0&limit=1')).status === 401, 'expected 401');
    check('11 event feed rejects anonymous reader', (await call('/booking-events?after=0&limit=1',{token:null})).status === 401, 'expected 401');
    check('11 event reader cannot use transaction capabilities', (await call('/capabilities',{token:reader})).status === 401, 'expected 401');
    check('11 invalid limit rejected', (await call('/booking-events?after=0&limit=101',{token:reader})).status === 400, 'expected 400');
    check('11 invalid cursor rejected', (await call('/booking-events?after=-1&limit=1',{token:reader})).status === 400, 'expected 400');
    let after=0;
    for(let page=0;page<2;page++){
      const r=await call('/booking-events?after='+after+'&limit=1',{token:reader});
      if(!schemaOk('11 event page '+page,V.eventPage,r.data)||r.status!==200){check('11 HTTP 200',false,'event request failed');break}
      let cursor=after;
      const ordered=r.data.events.length<=1&&r.data.events.every(e=>{
        const ok=e.provider===caps.data.provider&&e.eventId===e.provider+':'+e.sequence&&e.sequence>cursor&&(!e.endDate||e.endDate>=e.visitDate);
        cursor=e.sequence;return ok;
      });
      check('11 cursor and event identity '+page,ordered&&r.data.nextCursor===cursor&&(!r.data.hasMore||r.data.events.length>0),'invalid event identity or cursor');
      after=r.data.nextCursor;if(!r.data.hasMore)break;
    }
  }
  if (args['read-only']) {
    rec('04–10 legacy mutation checks',null,'read-only mode');
    rec('12 payment mutation',null,'read-only mode');
    rec('13 cancellation mutation',null,'read-only mode');
  } else {
  // 3. Hold, replay, conflicts
  const ref = 'CT-' + randomUUID().slice(0, 12), k1 = newKey();
  const body = {offerId: offer.offerId, externalRef: ref, consent: true, customer};
  const h1 = await call('/holds', {method: 'POST', body, key: k1});
  if (!schemaOk('04 hold 201 matches schema', V.hold, h1.data) || h1.status !== 201) { check('04 hold created', false, `status ${h1.status} ${JSON.stringify(h1.data)}`); throw new Error('hold failed'); }
  cleanup.push(h1.data.holdId);
  check('04 awaiting_payment, externalRef echoed, expiry within 15 min', h1.data.reservationState === 'awaiting_payment' && h1.data.externalRef === ref && Date.parse(h1.data.expiresAt) - Date.now() <= 15 * 60e3 + 5e3 && Date.parse(h1.data.expiresAt) > Date.now(), JSON.stringify(h1.data));
  const h1b = await call('/holds', {method: 'POST', body, key: k1});
  check('05 replay same key+body -> 200 same hold', h1b.status === 200 && h1b.data.holdId === h1.data.holdId, `${h1b.status}`);
  const conflict = await call('/holds', {method: 'POST', body: {...body, notes: 'different body'}, key: k1});
  check('05 same key, other body -> 409 IDEMPOTENCY_CONFLICT', conflict.status === 409 && conflict.data?.code === 'IDEMPOTENCY_CONFLICT', `${conflict.status} ${conflict.data?.code}`);
  const stock = (await call('/offers?' + qs)).data.offers.find(o => o.resourceId === offer.resourceId);
  check('06 a hold counts as stock (remaining dropped or offer gone)', !stock || stock.remaining <= stockBefore - 1, `before ${stockBefore} after ${stock?.remaining}`);

  // 4. Validation
  const noConsent = await call('/holds', {method: 'POST', body: {...body, externalRef: 'CT-' + randomUUID().slice(0, 12), consent: false}, key: newKey()});
  check('07 consent=false -> 400 CONSENT_REQUIRED', noConsent.status === 400 && noConsent.data?.code === 'CONSENT_REQUIRED', `${noConsent.status} ${noConsent.data?.code}`);
  const longRef = await call('/holds', {method: 'POST', body: {...body, externalRef: 'A'.repeat(65)}, key: newKey()});
  check('07 externalRef 65 chars -> 400', longRef.status === 400, `${longRef.status}`);
  const bad = await call('/holds', {method: 'POST', body: {...body, externalRef: 'CT-' + randomUUID().slice(0, 12), offerId: tamper(offer.offerId)}, key: newKey()});
  check('07 tampered offerId -> 422 INVALID_OFFER', bad.status === 422 && bad.data?.code === 'INVALID_OFFER', `${bad.status} ${bad.data?.code}`);
  const noKey = await call('/holds', {method: 'POST', body: {...body, externalRef: 'CT-' + randomUUID().slice(0, 12)}});
  check('07 missing Idempotency-Key -> 400', noKey.status === 400, `${noKey.status}`);
  for (const r of [bad, noConsent, conflict]) if (r.data && !V.error(r.data)) { rec('07 error body matches {code,message}', false, JSON.stringify(V.error.errors?.slice(0, 2))); break; }

  // 5. Read, ownership
  const g = await call('/holds/' + h1.data.holdId);
  check('08 GET hold = same state', g.status === 200 && g.data.holdId === h1.data.holdId && g.data.reservationState === 'awaiting_payment', `${g.status}`);
  check('08 unknown hold -> 404', (await call('/holds/NOPE-' + randomUUID().slice(0, 8))).status === 404, 'expected 404');
  if (args.token2) check('08 another partner cannot read it -> 404', (await call('/holds/' + h1.data.holdId, {token: args.token2})).status === 404, 'expected 404');
  else rec('08 another partner cannot read it', null, 'pass --token2 to test');

  // 6. Release path
  const r1 = await call(`/holds/${h1.data.holdId}/release`, {method: 'POST', key: newKey()});
  check('09 release -> 200 cancelled', r1.status === 200 && r1.data.reservationState === 'cancelled', `${r1.status} ${r1.data?.reservationState}`);
  check('09 release twice -> 200', (await call(`/holds/${h1.data.holdId}/release`, {method: 'POST', key: newKey()})).status === 200, 'expected 200');
  const c0 = await call(`/holds/${h1.data.holdId}/confirm`, {method: 'POST', key: newKey()});
  check('09 confirm after release -> 409 HOLD_RELEASED', c0.status === 409 && c0.data?.code === 'HOLD_RELEASED', `${c0.status} ${c0.data?.code}`);
  const back = (await call('/offers?' + qs)).data.offers.find(o => o.resourceId === offer.resourceId);
  check('09 release returns the stock', !!back && back.remaining >= stockBefore, `before ${stockBefore} after ${back?.remaining}`);

  // 7. Confirm path (mutates the provider: opt-in)
  if (args.confirm) {
    const o2 = (await call('/offers?' + qs)).data.offers[0];
    const h2 = await call('/holds', {method: 'POST', body: {offerId: o2.offerId, externalRef: 'CT-' + randomUUID().slice(0, 12), consent: true, customer}, key: newKey()});
    if (h2.status === 201) {
      const c = await call(`/holds/${h2.data.holdId}/confirm`, {method: 'POST', key: newKey()});
      check('10 confirm -> 200 reserved + voucher.code/note', c.status === 200 && V.hold(c.data) && c.data.reservationState === 'reserved' && !!c.data.voucher?.code && !!c.data.voucher?.note, `${c.status} ${JSON.stringify(c.data)}`);
      check('10 confirm twice -> same answer', (await call(`/holds/${h2.data.holdId}/confirm`, {method: 'POST', key: newKey()})).data?.holdId === h2.data.holdId, 'expected same hold');
      const rr = await call(`/holds/${h2.data.holdId}/release`, {method: 'POST', key: newKey()});
      check('10 release after confirm -> 409 ALREADY_CONFIRMED', rr.status === 409 && rr.data?.code === 'ALREADY_CONFIRMED', `${rr.status} ${rr.data?.code}`);
      // Even a payment-capable provider must support legacy empty confirm without creating a payment.
      if(caps.data.paymentSupported===true&&caps.data.cancelSupported===true)
        await verifyCancellation('/holds/'+encodeURIComponent(h2.data.holdId),h2.data.holdId,null,h2.data.totalPrice,'empty-confirm');
    } else check('10 second hold for the confirm path', false, `${h2.status} ${JSON.stringify(h2.data)}`);
  } else rec('10 confirm path', null, 'pass --confirm on staging to exercise it');
  // 8. Optional paid confirmation and cancellation. Never confirm if not explicitly opted in.
  const pay=caps.data.paymentSupported===true;
  const cancel=caps.data.cancelSupported===true;
  if(!pay)rec('12 simulated payment',null,'capability not advertised');
  if(!cancel)rec('13 cancel',null,'capability not advertised');
  if((pay||cancel)&&!args.confirm){
    if(pay)rec('12 simulated payment',null,'pass --confirm on approved staging');
    if(cancel)rec('13 cancel',null,'pass --confirm on approved staging');
  }
  if((pay||cancel)&&args.confirm){
    if(pay&&caps.data.paymentMode!=='simulated')check('12 advertised simulated mode',false,'paymentSupported requires simulated');
    const offers3=await call('/offers?'+qs);
    const o3=offers3.data?.offers?.find(o=>o.available&&o.remaining>=1);
    if(!o3)throw Error('no available offer for optional checks');
    const parent='CT-'+randomUUID().slice(0,12),ref='PAY-'+parent;
    const h=await call('/holds',{method:'POST',key:newKey(),body:{offerId:o3.offerId,externalRef:parent,consent:true,customer}});
    if(h.status!==201||!V.hold(h.data))throw Error('optional hold creation failed');
    const id=h.data.holdId,route='/holds/'+encodeURIComponent(id);cleanup.push(id);
    const cancelBody={reason:'customer_request',refund:{method:'simulated',reference:ref}};
    if(cancel){
      const rejected=await call(route+'/cancel',{method:'POST',key:newKey(),body:cancelBody});
      check('13 cannot cancel awaiting-payment hold',rejected.status===409&&rejected.data?.code==='CANCEL_NOT_ALLOWED','expected CANCEL_NOT_ALLOWED');
    }
    if(pay){
      const good={payment:{method:'simulated',reference:ref,amount:h.data.totalPrice}};
      check('12 valid payment request shape',V.confirmRequest(good),'bad payment request');
      const wrong=await call(route+'/confirm',{method:'POST',key:newKey(),body:{payment:{...good.payment,amount:h.data.totalPrice===0?1:h.data.totalPrice-1}}});
      const unchanged=await call(route);
      check('12 wrong amount -> 400 INVALID_PAYMENT, unchanged hold',wrong.status===400&&wrong.data?.code==='INVALID_PAYMENT'&&unchanged.status===200&&unchanged.data?.reservationState==='awaiting_payment'&&unchanged.data?.paymentState===h.data.paymentState&&unchanged.data?.totalPrice===h.data.totalPrice&&unchanged.data?.expiresAt===h.data.expiresAt,'payment mismatch mutated hold or wrong error');
      const k=newKey(),paid=await call(route+'/confirm',{method:'POST',key:k,body:good});
      check('12 exact amount -> paid and echoed reference',paid.status===200&&V.hold(paid.data)&&paid.data.reservationState==='reserved'&&paid.data.paymentState==='paid'&&paid.data.payment?.reference===ref&&paid.data.payment?.method==='simulated','paid receipt mismatch');
      const replay=await call(route+'/confirm',{method:'POST',key:k,body:good});
      check('12 payment replay preserves receipt',replay.status===200&&replay.data?.holdId===id&&replay.data?.payment?.reference===ref&&replay.data?.voucher?.code===paid.data?.voucher?.code,'payment replay mismatch');
      const changed=await call(route+'/confirm',{method:'POST',key:k,body:{payment:{...good.payment,reference:ref+'-other'}}});
      check('12 conflicting payment replay rejected',changed.status===409&&changed.data?.code==='IDEMPOTENCY_CONFLICT','expected conflict');
    }else{
      const c=await call(route+'/confirm',{method:'POST',key:newKey()});
      check('13 legacy confirmation before cancellation',c.status===200&&c.data?.reservationState==='reserved','legacy confirm failed');
    }
    if(cancel)await verifyCancellation(route,id,pay?ref:null,h.data.totalPrice,pay?'reserved':'legacy-unpaid');
  }
  } // end mutation checks
} catch (e) { if (!/unusable|^no offer$|^hold failed$/.test(e.message)) rec('crash', false, e.message); }
finally {
  for (const id of cleanup) { try { await call(`/holds/${id}/release`, {method: 'POST', key: newKey()}); } catch { /* best effort */ } }
}
const failed = results.filter(r => r.ok === false).length, skipped = results.filter(r => r.ok === null).length;
console.log(`\n${results.length - failed - skipped} passed, ${failed} failed, ${skipped} skipped against ${base}`);
process.exit(failed ? 1 : 0);
