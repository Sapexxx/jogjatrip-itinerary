# Fase 11 JogjaTrip — Window A: GET-only Positive Authentication dan Credential Scope

**Tanggal persiapan:** 4 Desember 2026. **Status:** source/workflow preparation, **NOT APPROVED / NOT RUN**. Tidak ada izin transaksi atau rilis dari dokumen ini.

## 1. Bukti dan baseline

- Provider [komentar PM030 I.2](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-7416500124): [run 47369277177](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47369277177), artifact 15858796386, **32/32 PASS** public GET dan negative-auth. JogjaTrip health **GET /api/health**; ketiga provider **GET /api/v1/health**. Ini bukan positive-auth.
- Provider [usulan Window A dan temuan scope](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-7416576055) belum merupakan persetujuan. Usulan **Sabtu 5 Desember 2026 07:00–08:00 UTC / 14:00–15:00 WIB**.
- Ketiga provider internal **18/18 PASS API**, closed staging **3/3 PASS**. Bukan acceptance browser formal empat origin. Release I6 **NO-GO**, 24 formal masih DEFERRED dan 3 independence PENDING.
- JogjaTrip [PR #83 owner-approved closed staging](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47365969396) SUCCESS, Worker `jogjatrip-phase3-staging` version `b6473787-8b47-4d8c-b6b8-65425aacbd47`, 100%, 18 flags OFF, `BOOKING_EVENT_POLL_MODE=manual`, isolated D1 `80b97a6c-12d6-4906-940f-09af6b9aa9a8`. Current read-only audit: checkout/order/payment/event feed/event sync/log = 0. Twelve *named* secrets present, **not** verified raw values.

## 2. Temuan scope, keputusan pengujian dan batas bukti

| Credential | Rute sasaran | Keputusan |
| --- | --- | --- |
| `INTEROP_STAGING_HOTEL_TOKEN`, `INTEROP_STAGING_TRANSPORT_TOKEN`, `INTEROP_STAGING_WISATA_TOKEN` (GitHub Actions, bukan otomatis Worker) | Masing-masing `GET /api/v1/interop/capabilities` dan `GET /api/v1/interop/offers` | Mode `partner`, **hanya** setelah provider menandatangani bahwa GET offers untuk fixture yang dipilih tidak mengubah data/expired holds serta token masih valid |
| `BOOKING_EVENT_HOTEL_TOKEN`, `BOOKING_EVENT_TRANSPORT_TOKEN`, `BOOKING_EVENT_WISATA_TOKEN` (dedicated itinerary) | `GET /api/v1/interop/booking-events`; negative cross-scope ke capabilities | Mode `booking`, **hanya** setelah provider mengizinkan reader untuk exact window dan canonical sample; token ini **bukan** credential catalog |
| `BOOKING_EVENT_FEED_KEYS` pada masing-masing provider | `catalog-events` juga memakai mekanisme yang sama pada source provider | **EXCLUDED** dari Window A awal sampai owner+PM memutuskan scope credential katalog secara tertulis. Jangan berasumsi booking reader memiliki akses ke katalog |
| `INTEROP_LOG_*_TOKEN` / `INTEROP_LOG_READ_TOKEN` | GET log | **PENDING** otorisasi scope log terpisah; bukan bagian dari dispatcher awal |
| `INTEROP_SIMULATION_OPERATOR_TOKEN` | POST simulation | **DILARANG** digunakan pada Window A; Window B memerlukan approval sendiri |

**Perhatian:** `GET offers` dapat memiliki efek samping tergantung implementasi provider, contohnya expired-HOLD housekeeping. Mode partner dikunci ke review eksplisit `PROVIDER_OFFERS_GET_NO_WRITE_REVIEWED`, bukti audit source dan fixture harus ada pada komentar approval provider. Jika tidak jelas, **jalankan hanya mode booking yang disetujui** atau tandai partner BLOCKED, bukan memaksakan GET.

**Cakupan empat sistem:** runner berasal dari GitHub Actions JogjaTrip sebagai *CI consumer*, menuju tiga provider staging. Pada saat yang sama sistem JogjaTrip diperiksa melalui Cloudflare Worker metadata + D1 read-only sebelum/sesudah. Ini **bukan** pembuktian panggilan *Worker-origin JogjaTrip* ke provider; itu jendela sinkronisasi/event yang lebih lanjut dan berpotensi menulis D1.

## 3. Persetujuan yang harus tercatat SEBELUM authenticated GET

1. Owner provider atau delegasi tertulis untuk STY/TRN/WIS: exact active deployments, host, tiga credential scope dan masa berlaku, penyimpanan di GitHub Actions, jendela UTC, batas fixture/cursor, bukti GET safe atau larangan offers, rollback, URL komentar persetujuan.
2. Owner JogjaTrip `Sapexxx`: exact staging Worker/D1, akses Actions secrets **yang cocok dengan provider** (keberadaan nama ≠ kredensial valid), operator, hasil cek baseline dan URL komentar approval yang spesifik.
3. PM: setuju scope `booking` atau `partner`, waktu UTC, keputusan catalog-events EXCLUDED, tidak ada HOLD/CONFIRM/RELEASE/CANCEL/checkout/refund/sync/deployment/flag/cron change; URL komentar.
4. Hanya owner GitHub repository dispatch workflow di `main`; jangan menjalankan di PR, branch lain, atau di luar waktu. Workflow memverifikasi format/link approval **tetapi tidak dapat menggantikan pemeriksaan identitas penandatangan dan substansi approval oleh manusia**.
5. Jangan unggah secret, snapshot event payload berisi informasi sensitif, atau token ke komentar, screenshot, shell argument, dan artefak. Nilai Actions secret tidak bisa dibaca balik; operator memverifikasi melalui vault privat.

## 4. Cara menjalankan saat semua approval sudah lengkap

Workflow: [`Phase 11 Window A owner-scoped positive-auth GET (NO-GO)`](../.github/workflows/phase11-window-a-positive-auth.yml).

1. Buka **GitHub → Sapexxx/jogjatrip-itinerary → Actions**. Pastikan workflow ada di default branch `main` **setelah PR disetujui dan merge**; sebelum itu PR hanya menjalankan test offline.
2. Klik workflow, **Run workflow**, branch **main**. Akun penekan tombol harus sama dengan GitHub repository owner.
3. Masukkan `owner_ack=APPROVED_WINDOW_A_GET_ONLY`; `scope=booking` untuk reader terpisah atau `scope=partner` untuk capabilities/offers yang sudah diaudit bebas write-on-read. Jangan jalankan dua mode tanpa approval yang mencakup keduanya.
4. Isi `window_start_utc` / `window_end_utc` dari UTC ISO **yang disahkan**; maksimum 60 menit, harus berada di dalam jendela ketika eksekusi mulai dengan sisa minimal 9 menit.
5. Isi `provider_approval_url`, `trip_approval_url`, `pm_approval_url` dengan tautan **langsung ke komentar GitHub** masing-masing yang menyatakan persetujuan, bukan tautan proposal.
6. Jika `booking`, isi `read_review=BOOKING_READER_ONLY`; jangan isi tanggal fixture. Jika `partner`, isi `read_review=PROVIDER_OFFERS_GET_NO_WRITE_REVIEWED` dan `fixture_start_date` / `fixture_end_date` yang benar-benar sudah disetujui (tanggal mendatang). Tanpa audit GET offers, jangan pilih mode partner.
7. Amati job `live-get`. Job memeriksa persetujuan/UTC, mengambil baseline metadata, menjalankan **hanya** pemeriksa yang sesuai mode, lalu memverifikasi tidak ada perubahan versi Worker, secret names, cron, semua table counts D1, cursor, dan event/log. Report artefak hanya ringkasan status, tanpa nilai token dan payload.
8. Simpan artefak `phase11-window-a-scoped-get-only-evidence`. **Jangan** menandai PASS jika salah satu provider 401/403, tidak ada sampel canonical, scope negatif salah, baseline berubah, atau approval tidak sah.

Perhatikan: runner `partner` memakai pemeriksa bawaan `cloudflare/tools/check-phase3-provider-readonly.mjs` yang mensyaratkan format `jtr_ro_...` dari kredensial staging lama. Jika token yang berlaku sudah berbeda/expired, **laporkan BLOCKED** ke provider; jangan mengganti regex atau memutar ulang token tanpa kesepakatan. Runner `booking` memakai `phase11-event-reader-check.mjs --live` yang menguji token itinerary sendiri, paging, replay, schema, dan penolakan penggunaan reader pada capabilities.

## 5. Apa yang TIDAK dilakukan oleh workflow

- Tidak memanggil `catalog-events` atau `interop-log` tanpa scope/credential yang disetujui.
- Tidak menjalankan `POST`, HOLD, CONFIRM, RELEASE, CANCEL, payment atau refund.
- Tidak mengaktifkan booking event polling, Worker sync, monitor, feature flags maupun cron.
- Tidak membuat fixture baru, menulis atau menghapus D1/Turso/provider inventory/journal.
- Tidak membuktikan 24 formal origin cases, tiga independence test, observasi 24 jam atau GO I6.

## 6. Setelah Window A

- **Jika positive-auth/negative-scope serta D1 invariants PASS:** owner/PM menandatangani evidence, memutuskan scope catalog/log secara terpisah, lalu koordinasi fresh fixture dan *Window B* E1–E6 JogjaTrip. Jangan langsung membuka flag transaksi.
- **Jika credential expired/401:** periksa provider-provided role/expiry via vault, lakukan provisioning yang disetujui jika perlu, dan minta window ulang; jangan paparkan token.
- **Jika offers berisiko write-on-read:** audit source/middleware lebih dahulu dan pilih GET capabilities-only dalam workflow terpisah jika benar-benar diperlukan; jangan membuat laporan palsu bahwa semua positive-auth telah lulus.
- **Jika D1 baseline berubah:** hentikan dan audit perubahan sebelum rerun; pertahankan canonical events/journal/cursor (tidak reset).

**Status dokumen saat dibuat:** usulan window 5 Des 2026 07:00–08:00 UTC belum diterima secara tertulis oleh seluruh owner dan PM. Tidak ada live authenticated GET, perubahan Worker, provider, secret atau release evidence pada tahap authoring dokumen ini.


## JogjaTrip local approval hardening (5 December 2026)
- A fresh owner-dispatched run from main is required (`GITHUB_RUN_ATTEMPT=1`, original and triggering actor both repository owner). Re-run jobs are intentionally rejected.
- Provide three distinct direct approval comment URLs on JogjaTrip Issue #65. Reusing a comment across roles, linking another thread or repository, and nonstandard URL ports are rejected offline. This validates URL structure and distinctness only, NOT comment authorship, content, current provider runtime or actual authorization; the operator must still verify those independently.
- No provider endpoints, tokens, runtime configuration, release manifest or deployment changed by this hardening. Window A stays blocked until fresh actual approvals and provider readiness. No approval is implied by this PR.
