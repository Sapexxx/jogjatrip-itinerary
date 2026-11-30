# Fase 11 · Acceptance provider sebenarnya, tiga uji kemandirian, release gate I6

**Keputusan awal:** Fase 11 dapat mulai pada tingkat **read-only preflight**, tetapi **belum PASS**. Seluruh fitur baru production tetap OFF. Fase 1–10 source sudah merged ke `main` PR #63; jangan merge branch `cloudflare-deploy`, menjalankan `wrangler deploy`, migrasi D1 produksi, atau membuka gerbang I6.

## Langkah 1: acceptance provider sungguhan
**Temuan real (1 Desember 2026):**
- JogjaStay [PR #28](https://github.com/FaridAzis/jogjastay-hotel-service/pull/28) masih draft/unmerged; main `4bb7a5b`.
- JogjaTrans [PR #27](https://github.com/FaridAzis/jogjatrans-service/pull/27) masih draft/unmerged; main `5a1a644`.
- JogjaWisata [PR #8](https://github.com/FaridAzis/jogjawisata-service/pull/8) masih draft/unmerged; main `7fc9b1c`.
- Manifest `cloudflare/docs/contract03-release-evidence.json` masih mencatat provider staging mutations, token, durable storage, owner approval PENDING, dan 24/24 E1–E6 × 4 aplikasi asal DEFERRED. Simulasi Fase 10 (24/24) **tidak boleh** menjadi bukti acceptance riil.

**Pemeriksaan yang sudah bisa dilakukan tanpa izin transaksi:** GitHub Actions `Fase 11 provider GET-only readiness and I6 NO-GO evidence` meminta hanya `GET /api/health` dan `GET /api/v1/interop/capabilities` pada tiga origin staging yang dipin pada Wrangler JogjaTrip. Semua respons disimpan hanya dalam bentuk HTTP status, tanpa body/token. HTTP 200/401/403/404 tidak mengesahkan kontrak, autentikasi, stok maupun checkout. Bila endpoint tak terjangkau, catat UNVERIFIED; jangan klaim provider gagal transaksi.

**Gerbang untuk mulai tes mutasi di provider riil:**
1. Setiap pemilik provider menyetujui **secara eksplisit** staging origin, waktu, akun uji, kontrak final + SHA, token operasi, dan *disposable test inventory*. Kredensial melalui secret store saja, jangan taruh token di issue/PR/artefak.
2. Konfirmasi berkas kontrak 0.2/0.3 termasuk availability→HOLD→CONFIRM→GET→CANCEL/RELEASE, anti-oversell dan idempotency; operasi mutasi tidak dijalankan di production.
3. Siapkan tiga layanan yang dapat berdiri sendiri, aplikasi JogjaTrip staging dengan flags terkontrol sesuai persetujuan dan rollback ke OFF, serta 4 browser/origin aplikasi yang sebenarnya.
4. Eksekusi **E1–E6 dari keempat aplikasi nyata** = 24 uji, masing-masing screenshot, timestamp ISO, correlationId asal `STY|TRN|WIS|TRP`, log setiap provider, stok sebelum-sesudah, receipt simulasi/refund parsial dan log pembayaran. Ulang permintaan POST hanya dengan aturan idempotency.
5. Verifikasi event dipublikasikan ke **dua consumer lain** tanpa pusat DB, event backoff, cursor ganda, TTL, status `PENDING` yang benar, dan konsistensi stock dengan direct booking.
6. Pemilik tiga provider menandatangani **hasil** dan mengirim URL bukti dalam manifest, baru boleh ubah status kasus yang sesuai dari DEFERRED ke PASS.

## Langkah 2: tiga independence tests setelah langkah 1 lulus
Jalankan di **staging provider yang benar-benar hidup** dengan akses ke JogjaTrip **sengaja dinonaktifkan/isolasi** khusus uji, bukan menghentikan production publik:

| ID | Sistem asal yang harus tetap mandiri | Bukti minimal |
|---|---|---|
| `hotel:E1_TRIP_OFF` | JogjaStay booking langsung tetap berhasil | Order, stok, voucher, log dan tidak ada panggilan sukses ke JogjaTrip |
| `transport:E1_TRIP_OFF` | JogjaTrans booking langsung tetap berhasil | Order, stok, voucher, log dan tidak bergantung pada JogjaTrip |
| `wisata:E1_TRIP_OFF` | JogjaWisata booking langsung tetap berhasil | Order, stok, tiket, log, status event independen |

**Tidak ada satupun independence test nyata telah dilaksanakan** karena tes membutuhkan operator provider, inventory staging, dan isolasi JogjaTrip yang terkontrol. Menjalankan fixture/MiniFlare saja tidak cukup. Hasil `PENDING` dipertahankan sampai log/screenshots valid tersedia.

## Langkah 3: release gate I6 setelah langkah 1 dan 2 PASS
Gerbang `cloudflare/tools/check-contract03-release.mjs` mensyaratkan:
- 3 provider: `productionReadonly=PASS`, `stagingMutation=PASS`, `durableStorage=PASS`, partner token aktif, owner approval/evidence URL.
- 4 dual consumers: PASS dengan URL bukti.
- 24 E2E riil dan 3 independence: semuanya PASS, correlationId sah dan unik, screenshot/log URL, timestamp ISO.
- Observasi event minimal **24 jam**, Worker p95 maksimal 5 menit, Wisata jeda aktual tercatat, dan 30 konkurensi unit terakhir dengan direct booking tidak oversell.
- Executor release production sudah diuji/ditinjau, persetujuan PM dan owner, approval I6 Contract 0.2 pendukung (manifest `i6-release-evidence.json` tetap BLOCKED).
- **Semua persetujuan asli** diverifikasi, bukan nilai PASS hasil edit manual. Setelah terpenuhi, persiapkan terpisah migrasi D1 production dengan backup/rollback, staged rollout penyedia dahulu, baru JogjaTrip. Perintah release **tidak** menjadi bagian dari pekerjaan prasyarat ini.

**NO-GO saat ini:** 24 E2E nyata DEFERRED, 3 independence PENDING, 0 bukti token provider, 24h observation PENDING, I6/0.3 BLOCKED, production tidak berubah. CI preflight harus hijau hanya bila laporan dengan jujur menyatakan **NO-GO**, bukan karena acceptance nyata lulus.
