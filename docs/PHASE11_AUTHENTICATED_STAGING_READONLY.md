# Fase 11 — authenticated staging read-only preflight

Baseline: staging JogjaTrip `42150095-b4a0-4f78-9f6c-374165e56c96` (PR71 verified), all 18 flags OFF, separate D1. Cloudflare lists no staging Worker secrets at the 1 Dec inspection. Source: [provider handoff](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-JOGJATRIP-HANDOFF.md). No acceptance claim.

## Credential mapping (names only)

| Provider | Pinned staging origin | Worker secret (staging only) | GitHub Actions secret for GET checker |
|---|---|---|---|
| Stay | https://jogjastay-interop-02.jogjawisata.workers.dev | HOTEL_PARTNER_TOKEN | INTEROP_STAGING_HOTEL_TOKEN |
| Trans | https://jogjatrans-interop-02.jogjawisata.workers.dev | TRANSPORT_PARTNER_TOKEN | INTEROP_STAGING_TRANSPORT_TOKEN |
| Wisata | https://jogjawisata-interop-staging.vercel.app | WISATA_PARTNER_TOKEN | INTEROP_STAGING_WISATA_TOKEN |

Provider owners issue distinct, scoped staging tokens for JogjaTrip; deliver via approved secret store/secure one-time sharing, never GitHub comments, source, logs, or chat. A GET-only token is sufficient for this preflight; later transactional authorization requires separate provider approval and credentials with the appropriate scope. Do not reuse production or operator credentials. Request synthetic available resource IDs and permitted date range; existing checker queries 14–16 days in the future (single date for Wisata), quantity 1. If no fixture is available on those dates, report the blocker and agree on fixture dates, do not fabricate results.

## Procedure
1. Owner adds the three Actions secrets in Settings > Secrets and variables > Actions. Install intended staging runtime partner credentials only on Worker jogjatrip-phase3-staging via Settings > Variables and Secrets, type Secret; do not modify production Worker.
2. After this workflow is merged to main, the repository owner manually runs Actions > Phase 3 provider read-only acceptance > Run workflow > main. No automatic run from arbitrary PR head. Historic PR40 condition remains unchanged.
3. The workflow checks presence/distinctness without printing values, runs the existing GET-only checker against pinned staging URLs, and uploads the report when generated. No POST/HOLD/CONFIRM/RELEASE/CANCEL, no redirects, no flag changes. Capabilities and offers are parsed by the existing Contract client. A successful authenticated capabilities response with closed transaction capabilities may be authenticated but NOT transaction-ready. Empty offers are not an authorization failure. Report actual reasons; do not activate gates to make this check green.
4. Check each provider result separately: authenticated, advertised contract, durableStorage, holdTtlMinutes, payment support/mode, offersCount. This is a CI-origin authenticated check, not proof of Worker-origin authenticated access or actual transactions; verify runtime bindings and later Worker-origin read-only flow separately under authorized configuration. Recheck all 18 flags OFF and isolated D1 after secret installation.
5. Only after the shared owners approve exact staging window, inventory, scope, cleanup, and appropriate partner/operator credentials, proceed with actual E1–E6. Real 24+3, 24h observation, and I6 remain separate NO-GO gates.
