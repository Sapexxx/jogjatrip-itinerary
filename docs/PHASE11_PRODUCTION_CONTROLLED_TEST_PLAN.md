# Fase 11: 1b-A/B/C/D, 1c, 1d — opsi pengujian produksi terkendali

**Status dokumen:** kandidat untuk review PM dan tiga owner provider, 1 Desember 2026. **Bukan persetujuan untuk mengubah data produksi, men-deploy, membuka feature flag, mengubah bukti atau menghapus syarat staging pada kontrak.** Semua aktivasi produksi dan I6 masih NO-GO.

## Mengapa perlu pengecualian tertulis

Runbook/manifest yang sudah disetujui masih mensyaratkan bukti staging, termasuk checker mutasi dengan `--staging-ack`, 24 acceptance E1–E6, tiga independence test, observasi event 24 jam dan persetujuan empat pemilik sistem. Preferensi baru untuk tidak membuat staging **belum mengganti kontrak resmi**. Jika tim ingin jalur tanpa staging, PM dan *masing-masing* operator JogjaStay, JogjaTrans, JogjaWisata serta JogjaTrip harus menyetujui revisi bukti dan prosedur produksi secara eksplisit. Tidak boleh mengganti nilai `stagingMutation` menjadi PASS berdasarkan tes produksi, menandai tes yang belum terjadi sebagai PASS, atau menyetel flag hanya untuk mengelabui pemeriksa. Gerbang `cloudflare/tools/check-contract03-release.mjs` dan manifest tetap utuh sampai revisi disetujui dan diaudit.

## Matriks eksekusi

| Tahap | Apa yang dilakukan sekarang | Batasan dan bukti berikutnya | Keputusan |
|---|---|---|---|
| 1b-A | Workflow pemeriksaan **hanya GET** pada 7 URL publik produksi, 4 sistem; HTTP status saja, tanpa autentikasi, respons, redirect atau mutasi | Artefak workflow `phase11-production-public-get-not-acceptance`; HTTP 200/401/404 bukan sertifikasi transaksi | Pemeriksaan kode tersedia, hasil runtime tergantung CI |
| 1b-B | Verifikasi sumber Contract 0.2/0.3, status PR provider #28 / #27 / #8, default flags dan dokumen penerimaan | Pemeriksaan 1 Desember 2026 setelah PR #70: ketiga PR provider ready-for-review, CI lulus, belum merged; review COMMENTED bukan approval. Staging Stay dan Wisata memiliki bukti parsial; Trans 5d78180 deployed staging, E2 gagal dan cleanup belum terverifikasi (lihat ledger PM030). | Audit sumber selesai, sertifikasi belum |
| 1b-C | Menetapkan skenario HOLD/CONFIRM/RELEASE/CANCEL/refund simulasi khusus akun/inventaris uji | Tidak ada POST sebelum izin semua provider, identitas database produksi dan dampaknya, data sintetis dikarantina dan rollback diketahui | NOT RUN |
| 1b-D | Menetapkan verifikasi events/stock lintas sistem menggunakan correlationId dan snapshot independen | Membutuhkan hasil transaksi asli pada 1b-C, dua consumer berbeda, log pagination lengkap, direct booking race, dan status bayar terpisah | NOT RUN |
| 1c | Rancangan jalur produksi terbatas pengganti deployment staging | Perlu amendment tertulis untuk mengganti staging, executor 0.3 kandidat PR #70 sudah merged dan deployed dengan flags OFF, tetapi belum acceptance riil, isolasi inventaris serta akun, persetujuan operator, mekanisme emergency stop/recovery | BLOCKED, no deployment |
| 1d | Rancangan final acceptance: E1–E6 × 4 asal, 3 independence test, pengamatan event 24 jam, bukti 30 hold unit terakhir dan p95 Worker | Tidak ada hasil asli yang boleh diberi PASS tanpa data, log, receipt, stock delta, review owner/PM | DEFERRED / NO-GO |

## Syarat minimum jika jalur produksi disetujui

1. **Dokumen perubahan kontrak:** PM + empat owner menandatangani pengecualian staging yang menyebut scope origin, SHA deploy, waktu pengujian, alur, produk dan metode pembuktian yang setara, risiko, rollback, dan batas penggunaan data produksi. Ini tidak otomatis memberi izin pembayaran atau membuka transaksi umum.
2. **Isolasi uji yang benar:** akun sintetis, inventaris atau *tenant* khusus uji yang tidak tersedia bagi pelanggan umum, batas permintaan/kuota, pembayaran simulasi tanpa dana riil, token khusus dengan izin minimum dan jalur audit. Jika inventaris tak dapat diisolasi secara terverifikasi, **jangan lanjut ke mutasi produksi**.
3. **Verifikasi pra-tes:** setiap owner mencatat deployment SHA, binding DB (identitas non-secret), flags, endpoint yang boleh diakses, kemampuan idempotency, status manual emergency stop serta jalur penanganan transaksi UNKNOWN. Pastikan observability merekam dua penerima event dan correlationId konsisten.
4. **Eksekusi terkendali:** mulailah dari satu transaksi sintetis berizin, verifikasi stok sebelum/sesudah dan bukti receipt asli yang disimulasikan; lalu uji seluruh matriks 24 skenario serta tiga independence tests tanpa mematikan JogjaTrip publik atau merusak pesanan umum. Pada status ambigu, hanya lakukan GET/reconciliation, jangan menebak keberhasilan atau mengulang POST tanpa kunci idempotensi yang sah.
5. **Bukti dan persetujuan:** hasil harus memuat waktu ISO, correlationId unik dan terikat origin, screenshot, daftar status per baris, log redacted di semua provider, nilai refund dan replay, dua penerima event, observasi 24 jam, dan verdict oleh owner. Pertahankan traceability snapshot dan jangan mencetak secret/PII.
6. **Rilis tetap terpisah:** setelah acceptance dan desain executor production-safe lulus review, buat proses migrasi/deploy/flag terpisah dengan owner approval. Bila bukti belum lengkap, NO-GO tetap berlaku. Tidak boleh membuat produksi seolah-olah telah diuji dengan mengubah manifest secara manual.

## Pembatasan PR ini

PR hanya menambahkan *script* GET-only, tes negatif keamanan, workflow CI dan dokumen keputusan. Tidak ada panggilan mutasi provider, perubahan provider repository, perubahan kontrak atau release gate, PR provider di-merge, deploy Cloudflare/Vercel, D1/Turso migration, secrets, feature flags, dan tidak ada transaksi uji yang dijalankan.

Untuk audit read-only, `/api/v1/health` lebih sesuai dengan README Hotel/Transport. Untuk Wisata dan JogjaTrip digunakan endpoint health pada konfigurasi/rute produk masing-masing. `/api/v1/interop/capabilities` boleh mengembalikan 401/403/404; catat HTTP status saja dan jangan menganggapnya otomatis gagal bisnis atau lulus kontrak.

## Rekonsiliasi mandiri setelah PR #70

Baseline main `3fbfb63ef212d13468101ab57d5d4ec76ddb9765` telah lulus 443/443 tes pada build Cloudflare, versi produksi `1c2df2cd-f17b-4726-8c43-fdde1d1542ba`, seluruh 18 flag OFF. Bukti GET publik sebelumnya: [46571975474](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46571975474). Untuk review mandiri ini, CI menjalankan tes fixture saja tanpa probe baru ke tiga provider. Alat GET asli tetap tersedia untuk operator yang memiliki izin. Jangan menganggap fixture sebagai observasi jaringan terbaru. Ledger provider [PM030](https://github.com/FaridAzis/jogjatrans-service/blob/ops/stage-contract-02-final/ops/PM030-REAL-ACCEPTANCE-MATRIX.md) melaporkan recovery E2 belum tuntas; jangan buka jendela mutasi baru. 24 acceptance formal dan 3 independence belum lulus; manifest tetap BLOCKED.
