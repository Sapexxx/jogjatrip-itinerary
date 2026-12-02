# Phase 11 — authenticated staging GET-only (2 Dec 2026)

Source: [PM030-JOGJATRIP-READONLY-PREPARATION](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-JOGJATRIP-READONLY-PREPARATION.md).
Stay/Trans/Wisata new GET-only candidates f0d4589/a2fd970/a8b9569 require exact CI, protected deployment and digest/expiry setup. E1 Trans actual proof 46808089945 restored; not full shared acceptance. No transaction or production credential for this phase.

| Provider | Staging origin | Worker secret | Actions secret | Digest variable (provider side) |
|---|---|---|---|---|
| Stay | https://jogjastay-interop-02.jogjawisata.workers.dev | HOTEL_PARTNER_TOKEN | INTEROP_STAGING_HOTEL_TOKEN | TRIP_STAY_SHA256 |
| Trans | https://jogjatrans-interop-02.jogjawisata.workers.dev | TRANSPORT_PARTNER_TOKEN | INTEROP_STAGING_TRANSPORT_TOKEN | TRIP_TRANS_SHA256 |
| Wisata | https://jogjawisata-interop-staging.vercel.app | WISATA_PARTNER_TOKEN | INTEROP_STAGING_WISATA_TOKEN | TRIP_WISATA_SHA256 |

## Owner provisioning (after review/merge)
Use local authenticated GitHub CLI (gh) and Wrangler, reviewed main only. Confirm staging remains closed and separate. From cloudflare/, run npm ci then:
`node tools/install-phase11-readonly-secrets.mjs --install`
The script generates 36 cryptographically random bytes per provider, jtr_ro_ + 48 base64url characters, hashes the full token, submits the same raw value via stdin directly to the two intended secret stores, suppresses raw CLI output, refuses preexisting target secrets, checks names, prints fingerprints only. No automatic overwrite/delete or production configuration. A partial install requires manual owner review/explicit rotation of affected pairs before rerun; retain already printed fingerprints, never reuse a missing raw token or fabricate a digest. Alternatively use approved local password manager and install identical raw value in both stores, compute full SHA-256 locally. Do not put raw values in source, chat or artifacts. Wrangler secret updates may create a new staging version: verify all 18 flags OFF and isolated DB afterward, before sending fingerprints. Provider operators set TRIP_STAGING_READONLY_SHA256 and TRIP_STAGING_READONLY_EXPIRES_AT in isolated staging with agreed window within 24h of use. No token works until exact candidate + digest + expiry verified.

## Testing
After provider approval and deployment, repository owner runs Actions > Phase 3 provider read-only acceptance > Run workflow > main. Optional agreed fixture dates; default +14/+16 days (Wisata single day). Historical 2027-04-16–18 is suggested only after current availability is confirmed. Scope exact pinned origins, capabilities/offers GET, no redirect or body. Authenticated HTTP and parsed response success is independent from offers availability and advertised payment flags. Empty offers: read-only PASS but fixture not ready. Closed payment false/none is expected; never turn on flags for this test. Always transactionReadiness NOT_TESTED, no live mutation, I6 NO_GO. Report counts, status and capabilities only; do not export signed offer IDs or bearer. CI-origin proof is not Worker-origin proof. Separate event/transaction tokens, coordinated staging window, real 24+3, 24h observation and approvals remain mandatory. No live mutation probe using GET-only token; local provider scope regressions instead.
