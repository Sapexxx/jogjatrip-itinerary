# Fase 11 — Runbook persiapan acceptance bersama dari JogjaTrip
Tanggal: 3 Desember 2026. Status PREPARATION ONLY / NO-GO untuk mutasi dan rilis. Dokumen ini melengkapi, bukan menggantikan, PHASE11_ACCEPTANCE_COLLECTION.md dan PHASE11_PROVIDER_ACCEPTANCE_I6.md. Tidak ada approval implisit.

## Baseline dan gate masuk
- Main yang diperiksa: 5f069a2a7e6eb5ae727acb29ec9f40c5ba731afc. GET-only aktual [47105451262](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47105451262), artifact 15717573835, 24/24 checks, 3/3 provider. Jangan ulang tanpa perubahan material.
- Provider [47094956393](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47094956393) masih IN_PROGRESS, [47108023012](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47108023012) PENDING pada pemeriksaan. Wajib verifikasi closure PASS, restore 3/3, reader denied 401, flags OFF, serta E1/E6 internal dan bukti enam arah; tidak mengasumsikan hasil mendatang.
- Operator masing-masing mengesahkan exact staging version, binding database terisolasi, akun sintetis, inventory khusus, credential scope, window UTC, owner/PM approval, rollback. Jangan menggunakan stok umum atau production. Tidak ada jadwal yang disetujui melalui dokumen ini.
- JogjaTrip staging: https://jogjatrip-phase3-staging.azzahraghania110.workers.dev; config cloudflare/wrangler.phase3-staging.jsonc, DB jogjatrip-phase3-staging-db. Verifikasi runtime, migration 0004 serta tabel log sesuai versi sebelum activation; source config bukan bukti runtime. Jangan deploy/migrasi/menyetel secret sebelum approval.
- Bekukan manifest BLOCKED, semua 24 kasus DEFERRED, tiga independence PENDING sampai bukti aktual diverifikasi.

## Persiapan offline (operator JogjaTrip)
```powershell
git status
# Jika bersih, dari root repo:
git switch main
git pull --ff-only origin main
Set-Location cloudflare
node --test tests/phase11-acceptance-collection.test.mjs tests/booking-event-feed.test.mjs tests/contract03-monitor.test.mjs tests/phase9-monitor-evidence.test.mjs
node tools/phase11-acceptance-collection.mjs
```
Gunakan dependency lockfile jika instalasi dibutuhkan. Periksa output phase11-acceptance-collection/collection-plan.json dan CSV: 24+3 NOT_RUN; bukan bukti actual. Jangan commit output berisi data uji sensitif. Existing Phase 10 mock rehearsal hanya simulasi.

## Enam skenario browser TRP (eksekusi setelah approval)
Semua pembayaran simulasi dilakukan di aplikasi asal; tanpa handoff pembayaran, fee atau diskon. Gunakan correlationId TRP-<actual code>, suffix -L<n> pada ID baris sesuai kontrak. Jangan membuat ID bukti palsu. Satu kasus aktif per fixture, verifikasi inventaris baru setiap kasus. Provider adalah pemilik stok.
| ID | Langkah uji | Kriteria dan bukti |
|---|---|---|
| TRP:E1 | Pilih hotel, kendaraan, wisata; add-on sesuai matriks yang disepakati; quote, persetujuan total, HOLD, sekali pembayaran simulasi, CONFIRM | Harga dan alokasi per baris = total; voucher tiap penyedia; stok sebelum/sesudah; jurnal dan dua consumer penerima per event; cleanup sesuai kebijakan, bukan menghapus jurnal |
| TRP:E2 | Gunakan fixture add-on opsional yang benar-benar tidak tersedia saat HOLD | NOT_AVAILABLE bukan outage; tampilkan total baru, persetujuan eksplisit sebelum melanjutkan; baris gagal tidak ditagih; sisa valid terkonfirmasi; tidak oversell |
| TRP:E3 | Operator mengubah harga fixture sebesar Rp1 secara terkendali di jendela berizin, setelah quote | Harga lama/baru terlihat; tolak tanpa persetujuan ulang, tidak ada charge; release HOLD yang tidak lagi sah; snapshot dan log |
| TRP:E4 | Pemicu gagal bayar simulasi yang disetujui | Tidak CONFIRM/voucher palsu; RELEASE per HOLD sekali secara idempotent, stok kembali; jurnal dan status tidak dibayar |
| TRP:E5 | Batalkan satu baris pada booking sintetis yang sah | CANCEL dan GET cocok; refund parsial sesuai kebijakan resmi, rental berbayar qualifying 90% jika dikonfirmasi operator; layanan lain tetap terkonfirmasi; replay tidak refund ganda |
| TRP:E6 | Simulasikan respons CONFIRM hilang pada satu peer secara scoped, tanpa mematikan layanan publik | UNKNOWN/PENDING sesuai bukti, GET/reconcile dengan idempotency key sama; jangan ulang POST atau refund spekulatif; recovery dan quiescence terverifikasi |
E6 tidak sekadar stok habis; bila injeksi kegagalan scoped belum tersedia jangan eksekusi. Sesuaikan rincian E1 jumlah baris dengan matriks bersama sebelum approval. Tidak ada tes dijalankan oleh dokumen ini.

## Worker-origin booking sync (jendela terpisah)
1. Selesaikan closure dan koordinasikan akses booking-events baru yang sah untuk Worker staging; dedicated reader berbatas waktu, bukan credential catalog atau transaksi. GitHub Actions secret tidak otomatis menjadi Worker secret. Operator berwenang provision tiga BOOKING_EVENT_HOTEL_TOKEN / TRANSPORT_TOKEN / WISATA_TOKEN sesuai nilai yang disetujui, plus BOOKING_EVENT_OPERATOR_TOKEN berbeda; gunakan secret store, jangan log atau commit. Perubahan secret Worker adalah deployment/config mutation; hanya setelah review dan approval staging.
2. Verifikasi staging DB migration 0004, baseline SELECT counts/cursor per scope/provider pada jt_booking_event_feed dan jt_booking_event_sync, serta stok/order/payment tidak berubah. Catat version dan flag baseline untuk rollback. Tidak reset cursor atau hapus event.
3. Aktivasi BOOKING_EVENT_ENABLED hanya staging sesuai scope; gunakan route operator POST /api/interop/events/sync (mutasi lokal D1, outbound GET only) setelah runtime routes diverifikasi. Pantau GET /api/interop/events/monitor. Scheduler tetap OFF untuk uji manual awal. Buktikan semua provider ok, cursor maju hanya sesudah persistence, replay tidak duplikat, kegagalan/backoff tidak menggeser cursor, quote invalidation bukan perubahan stok langsung. 190 event baseline adalah journal sumber, bukan otomatis 190 event baru di Trip.
4. Sumber mengambil maksimal 50 event per provider per sync, jadi beberapa siklus mungkin diperlukan; berhenti setelah hasMore=false dan cursor cocok snapshot sumber berizin. Bandingkan count/cursor dengan baseline, jangan menuntut delta 190 jika sudah ada event. Uji duplicate/retry/conflict secara aman menggunakan fixture terisolasi. Catat waktu sumber dan penerimaan. Scheduler 2 menit hanya di jendela terpisah dan setelah manual PASS; tinjau cron existing, jangan mengganti cron lain.
5. Catalog-events: dedicated booking reader tidak mengizinkan endpoint catalog; minta kontrak schema, credential terpisah dan izin. Tree/source yang diaudit belum menunjukkan consumer catalog-event mandiri di Trip; audit kebutuhan implementasi sebelum klaim siap, jangan gunakan booking schema untuk catalog. Existing refresh katalog adalah sumber ketersediaan otoritatif. Tidak menciptakan outbox stok JogjaTrip sebagai pemilik inventaris.
6. Setelah window, kembalikan flags dan cron ke baseline, verifikasi health, scope, database dan journal tetap utuh, dan endpoint protected ditolak sesuai konfigurasi. Jangan menjalankan perintah aktivasi production.

## Interop Monitor / bukti staf (scope staging)
- Source cloudflare/src/interop-monitor.ts dan cloudflare/web/interop-monitor.js. Monitor memerlukan INTEROP_LOG_ENABLED, INTEROP_MONITOR_ENABLED dan BOOKING_EVENT_SCOPE staging, serta INTEROP_LOG_READ_TOKEN staf yang terpisah; token peer INTEROP_LOG_HOTEL_TOKEN / TRANSPORT_TOKEN / WISATA_TOKEN untuk GET /api/v1/interop/log dari Worker. Operator provider menyediakan credential log baca yang sah, bukan reuse token booking.
- Setelah approval dan konfigurasi aktual, staf berwenang membuka https://jogjatrip-phase3-staging.azzahraghania110.workers.dev/interop-monitor.html, memasukkan token staf secara privat dan correlationId dari kasus nyata (TRP-/STY-/TRN-/WIS-), lalu baca empat sistem, halaman berikutnya hingga lengkap. Screenshot cakupan sistem, timeline, status HTTP/business, cursor, event dan waktu penerimaan; ekspor CSV jika diizinkan. Token tidak disertakan dalam screenshot/log/CSV. Monitor hanya observasi, bukan bukti pembayaran/stok tunggal. Jika akses staf belum tersedia, minta operator mengambil screenshot atau beri status NOT_RUN.
- Bukti minimal tiap kasus: origin, version SHA, scope, approval URL, timestamp mulai/selesai ISO, correlationId, screenshot UI origin, log provider dan dua consumer, stok before/after, payment/receipt/refund/voucher proof, replay/recovery, cleanup proof, owner verdict. Gunakan collection kit yang ada, tidak menandai PASS otomatis.

## Independence dan I6
Setelah 24 acceptance formal PASS dan izin baru, isolasi akses JogjaTrip staging saja, jalankan E1 provider dari masing-masing origin, bukti tidak bergantung pada Trip; jangan matikan production. Kembalikan isolasi, verifikasi health. Observasi minimum 24 jam dengan scheduler berizin, p95 Worker <=5 menit, lag Wisata aktual, concurrency 30 permintaan unit terakhir sesuai fixture dan tanpa oversell. Owner dan PM review bukti aktual, jangan ubah release manifest hingga valid. I6 NO-GO.

## Handoff provider
Minta satu paket closure, E1–E6 API staging, enam arah outbox/inbox, exact versions, fixture ownership, catalog/log credential scope, approved window, rollback, dan bukti terpisah disposable/API/formal. Kegagalan read-only catalog 47092623085 tidak membuktikan kerusakan implementasi, tetapi 0/6 bukti lengkap. Tidak perlu workflow baru untuk GET booking reader.

## Runtime readiness audit — 3 December 2026 (read-only)
- CI [47111605005](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47111605005) SUCCESS on c0304faf5d231f41dd444e844687c797dc2e62b5, Go and Workers checks PASS. Operator reports offline Antigravity checks and collection template generation complete; local output not independently inspected. No repeat needed without material change.
- Cloudflare API confirms staging Worker `jogjatrip-phase3-staging`, deployment `3feaf524-72ac-482c-bc82-a6ad1fdd5399`, active version `bf69722e-9f98-4592-ac69-1029d1f2c2e3` (100%), D1 `jogjatrip-phase3-staging-db` binding verified. Staging scope, BOOKING_EVENT_ENABLED=false, INTEROP_LOG_ENABLED=false, INTEROP_MONITOR_ENABLED=false and observed transaction enable flags false. Only three existing partner-token secret names visible; no event reader/operator or staff/peer log secrets bound. Do not expose or replace partner tokens.
- D1 SELECT-only aggregate audit: 13 migrations present including 0004, event backoff and 0012 log; jt_booking_event_feed empty, jt_booking_event_sync empty, interop_log count=0. No migration needed for these existing tables; verify schema/version again before approval. No SQL mutation or provider request performed.
- IMPORTANT correction to manual-first plan: an actual Cron Trigger `*/2 * * * *` already exists on JogjaTrip staging. Main scheduled handler calls syncBookingEvents when eventScope enabled. It is not correct to claim the cron itself is OFF. Before any manual-only activation, operator must explicitly agree a safe staging-only scheduler pause or reviewed separate manual gating; assess other scheduled jobs and restore exact baseline. Do not turn on BOOKING_EVENT_ENABLED while assuming no automatic polling. Current event flag OFF prevents event polling by that handler. No cron change performed.
- Next approval package: canonical closure evidence, fresh dedicated booking-event access window, Worker-only authorized secret provisioning (three matching reader values plus distinct operator token), manual-first scheduler plan, closed rollback version and D1 baseline. Staff/log credentials and catalog auth are separate gates. Provider run 47094956393 remained IN_PROGRESS and E1 run 47108023012 PENDING at audit. No activation or release approval inferred.

## Closed staging refresh PASS — 3 December 2026, 20:28 WIB
- [PR #77](https://github.com/Sapexxx/jogjatrip-itinerary/pull/77) 461/461 Worker tests PASS, merged ed1905e3b502538aa758f20c3ea6650a55003155. [PR #78](https://github.com/Sapexxx/jogjatrip-itinerary/pull/78) exact head 32dd600ef4495ec1cb4b659284af75375b9c124d, owner-approved [47115740577](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47115740577) guard and deploy-closed SUCCESS. [Artifact 15724921708](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47115740577/artifacts/15724921708) inspected: before version bf69722e-9f98-4592-ac69-1029d1f2c2e3; after cdfeeb4c-5233-4a4c-96a2-85a8ca049f0d, 18 flags OFF, 13 migrations, all checkout/order/lock/payment/uncertain counts zero, event/sync/log counts zero before and after, partner secret names preserved, cron */2 unchanged, manual poll mode, health and 4 assets PASS. Runtime Cloudflare API independently confirmed active version 100%, mode manual, staging scope, 18 flags OFF, existing three partner secret names only. PR78 merged b03eda33a1f7bbf5998124aa6299a80a895ea9fd.
- Next gate is staged credential preparation. Operator and staff can each generate independent 256-bit values locally in a secure password manager; do not send raw values in chat or commit. Worker booking reader values must match the provider-approved current raw credentials; existing GitHub Actions secrets are write-only and not runtime bindings. Three peer log reader credentials require provider authorization. No credential rotation or repeated GET without material reason.
- Before any Worker secret provisioning, obtain authorization for staging configuration change, verify exact Worker name, active closed version, provider closure and next approved scope. Install only approved secret names through secure operator UI/CLI, preserve existing partner tokens and flags, record version change and audit secret names (not values). Keep BOOKING_EVENT_ENABLED, INTEROP_LOG_ENABLED, INTEROP_MONITOR_ENABLED false until separate runtime test approval. Canonical closure and E1 staging still pending at last check. I6 remains NO-GO; no provisioning/activation performed at this checkpoint.

## Operator and staff bindings installed — 3 December 2026, 20:44 WIB
Cloudflare runtime audit confirms Worker staging version 2970db2a-2a9b-4546-af1d-8c9b5cbfb7c5 (100%), same isolated D1 binding, scope staging, poll mode manual, 18 flags false, existing two-minute Cron. Secret names BOOKING_EVENT_OPERATOR_TOKEN and INTEROP_LOG_READ_TOKEN now present alongside three previous partner tokens. No value retrieval or independent credential-authentication claim. SELECT-only aggregate audit: [
  {
    "event_count": 0,
    "sync_count": 0,
    "log_count": 0,
    "checkouts": 0,
    "orders": 0,
    "payments": 0,
    "active_locks": 0,
    "uncertain_ops": 0
  }
]. Six remaining bindings: three BOOKING_EVENT_* reader tokens and three INTEROP_LOG_* peer tokens. Reuse exact previously validated reader values only with provider confirmation; log tokens need separate authorized scope. Provider closure 47094956393 still IN_PROGRESS, internal E1 47108023012 PENDING. Do not activate any flag or issue live sync. Staging configuration/reader access approval and fresh window required before provisioning and testing remaining bindings. No production or I6 change.
