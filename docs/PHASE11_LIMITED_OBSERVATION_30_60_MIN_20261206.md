# Phase 11 — Joint acceptance dan observasi terbatas 30–60 menit (6 Desember 2026)

> Status: **RANCANGAN EKSEKUSI / NOT_RUN**. Dokumen ini **bukan otorisasi** staging mutation, bukan hasil observasi, dan **tidak mengubah** Contract 0.3.0 atau release gate I6.

## Tujuan dan keputusan

Untuk kebutuhan laporan akademik dengan batas waktu, tim boleh mengumpulkan **observasi sinkronisasi selama 30–60 menit** pada staging dengan label `LIMITED_OBSERVATION_30_60_MIN`, **setelah** memperoleh jendela dan izin terpisah dari pemilik keempat sistem dan PM. Ini **tidak menggantikan** bukti stabilitas kontinu **24 jam** yang diwajibkan oleh I6. Tanpa 24h + seluruh 24 acceptance E2E + 3 independence + observability dan sign-off owner, `contract03-release-evidence.json` wajib tetap `BLOCKED`, 24 `DEFERRED`, 3 `PENDING`, dan hasil I6 **NO-GO**. Hasil akademik yang dapat dicantumkan: `TESTED_LIMITED_WINDOW`, `NOT_RUN` atau `BLOCKED` sesuai bukti, tidak pernah `24H_PASS`.

## Bukti baseline yang tidak perlu diulang

- Window A canonical **booking GET-only** sukses, *sudah CLOSED*: [Trip run 47528597803](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/47528597803), artifact 15935794705; [provider closure run 47529138176](https://github.com/FaridAzis/jogjatrans-service/actions/runs/47529138176), artifact 15936039314. STY/TRN/WIS canonical **OFF**, jurnal existing count+upper total 262/262, inventory 3/3, cursor enam arah 6/6 pada checkpoint tersebut. **Jangan buka ulang Window A, memakai TTL/epoch lama atau mengulang checker sukses.**
- [Provider handoff P0](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-P0-HANDOFF-PROVIDER-2026-12-06.md): 18/18 *API internal* dengan bukti berbeda. Tidak sama dengan 18/24 formal origin-browser acceptance. UI fixture dan transaksi staging aktual harus dibedakan.
- [Trip Issue 65](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65) dan [P0 academic register](./PHASE11_P0_ACADEMIC_EVIDENCE_20261205.md) berisi klasifikasi evidence. Tidak ada klaim screenshot monitor staf atau refund TRP aktual.
- Snapshot Cloudflare **read-only** dari 6 Desember 2026: `jogjatrip-phase3-staging` serving version `b6473787-8b47-4d8c-b6b8-65425aacbd47` (100%), 18/18 flags **false**, `BOOKING_EVENT_POLL_MODE=manual`, cron `*/2 * * * *` terpasang, 12 nama secret bound, D1 staging isolated. SELECT-only counts Trip checkout/order/payment/active lock/uncertain/event/sync/log **semuanya 0**, `changed_db=false`, `rows_written=0`. Keberadaan secret tidak membuktikan token masih berlaku.
- Status dokumen ini hanya baseline persiapan. **Belum ada transaksi Tahap I atau observasi baru yang dijalankan di bawah dokumen ini.**

## Gate sebelum SETIAP jendela uji

1. Empat owner + PM memberikan persetujuan terpisah untuk **jenis** tindakan dan **tanggal/jam pasti WIB serta UTC**; sebutkan nama environment, deployed version, scope endpoint/HTTP method, token role, fixture sintetis, start/end/expiry, limit concurrency, status flags awal/akhir, serta operator rollback. Komentar koordinasi bukan approval.
2. Periksa exact active STY/TRN/WIS staging versions, backing storage non-production, konfigurasi harga dan kebijakan refund resmi, kesehatan layanan, stok/ledger/cursor sebelum pengujian. Lock fixture per-case agar tidak berkompetisi dengan pengguna publik.
3. Otorisasi bertahap dan **tidak saling menggantikan**: (a) GET-only provider offers/capabilities/event/log; (b) Worker-origin sync manual `POST /api/interop/events/sync` (**mutasi lokal D1** meskipun outbound GET); (c) bisnis staging HOLD/payment-simulated/CONFIRM/RELEASE/CANCEL/refund; (d) scoped E6 failpoint; (e) independence (isolasi Trip staging); (f) scheduler/monitor dan observasi. Jika satu gate belum disetujui, hanya lakukan bagian terdahulu yang sah.
4. Auth scope tidak boleh tertukar: partner, dedicated booking reader, catalog reader, peer log, staff monitor, simulation operator. Tidak menyalin nilai secret ke Issue/PR, CSV, screenshot, console, atau log. Validasi TTL/role di awal window. Akses yang kadaluarsa adalah **BLOCKED**, bukan bypass.
5. **Manual-first:** `BOOKING_EVENT_POLL_MODE=manual`, `INTEROP_CONTRACT03_MAINTENANCE_ENABLED=false`. Cron setiap dua menit sudah *terpasang* sehingga jangan mengklaim cron OFF; aktifasi scheduled polling hanya setelah manual-first PASS dan izin **terpisah**. Pertahankan production OFF dan D1 terisolasi.
6. Catat rencana stop otomatis dan rollback (restore exact deployment/flags, tidak reset cursor, tidak hapus jurnal, verifikasi stok dan health). Jangan jadikan cleanup sebagai upaya menghilangkan bukti transaksi.

## Rencana Tahap I — Urutan aktual

| Tahap | Aksi | Bukti wajib |
|---|---|---|
| I.1 | GET-only readiness/credentials tiap provider; reuse Window A evidence hanya untuk scope yang identik dan tidak kadaluarsa | Deployed SHA, HTTP/status, timestamp, scope, actual approval |
| I.2 | Manual-first sync event booking; multiple bounded batches hingga `hasMore=false`, replay idempoten, monitor GET; log reader scope terpisah | Source/consumer event IDs, count, cursor monoton, retries, dedupe, source-to-receipt timestamps, sanitized logs |
| I.3 | TRP:E1–E6 dari **form JogjaTrip** | Harga per line+reconsent, three provider holds, satu pembayaran simulasi di Trip, CONFIRM, invoice/voucher, refund, stock after, E6 recovery tanpa double POST |
| I.4 | STY/TRN/WIS:E1–E6 dari masing-masing aplikasi asal | 18 browser/origin scenarios dengan authentic source/version, line-item/ledger/outbox-inbox dan per-case verdict; jangan mempromosikan API-only lama secara otomatis |
| I.5 | 3 independence cases: masing-masing origin E1 tetap berfungsi ketika hanya **akses Trip staging** diisolasi | Scoped isolation, health, transaksi origin, restore, no public outage |
| I.6 | Observasi sinkronisasi **terbatas 30–60 menit** di window yang disetujui | Lihat matriks pengamatan di bawah; status `LIMITED_OBSERVATION_30_60_MIN` saja |
| I.7 | Teardown dan rollback tiap gate | Restore OFF/previous settings, version/DB/secret names, journal/cursor preservation, pre/post screenshot/log |

**TIDAK ADA keharusan seluruh 24+3 kasus selesai dalam satu jam**: 30–60 menit hanya batas **observasi**. Jika waktu tidak cukup, biarkan kasus formal yang tidak dijalankan berstatus `NOT_RUN`/`BLOCKED`.

### Matriks pengamatan 30–60 menit

Pencatat menyiapkan satu CSV/lembar pengamatan dengan kolom:

`observation_id,origin_system,environment,serving_version,approved_window_wib,window_start_utc,window_end_utc,poll_timestamp_utc,provider,event_type,event_id,correlation_id,source_timestamp_utc,consumer_received_timestamp_utc,lag_seconds,source_count,consumer_count,cursor_before,cursor_after,duplicate_detected,error_http_or_code,retry_count,has_more,stock_before,stock_after,rollback_evidence_url,evidence_url,verdict,notes`.

- Rekam baseline **sebelum** window, sampel berkala dan penutupan. Jangan mengisi ID/timestamp atau metric palsu; tautkan workflow/artifact/screenshot yang asli.
- Indikator terbatas: jumlah event sumber dan diterima, p50/p95 lag *bila sampel cukup*, max lag, consumer duplication dan suppression, monotonic cursor, error/retry/recovery, ketidaksesuaian stok, lag aktual Wisata, status restore.
- **Tidak ada event berarti tidak ada cukup data untuk menyimpulkan kestabilan sinkronisasi.** Laporkan `INCONCLUSIVE_ZERO_EVENTS` daripada PASS.
- Catat latensi sesuai periode pengamatan; p95 dari jendela pendek **tidak mengukur** reliabilitas selama 24 jam.
- STOP bila origin/DB/prod salah, satu flag tak disetujui ON, expired auth, duplicate payment/refund, oversell, stale cursor tak aman, E6 tak terisolasi, produksi terpengaruh, atau tidak tersedia operator rollback.

## Bukti akhir dan keputusan Tahap J (dua jalur terpisah)

**J-A — Persetujuan laporan akademik:** PM boleh mengesahkan laporan yang jujur dengan tabel bukti `UNIT/CI`, `API_STAGING`, `GET_ONLY_WINDOW_A`, `UI_FIXTURE`, `E2E_ORIGIN_STAGING`, `INDEPENDENCE`, `LIMITED_OBSERVATION_30_60_MIN`, `NOT_RUN`, `BLOCKED`. Tampilkan jumlah aktual dan waktu, keterbatasan observasi, screenshot staff/real refund jika tersedia saja. Persetujuan ini **bukan** approval rilis.

**J-B — Technical release gate I6:** TETAP `NO-GO` sampai 24 kasus E2E benar-benar PASS, 3 independence PASS, evidence observasi 24 jam terpenuhi, kebijakan finance/refund/scheduler/sync dan seluruh kriteria kontrak terpenuhi, serta PM + owner menandatangani persetujuan release terpisah. **Jangan edit manifest, jalankan workflow deploy production, atau aktifkan flag produksi demi laporan akademik.**

## Titik koordinasi

- [Komentar koordinasi pusat 6 Des](https://github.com/Sapexxx/jogjatrip-itinerary/issues/65#issuecomment-7442711798)
- [JogjaStay readiness request](https://github.com/FaridAzis/jogjastay-hotel-service/pull/28#issuecomment-7442715370)
- [JogjaTrans readiness request](https://github.com/FaridAzis/jogjatrans-service/pull/27#issuecomment-7442715963)
- [JogjaWisata readiness request](https://github.com/FaridAzis/jogjawisata-service/pull/8#issuecomment-7442716684)

**Respons berikut dari provider yang diperlukan:** exact pinned staging version, approved new window with WIB+UTC and expiry, fixture and policy, authentication role validity, read-only and transaction scope signoff, rollback owner and corresponding evidence URLs.