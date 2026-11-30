# Fase 10 · Acceptance staging: 24 simulasi internal, **bukan** acceptance provider nyata

Dibuat 1 Desember 2026 WIB. **Keputusan:** pengujian internal boleh berjalan agar pengembangan tidak tertunda oleh akses ketiga provider, tetapi **pengujian 24 skenario pada empat sistem asli tetap DEFERRED/NOT RUN**. Tidak ada klaim bahwa JogjaStay, JogjaTrans atau JogjaWisata sudah mengirim respons nyata.

## Status Fase 9 yang dibawa ke Fase 10
Fase 9 dinyatakan **INTERNAL COMPLETE**: [PR #61](https://github.com/Sapexxx/jogjatrip-itinerary/pull/61) sudah merge ke branch internal, [CI 46503612623](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46503612623) 388/388 PASS, [staging run 46504043023](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46504043023) SUCCESS dengan monitor API 404 saat flag OFF. **Status empat-provider live monitor = PENDING**, menunggu izin origin endpoint, token baca log per provider di secret store, serta bukti penerimaan event dari aplikasi nyata. Peristiwa sintetik bukan bukti event diterima penyedia.

## Implementasi pengujian internal 24 kasus
Skrip sumber `cloudflare/tools/phase10-acceptance-rehearsal.mjs` menggunakan **klien interoperabilitas dan pemeriksa persetujuan harga/refund yang sama dengan kode JogjaTrip**, tetapi ketiga endpoint penyedia diganti dengan `mockProvider` memori dan origin `https://<provider>.fixture.invalid`. Fetcher tidak pernah melakukan permintaan jaringan. Tidak ada transaksi ke provider sungguhan, gateway, Cloudflare D1, ataupun pembayaran nyata.

Setiap sistem asal memiliki identitas/korelasi yang unik dan memulai alur 3 provider, tetapi **tidak menjalankan frontend/backend asli tiga sistem asal**. Ini adalah *origin-context rehearsal*, bukan 24 kasus E2E lintas empat aplikasi yang sesungguhnya.

| Skenario PM | Perilaku yang harus dibuktikan di fixture | Ekspektasi pengujian |
| --- | --- | --- |
| E1 — Sukses | Tiga HOLD; satu referensi pembayaran simulasi; tiga CONFIRM; voucher terverifikasi pada respons mock | `CONFIRMED`, 3 voucher, stok 3→2 per provider |
| E2 — Add-on habis | Add-on menerima `NOT_AVAILABLE` pada HOLD; pengguna simulasi menyetujui penghapusan baris, tidak ditagih; dua provider lain dilanjutkan | `CONFIRMED_WITH_OPTIONAL_OMISSION`, 2 voucher, total turun Rp30.000→Rp20.000 |
| E3 — Harga berubah | `assertApprovedPrices` produksi mendeteksi kenaikan Rp1; pengguna menolak; blokir checkout | `PRICE_CONSENT_REQUIRED`, 0 POST mutasi fixture |
| E4 — Bayar gagal | Tiga stok ditahan; pembayaran simulasi gagal; RELEASE ketiganya | `COMPENSATED`, stok kembali 3/3/3, tanpa voucher |
| E5 — Batal setelah bayar | Tiga provider confirm dengan receipt simulasi, satu CANCEL mock dengan refund parsial, GET snapshot dan `verifiedRefundAmount` produksi | `PARTIALLY_REFUNDED`, refund **contoh** Rp4.000 terverifikasi dalam mock, bukan nilai kebijakan provider asli |
| E6 — Provider tak tersedia | Setelah HOLD dan konfirmasi dua penyedia, jawaban CONFIRM ketiga hilang meski mock menerima; GET juga gagal | `PENDING_CONFIRMATION`, tidak mengulang POST, tidak memberi voucher ketiga sebelum terverifikasi |

**Catatan E5:** kemampuan `CANCEL` dan nominal refund di mock adalah **data sintetis khusus latihan**; kode provider asli, policy refund dan bukti ledger lintas sistem belum teruji. **Catatan E6:** pembayaran simulasi bisa tercatat, tetapi hasil provider belum pasti; menahan refund atau klaim voucher sampai ada bukti sah adalah tindakan benar, bukan kegagalan simulasi.

## Matriks E1–E6 × sistem asal
| Sistem asal | E1 | E2 | E3 | E4 | E5 | E6 |
| --- | --- | --- | --- | --- | --- | --- |
| JogjaStay (`STY-`) | Fixture | Fixture | Fixture | Fixture | Fixture | Fixture |
| JogjaTrans (`TRN-`) | Fixture | Fixture | Fixture | Fixture | Fixture | Fixture |
| JogjaWisata (`WIS-`) | Fixture | Fixture | Fixture | Fixture | Fixture | Fixture |
| JogjaTrip (`TRP-`) | Fixture | Fixture | Fixture | Fixture | Fixture | Fixture |

**Jangan mengganti kata Fixture dengan PASS real provider.** Laporan mengandung `SIMULATED_PASS`, `liveProviderMutationCount=0`, `acceptanceProvider=DEFERRED_NOT_RUN`, `productionRelease=NO_GO`. Tidak ada foto, log publik, maupun correlationId provider asli yang diciptakan dari hasil ini.

## Cara menjalankan dan keluaran
Dari folder `cloudflare/`:
```sh
npm ci
node --experimental-strip-types --test tests/phase10-acceptance-24.test.mjs
node --experimental-strip-types tools/phase10-acceptance-rehearsal.mjs
```
File artefak yang diproduksi: `phase10-report/simulation-results.json` dan `phase10-report/simulation-matrix.csv`. CI `Phase 10 24-case internal staging acceptance rehearsal` menjalankan per kasus, memvalidasi manifest asli **BLOCKED** beserta 18 flags OFF, lalu mengunggah artefak sebagai bukti internal. File hasil **tidak mengubah** `cloudflare/docs/contract03-release-evidence.json`.

CI juga dapat melakukan satu GET **hanya** `/api/health` pada staging JogjaTrip untuk memastikan feature flags masih nonaktif. Tidak ada kredensial provider yang digunakan.

## Exit gate dan pekerjaan yang menunggu pemilik sistem
- [ ] Pemilik JogjaStay/Trans/Wisata menandatangani kesiapan staging origin, kontrak 0.2+0.3, token staf, stok habis yang dapat dipakai ulang, kebijakan cancel/refund, dan durable journal.
- [ ] Pengembang tiga provider menjalankan UI/checkout aplikasi masing-masing dan menyelesaikan [handoff Prompt 6](PHASE8_PROMPT6_CROSS_SYSTEM.md).
- [ ] Enam skenario dari **setiap aplikasi asli** dijalankan dengan tanggal, correlationId, log 4 sistem, screenshot, stok sebelum/sesudah, event dua pembaca dan pembayaran simulasi.
- [ ] E1 kemandirian masing-masing penyedia dengan JogjaTrip nonaktif, tiga kasus tambahan; anti-oversell 30 HOLD last unit dan booking langsung; 24h event lag/p95, Wisata jeda aktual.
- [ ] Persetujuan akhir PM dan pemilik; review `FLAGS.md` dan gerbang rilis I6.
- [ ] **Baru sesudah semua ini** boleh membahas aktivasi bertahap Fase 11 pada produksi.

**Status kini:** Fase 9 internal selesai; Fase 10 latihan internal dapat selesai sendiri, sedangkan *Fase 10 acceptance empat provider* tetap **PENDING**, seluruh fitur baru **OFF**, dan **Fase 11 produksi NO-GO**.
