# Prompt 6 — Internal checkout and simulated payment acceptance

**Scope:** JogjaTrip Contract 0.3, isolated synthetic fixture only. This is not a production or three-provider acceptance certificate.

## Safety boundary
- Test clients use **Miniflare D1** and an injected HTTP fetcher that requires exact staging-shaped origins and replaces all provider authentication with local fixture credentials. No external provider calls can escape.
- No real QRIS or payment; `QRIS_SIMULATED` is a test instruction. Provider receipt and voucher are accepted only after trusted CONFIRM evidence is written to D1.
- All 18 feature flags remain OFF on Cloudflare production/preview/staging. The tests may explicitly enable a **local in-memory** staging-shaped environment only.
- No deployment, remote D1 migration, production release, or provider mutations are authorized by this test suite.

## Verified internal sequence
1. Create an immutable checkout from provider-shaped offers with explicit customer consent, approved prices, a secret access token and stable checkout key.
2. HOLD each selected line once. The journal stores an operation intent before the provider-shaped POST. Verify stock and the minimum remaining hold expiry from evidence; a HOLD is not a payment.
3. Create one simulated payment intent with a server-derived immutable amount. The browser cannot submit `paid` or a different amount.
4. After explicit simulated consent, settle the local D1 payment ledger and send CONFIRM once per line. Only a matching **paid** provider response, receipt reference, and voucher can mark a line confirmed.
5. Return the final status from D1; show the provider-issued voucher together with its provider and booking evidence. Never create a voucher in the itinerary layer.

## Failure / recovery matrix

| Internal scenario | Expected result | Forbidden action |
|---|---|---|
| Required HOLD returns definitive NOT_AVAILABLE | Earlier successful holds released; stock restored; checkout compensated | Create payment or voucher |
| HOLD write succeeds but HTTP reply disappears | UNKNOWN journal status and retained lock | Blind HOLD replay, compensating an unverified hold, or payment |
| Simulated payment fails before settling | Release all verified unpaid HOLDs once; no CONFIRM | Double release or pretend payment |
| CONFIRM write succeeds but HTTP reply disappears | Ledger may be paid, order is UNKNOWN, voucher hidden until journal proof | Second CONFIRM or automatic refund |
| Confirm observation after lease expiry | Read-only GET validates matching hold, line reference, price, receipt and voucher; records `CONFIRMED_EVIDENCE` | Treat observation alone as completed order or bypass operator-gated reconciliation |
| Lost browser request but D1 status is fully verified | Resume from exact safe state (NOT_STARTED, fully HELD with safe TTL, or fully CONFIRMED) | Resume from UNKNOWN/IN_FLIGHT/PARTIAL or from near-expiry HOLD |
| Duplicate CONFIRM after success | Return BLOCKED; no additional provider POST or stock mutation | Charge or confirm twice |

The recovered user interface clears the local uncertainty marker **only** after the status response is `D1_JOURNAL`, the active lines and ledger agree, and the phase has safe proof. For unresolved provider mutations, a manual operator reconciliation and safe quiescence confirmation are still required. Observation is proof collection, not authorization for a new remote mutation.

## Automatic test entry points
- `cloudflare/tests/prompt6-checkout-e2e.test.mjs`: three-provider HTTP fixture, success and failure paths, scoped vouchers, read-only observer and UI recovery policy.
- `cloudflare/tests/phase3-package-payment.test.mjs`: operator-scoped approval and 0.2/0.3-compatible staging constraints.
- `cloudflare/tests/interop-saga.test.mjs`: lock fencing, UNKNOWN behavior, price and TTL, payment failure, compensation and retained journal.
- `cloudflare/tests/contract03-line-cancellation.test.mjs`: bounded observation and verified refund/line cancellation.

Commands from `cloudflare/`:

```bash
npm ci
node --experimental-strip-types --test tests/prompt6-checkout-e2e.test.mjs
npm test
npm run typecheck
npx --no-install wrangler deploy --dry-run --config wrangler.phase3-staging.jsonc
```

## Explicit remaining acceptance gates
- The fixture proves a server-driven integration path, **not** a complete production-like one-click browser journey with an external provider.
- Manually check desktop/mobile input focus, screen reader announcements, voucher visibility, expired count-down and cancellation UX against a dedicated isolated browser fixture before claiming full accessible E2E.
- With real partner owners, align Contract 0.3 capabilities, refund policy, event ownership, scoped credentials, isolated inventory and a safe staging test window. Keep secrets out of pull requests.
- Execute and retain the agreed **6 scenarios x 4 originating systems = 24 real staging cases**, plus independent system checks and the 24-hour observation window. A lack of partner readiness must be recorded as DEFERRED/NO-GO rather than PASS.
- Do not merge to `main`, enable transaction flags, or declare external interoperability acceptance from these internal tests.
