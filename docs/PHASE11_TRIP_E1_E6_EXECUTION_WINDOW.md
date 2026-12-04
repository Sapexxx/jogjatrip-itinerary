# Fase 11 — Handoff eksekusi JogjaTrip origin E1–E6 (staging, belum diotorisasi)

**Diperbarui:** 4 Desember 2026. **Keputusan rilis:** I6 NO-GO. Dokumen ini merupakan checklist operasional/evidence, bukan izin aktivasi, bukti acceptance, atau pengganti `PHASE11_JOINT_ACCEPTANCE_TRIP_RUNBOOK.md`.

## 1. Bukti baseline yang sudah diverifikasi

- Source `main` setelah [merge PR #83](https://github.com/Sapexxx/jogjatrip-itinerary/pull/83): **`091fbc2b8391445b7dcc2c8d7f96171c1fb3c026`**. Workflow closed staging refresh owner-approved [#47365969396](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47365969396) **guard PASS, deploy-closed PASS**; artifact [15857706094](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47365969396/artifacts/15857706094). Health and exact 11 asset hash smoke PASS; source regression 482/482 PASS before merge.
- Cloudflare staging Worker `jogjatrip-phase3-staging`: exact version **`b6473787-8b47-4d8c-b6b8-65425aacbd47`**, active 100% at audit. Previous version `28bc9ad2-7387-403e-abd4-9c183680fc81` recorded for version rollback. Source/deployed configuration checks in owner-approved run passed. This is a staging-only deployment.
- Staging D1 `jogjatrip-phase3-staging-db` ID `80b97a6c-12d6-4906-940f-09af6b9aa9a8`, 13 migrations. SELECT-only audit after refresh: 0 checkout, 0 orders, 0 payments, 0 event feed, 0 event sync, 0 interop logs, 0 active locks, 0 uncertain operations. No D1 writes performed in audit.
- 18/18 feature flags OFF, `BOOKING_EVENT_POLL_MODE=manual`; cron `*/2 * * * *` exists, but the booking event scheduled polling gate checks mode and flag. **Do not claim the cron itself is disabled.**
- 12 required *secret names* present, including `INTEROP_SIMULATION_OPERATOR_TOKEN`. Presence does **not** prove values valid, unexpired, matching or authorized for this transaction window. Never expose secret values.
- Provider internal staging API E1–E6 **18/18 PASS** on [provider ledger commit 7fda455](https://github.com/FaridAzis/jogjatrans-service/commit/7fda455c95761729b8c2d7c53e5fe78bd652d5cb) and [final protected E6 workflow 47354651795](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47354651795). Provider API success is not a replacement for browser-origin formal acceptance or independent network isolation.
- Official Contract 0.3.0 release manifest still **24 E1–E6 DEFERRED**, **3 independence PENDING**, 24h observation PENDING, owner+PM release decision absent: **I6 NO-GO**. Do not rewrite statuses based on mock/disposable/provider API evidence.

## 2. Two separately authorized test windows

**Window A: read-only/preflight.** Approvals specify UTC start/end, participant owners, exact version of four origins, authorized GET scope, synthetic inventory IDs, credential validity and evidence location. May verify health, catalog/capabilities/offers where allowed, baseline D1 and access-denial behavior. Do not make HOLD/CONFIRM/CANCEL requests or change feature flags.

**Window B: transactional staging (E1–E6, separate written approval).** Only after Window A closes satisfactorily and the operator has documented:
- exact Worker and provider versions, original flags, D1 IDs/counts, secret *names*, cron, test fixture IDs, stock before, cancellation and refund policy, approval URLs, UTC boundaries, and named rollback operator;
- protected provider staging HOLD/CONFIRM/RELEASE/CANCEL coverage, supported scoped E6 response-loss hook, inventory isolation, fault cleanup and rollback;
- a flag matrix *reviewed per scenario*. Source requirements include `INTEROP_SIMULATION_EXECUTION_ENABLED`, `INTEROP_STAGING_APPROVED`, `INTEROP_HOLDS`, `INTEROP_PREPARE_ENABLED`, `INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED`; customer/browser route additionally requires `INTEROP_SIMULATION_CUSTOMER_ENABLED`, and Contract 0.3.0/cancellation controls use `INTEROP_CONTRACT03_PRICING_ENABLED`, `INTEROP_CONTRACT03_CHECKOUT_ENABLED`, `INTEROP_CONTRACT03_CANCEL_ENABLED`. **This is dependency documentation, NOT an instruction to toggle them all.** Review exact code and scenario requirements before each activation.
- `BOOKING_ENABLED=false`, `PRODUCTION_RELEASE_APPROVED=false`, `PAYMENT_MODE=simulated`, staging-only exact origins, no production mutation; `INTEROP_CONTRACT03_MAINTENANCE_ENABLED=false` for initial controlled transactions unless independently approved. Scheduled reconcile/event/monitor/log flags require their own per-window authorization.
- customer approval tokens must be operator-issued and never copied into screenshots, chat, issue comments or browser console captures. An operator token is not a substitute for browser/customer approval.

**Stop gate:** If any approval, active deployment version, credential, fixture isolation, refund policy, response-loss mechanism or rollback proof is missing, mark the case BLOCKED/NOT_RUN and do not improvise a workaround.

## 3. JogjaTrip origin cases (six new **actual** browser journeys, all PENDING)

| Case | Operator and browser sequence | Required independent evidence |
| --- | --- | --- |
| **TRP:E1** | Open JogjaTrip staging; choose approved synthetic hotel+transport+wisata and cross-provider add-ons; check quote and explicit consent; HOLD → one simulated payment in JogjaTrip → CONFIRM → vouchers | All line totals sum to captured total; no discount/fee/handoff; provider owned stock before/after; one payment reference; confirmations, line voucher IDs, correlation IDs and event receipts |
| **TRP:E2** | Quote valid basket, make **optional** approved fixture unavailable *at HOLD*, display reduced basket and obtain new user consent before payment | Unavailable add-on not charged, remaining lines confirmed, correct RELEASE/stock, no fabricated outage |
| **TRP:E3** | After quote, approved operator changes one synthetic price by Rp1 | UI old/new price and explicit renewed consent, or rejection with no charge; no silent price change |
| **TRP:E4** | Use provider-approved simulated payment failure fixture | HOLD and RELEASE journal; no CONFIRM/no voucher/no successful charge; stock restored and replay idempotent |
| **TRP:E5** | From a valid synthetic paid basket, cancel **one** eligible line | Provider policy in force; CANCEL/read-back; partial refund correct (eligible paid rental Trans 90%, unpaid 0), unaffected lines confirmed, refund idempotent |
| **TRP:E6** | Apply *scoped* loss of one CONFIRM response to synthetic checkout after the authorized setup | UNKNOWN/PENDING where evidence incomplete; GET-only reconciliation using original idempotency/fence and quiescence evidence; no second payment/POST CONFIRM or speculative refund; scheduler recovery and cleanup verified |

**E6 is not the same as intentionally running a general outage**. Independent network isolation for provider-without-Trip is a different formal gate. Do not disable public service, improvise a fault injection or use production stock.

Recommended order within approved fixtures: E2–E4 first for unpaid cleanup, followed by E1, E5, and E6 in a dedicated scoped fault window. The official matrix stays identified as TRP:E1–E6 regardless of run order.

## 4. Evidence and closure for every case

Collect at minimum: `caseId`, exact origin/provider deployment SHAs, UTC start/end and approval URL, synthetic fixture/owner, fresh correlation ID `TRP-…` and line suffix `-L<n>`, screenshot of quote/consent/checkout and status, authorized source provider stock before/after, provider HOLD/CONFIRM/RELEASE/CANCEL receipts, payment/refund journal, voucher IDs, redacted interop log, event source+consumer receipts, replay/recovery proof, rollback health and reviewed verdict.

- Use `cloudflare/tools/phase11-acceptance-collection.mjs` to generate blank `collection-plan.json`/`collection-plan.csv` with **24+3 NOT_RUN**, then attach true evidence per row externally. Do not copy a blank plan into the official manifest or auto-PASS.
- Interop Monitor staff screenshots require separate staff authorization and active monitor window. If no staff access, leave screenshot as NOT_RUN and ask the named operator to supply the actual screenshot. Never fabricate one.
- Retain canonical journals and cursors. Cleanup owned synthetic stock and restore flags, cron/mode, temporary hooks and all provider runtime versions after each window; do **not** clear D1/journal or reset cursors merely to restore counts.
- After completing each case, have **two parties** review the evidence: originating app operator and provider owner. PM finalizes evidence separately.

## 5. After TRP six cases

1. Reconcile provider 18/18 API results with the **24 real formal browser-origin cases**. Provider API records may support but do not automatically satisfy formal cells.
2. Obtain a **separate** authorization for three `E1_TRIP_OFF` provider independence tests. Isolate only JogjaTrip staging; do not interrupt JogjaTrip production.
3. Run approved 24-hour sync observation; target Worker p95 <= 5 min and report actual Wisata lag separately, not assumed 2 min.
4. Preserve `NO-GO` until Contract 0.3.0 release checker, all actual evidence, owner approvals and I6 decision are independently verified.

## 6. Manual UI for owner/PM (no local IDE needed)

1. **GitHub:** PR #83 and its [closed staging run](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47365969396), confirm guard and deploy-closed both PASS, artifact present.
2. **Cloudflare:** Workers & Pages → `jogjatrip-phase3-staging` → Deployments. Confirm version `b6473787-8b47-4d8c-b6b8-65425aacbd47` (or record an explicitly approved newer version). Settings → Variables and Secrets: 18 flags OFF, secret **names** present. Bindings: D1 staging ID as above. Triggers: cron unchanged.
3. **Provider readiness:** request written exact staging versions, specific E1–E6 fixture IDs, policy proof, scope/fault hooks/cleanup and a UTC window approval; share no raw tokens.
4. **Before any transaction:** record explicit PM+owner authorization *for Window B*, not merely the PR #83 `staging-smoke-approved` label (which authorized only closed code refresh).
5. **Then** begin controlled TRP:E2–E4. Stop and rollback to baseline on unexpected 401/403/5xx, incorrect price, non-idempotent mutation, failed lock release or unforeseen effect on another fixture.

This file records a preparation plan only. No paid simulation, provider call, transaction, flag change or approval is executed by creating it.
