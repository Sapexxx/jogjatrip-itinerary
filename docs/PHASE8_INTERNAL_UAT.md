# Fase 8 (internal) — UAT, demo, dan handoff tanpa aktivasi provider

> **Ruang lingkup:** usulan operasional Fase 8 internal setelah Fase 7.1–7.9, karena roadmap sebelumnya tidak mendefinisikan Fase 8 secara eksplisit. Ini bukan persetujuan PM untuk rilis produksi atau pengganti acceptance tiga provider.

## Keputusan gerbang
- **Fase 7 pengembangan internal:** selesai untuk kandidat, termasuk 7.1–7.9, integrasi, review UI, 371/371 unit/integration dan 8/8 checkout fixture.
- **Staging internal:** SUKSES pada [run 46494369739](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46494369739), tetap seluruh 18 flag OFF; ini adalah smoke/read-only yang sebenarnya, bukan uji transaksi nyata.
- **Tertahan (DEFERRED):** seluruh 24 skenario E1–E6 × empat sistem asal, tiga uji kemandirian, kemampuan provider, token dan persetujuan sandbox, jadwal sinkronisasi 24 jam, dan produksi. Tidak mencatat PASS fiktif untuk menghemat waktu.
- **Fase 8.1–8.4** disusun di bawah sebagai pekerjaan yang bisa diselesaikan oleh tim JogjaTrip secara mandiri.

## Fase 8.1 — Gate keamanan dan kesiapan demo
Jalankan `node cloudflare/tools/phase8-uat-gate.mjs` dari root repo, atau `node tools/phase8-uat-gate.mjs` dari `cloudflare/`. Script memeriksa secara fail-closed konfigurasi production + preview + staging, tepat 18 flag OFF, D1 terpisah, manifest release BLOCKED, 24 kasus DEFERRED, dan tiga kemandirian PENDING. Jika `PHASE8_VERIFY_STAGING=true`, script juga hanya melakukan **GET** pada URL staging JogjaTrip yang dipin; tidak menyentuh satu pun provider, POST, pembayaran atau pesanan.

Output `cloudflare/phase8-report/readiness.json` membedakan `internalFixtureDemoGate=READY` dari `actualProviderAcceptance=DEFERRED_NOT_RUN` dan `productionRelease=NO_GO`.

## Fase 8.2 — Alur presentasi/UAT berbasis fixture
| Demo | Layar / bukti | Kriteria lulus |
|---|---|---|
| D1 — Jelajah dan buat itinerary | [Website staging (read-only)](https://jogjatrip-phase3-staging.azzahraghania110.workers.dev/) dan artefak `phase8-journeys` | Navigasi beranda, penambahan hotel/wisata/transport, detail jadwal, tanpa permintaan mutasi |
| D2 — Paket dengan 3 layanan | Fixture Node/Miniflare `prompt6-checkout-e2e.test.mjs` | 3 HOLD terjurnal, QRIS_SIMULATED, 3 CONFIRM, 3 voucher berlabel provider; tidak ada saldo rupiah nyata |
| D3 — Gagal dan pemulihan | Fixture yang sama | HOLD ditolak → RELEASE, bayar gagal → kompensasi, respons HOLD/CONFIRM hilang → UNKNOWN dan pemeriksaan GET, tidak ada POST ganda atau voucher prematur |
| D4 — Aksesibilitas/responsivitas | Screenshot dan `phase8-visual/report.json` | 375/768/1024/1440 px, focus/keyboard, status, target sentuh, kontras/tokens, tanpa overflow dan runtime error |

**Perbedaan kritis:** D1 adalah staging UI live tetapi transaksi nonaktif. D2/D3 adalah fixture HTTP/UI lokal dengan data sintetis; **jangan tampilkan seolah-olah pembayaran di website staging berhasil ke provider asli**. D4 adalah bukti otomatis, tidak menggantikan pengujian pembaca layar dan perangkat fisik.

## Fase 8.3 — Evidensi yang dikumpulkan CI
Workflow `Phase 8 internal UAT demo evidence` menjalankan:
1. Delapan skenario checkout fixture + lima tes negatif gate keamanan.
2. GET /api/health terhadap **staging JogjaTrip saja**, dengan verifikasi flag OFF; tidak ada GET provider atau secret.
3. Audit kontras, design token, screenshot, aksesibilitas/keyboard, dan tiga itinerary browser fixture.
4. Mengunggah `phase8-safety-and-fixture-evidence` dan `phase8-visual-and-journey-evidence` pada GitHub Actions selama 14 hari.

Workflow tidak punya izin menulis GitHub, tidak memakai secret Cloudflare dan tidak mengeksekusi Wrangler deploy.

## Fase 8.4 — Handoff dan aturan rilis berikutnya
Bukti yang dapat dipakai dalam laporan/slide: tautan PR dan commit, log CI, tangkapan layar, daftar skenario fixture, status staging Worker, daftar fitur ON/OFF, serta matriks tanggung jawab antar-provider.

**Belum boleh dilakukan:** merge ke `main` sebagai rilis, deploy Worker produksi, mengaktifkan `BOOKING_ENABLED` atau flag transaksi lain, mengklaim 24/24 provider PASS, menjalankan checker yang membuat HOLD ke provider, atau memalsukan screenshot/log.

Lanjut ke pengujian interoperabilitas tiga provider **hanya** setelah pemilik tiap sistem memberikan izin terpisah, staging origin/credentials via secret store, fixture stok yang disposable, pemetaan status dan kebijakan refund, serta bukti sistem persisten dan compatible.

Acuan: `docs/PM_DECISIONS_2026-11-30.md`, `docs/CONTRACT03_FINAL_INTERNAL_AUDIT.md`, `docs/PROMPT6_INTERNAL_CHECKOUT_E2E.md`, `cloudflare/docs/contract03-release-evidence.json`.
