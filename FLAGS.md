# FLAGS.md — JogjaTrip Contract 0.3
Status: **NO-GO produksi**. Acceptance 7.4/7.5 ditunda atas keputusan pengguna untuk melanjutkan pengembangan; tidak dihitung sebagai PASS. Semua 18 flag eksplisit false pada produksi, preview dan staging kandidat. Riwayat PR 46–54 adalah pengembangan internal. PR #77 (manual polling guard) dan #78 (closed staging refresh) telah merged; deployment staging #47115740577 PASS. Production tetap NO-GO.

| Flag | Default | Syarat aktivasi | Pemilik | Rollback / verifikasi |
|---|---|---|---|---|
| BOOKING_ENABLED | false | PM release, 3 checker produksi read-only, token partner, E1–E6 staging dan seluruh gate; executor produksi harus tersedia dan diuji | Owner JogjaTrip + PM | false, cek health; hentikan order baru |
| PRODUCTION_RELEASE_APPROVED | false | Bukti aktual 24 E2E, 3 independence, 24 jam, checker dan persetujuan owner+PM | Owner + PM | false; health productionReleaseReady=false |
| INTEROP_HOLDS | false | Durable storage, checker, scope dan token | Owner | false; jurnal tidak dihapus |
| INTEROP_PREPARE_ENABLED | false | HOLD gate, selection validation | Owner | false; jangan membuat key pengganti pada transaksi ambigu |
| INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED | false | Prepare, capability pembayaran simulasi | Owner | false; pertahankan ledger |
| INTEROP_STAGING_APPROVED | false | Izin eksplisit staging, inventaris sintetis dan secret khusus staging | Operator + PM | false setelah drain/recovery |
| INTEROP_SIMULATION_EXECUTION_ENABLED | false | Staging approval, pinned origins, simulated payment | Operator | false; selesaikan status yang pending melalui prosedur operator |
| INTEROP_SIMULATION_CUSTOMER_ENABLED | false | Execution, scoped approval HMAC | Operator | false; jangan mengulang checkout |
| PHASE4_DEMO_ENABLED | false | Demo terisolasi tanpa transaksi nyata | Owner | false |
| BOOKING_EVENT_ENABLED | false | Feed scope disetujui, event token terpisah, cursor/backoff diuji | Owner | false; simpan cursor |
| BOOKING_EVENT_POLL_MODE (mode, bukan boolean flag) | manual | `scheduled` hanya setelah manual Worker-origin PASS dan approval window terpisah; nilai kosong/tidak dikenal tidak menjalankan polling | Owner/operator | manual; Cron 2 menit untuk tugas lain tetap ada |
| INTEROP_CONTRACT03_PRICING_ENABLED | false | Harga aktual, consent setiap perubahan, fee/discount 0 | Owner | false setelah drain; jangan membuka legacy bypass |
| INTEROP_CONTRACT03_CHECKOUT_ENABLED | false | Pricing, multi-line dan seluruh skenario staging | Owner | false setelah drain; pertahankan immutable intents |
| INTEROP_CONTRACT03_CANCEL_ENABLED | false | Checkout + approved staging + policy/provider cancel proof | Owner/operator | false setelah pending cancellation ditangani |
| INTEROP_CONTRACT03_RECONCILE_POLL_ENABLED | false | Cancel gate, cron 2 menit, 30 menit, operator escalation | Operator | false; catat pending dan lanjutkan rekonsiliasi manual |
| INTEROP_CONTRACT03_MAINTENANCE_ENABLED | false | Cancel gate, D1 migrations, GET terminal proof, safe lock | Operator | false; jangan curi lock atau ulang CONFIRM |
| SINGLE_SERVICE_BUILDER_ENABLED | false | 7.6 UI regression dan PM rollout | Owner | false; legacy navigation saja, tidak memicu booking |
| INTEROP_LOG_ENABLED | false | 0012 migration, retention, sanitization, audit validation | Owner | false; ekspor dulu, pertahankan log sesuai retensi |
| INTEROP_MONITOR_ENABLED | false | Log gate, 4 unique staff tokens, pinned origins | Owner/staf | false; monitor bukan dependency transaksi |

## Scope, credentials, and migration
Staging Worker `jogjatrip-phase3-staging`, D1 `80b97a6c-12d6-4906-940f-09af6b9aa9a8`. Production Worker `jogjatrip-itinerary`, D1 `7fa5e947-232d-4cb1-b856-4b194fe16a5b`. Preview database terpisah; jangan memakai kredensial produksi.
- Partner: HOTEL_PARTNER_TOKEN, TRANSPORT_PARTNER_TOKEN, WISATA_PARTNER_TOKEN (staging lama), WISATA_NEW_PARTNER_TOKEN (origin resmi produksi).
- Staging approval: INTEROP_SIMULATION_OPERATOR_TOKEN. PAYMENT_MODE=simulated. Jangan salin token operator ke browser.
- Event: BOOKING_EVENT_HOTEL_TOKEN, BOOKING_EVENT_TRANSPORT_TOKEN, BOOKING_EVENT_WISATA_TOKEN, BOOKING_EVENT_OPERATOR_TOKEN.
- Log: INTEROP_LOG_READ_TOKEN (staf lokal), INTEROP_LOG_HOTEL_TOKEN, INTEROP_LOG_TRANSPORT_TOKEN, INTEROP_LOG_WISATA_TOKEN (backend-only). Semua token berbeda, tidak dicantumkan nilainya.
- Migration 0012 interop_log sudah terverifikasi pada D1 staging (13 migrasi) melalui #47115740577. Status migrasi production tidak disimpulkan dari staging; review dan backup sebelum deployment yang disetujui.
- Current execution and cancellation are deliberately pinned to approved staging; setting BOOKING_ENABLED does not implement production executor. Legacy booking paths remain blocked under strict 0.3 pricing. Production remains NO-GO until a reviewed production-safe executor is implemented and tested.

## Rollout (separate approval required)
1. Finalize reviewed commits, verify 0.2/0.3 consumer compatibility in four systems, approvals and additive migration plan. Code deploy all flags off (separate owner permission).
2. Provider owners activate payment/event/cancel only in their approved order; old and new production read-only checkers pass all three. No mutation checker in production. Preserve advertised 0.2 until dual consumers active.
3. Activate event readers in staging and verify actual 24-hour observation (Workers p95 <= 5 min; measure Wisata actual lag). Confirm actual provider policy and log contract.
4. Run actual E1–E6 x 4 (24) + E1 three providers with Trip disabled (3). Each evidence: unique correlationId, timestamp, screenshots, sanitized CSV/log, actual inventory/refund/replay. Never mark fixture or assumed PASS.
5. Provider checkout add-ons activated first under their owners; verify evidence and review independent operation. JogjaTrip last, only after production executor and gates reviewed. Monitor and option B thereafter. Change advertised 0.3 last only with PM/owners.
6. Validate manifest using `node cloudflare/tools/check-contract03-release.mjs` (from repo root), then independently verify evidence links, actual provider deployments, tokens, and approvals. Only owner can set PRODUCTION_RELEASE_APPROVED with PM permission after the reviewed executor and release gate are implemented. The current candidate intentionally cannot report productionReleaseReady=true, even if all configuration prerequisites are present. The separate productionPrerequisitesConfigured health field is configuration-only. No script changes flags or deploys.

## Rollback
Freeze new checkout first (BOOKING_ENABLED=false, preparation and new session gates off). Never delete journal, ledger, cursor, refund keys, or D1. Record pending correlation IDs and drain known transactions with verified provider GET and explicitly authorized operator recovery; do not blindly repeat HOLD/CONFIRM/CANCEL. If cancel/maintenance must be disabled before drain, preserve cases for manual recovery. Then disable feature gates in reverse rollout order, preserving readable order/voucher status as far as possible. Verify health, logs, absence of new mutations and reconciliation backlog. Restore previous known-good Worker version only with owner approval; code rollback is not database rollback. No destructive migration rollback.

Acceptance record is in cloudflare/docs/contract03-release-evidence.json. Deferred development is not production approval.

## 7.9 internal hardening
- Historical 7.9 checkpoint: production checkout executor was absent. Subsequent candidate implementation is documented in docs/PHASE11_PRODUCTION_EXECUTOR_CANDIDATE.md; formal evidence remains PENDING and production release NO-GO. All production partner, event and monitor credentials must be nonempty and pairwise distinct; staging execution flags must remain off. Legacy booking and new production plan preparation are blocked; read-only recovery remains available behind its existing authorization.
- Release evidence checker additionally requires canonical UTC dates and origin-specific correlation IDs. It validates shape only; reviewers must independently inspect actual evidence. CI verifies isolated Worker and D1 configuration plus dry-runs of both candidate Workers, and requires the deferred manifest to remain NO-GO. No activation, deployment, migration or provider calls in this PR.

## Runtime checkpoint — 3 December 2026 (read-only)
Staging version `9942e2d1-383a-4db3-9ab1-8a7c6083bf2a` 100%, 18 boolean flags OFF, scope staging, poll mode manual, Cron */2 unchanged. Five of eight event/log secret names verified: three event readers, operator, local staff; three peer log readers pending encrypted handoff. Values and runtime authorization not verified by binding presence. Provider closure #47123794788 PASS; E1/E6 and subsequent windows still gated. No runtime change by this documentation update.
