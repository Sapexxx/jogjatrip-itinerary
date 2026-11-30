# Keputusan PM 30 November 2026 — acuan implementasi dan acceptance

Sumber: Keputusan PM Contract 0.3.0 dan Aktivasi Interoperabilitas.pdf, 10 halaman. Ringkasan keputusan untuk tim; bukan bukti implementasi/aktivasi. PR #43 disetujui bersyarat. Merge setelah status ditambah, rollout didokumentasikan dan tiga provider menyetujui commit final. Implementasi boleh lanjut di cabang masing-masing, bukan produksi.

## Kebijakan
- Maks 3 baris per jenis add-on pada sistem asal provider. JogjaTrip maks 9 total, hotel <=3, kendaraan <=3, sisanya tiket; >9 pecah checkout. Satu hold per baris; maxQuantity hotel 1.
- Tanpa diskon/biaya, total = jumlah hold, alokasi simulasi 100% ke pemilik. Refund pembatalan sesuai refundAmount provider, reversal sebesar nilai itu; bukan transfer uang. Tampilkan kebijakan batal di kartu dan bukti. Refund penuh atas baris gagal confirm secara pasti setelah bayar.
- Perubahan harga berapa pun perlu consent. Hold utama gagal: hentikan dan jangan sisakan hold. Add-on ditolak sebelum bayar: keluarkan, tampilkan alasan/total baru, consent lanjut tanpa atau batal. Kedaluwarsa: tahan ulang setelah cek harga/stok. Bayar gagal: release semua. Confirm tidak pasti: pending_confirmation, GET tiap 2 menit hingga 30 menit, tanpa key baru. Produk asal gagal dicatat setelah bayar: refund semua dan lepas/batalkan mitra dengan bukti.
- Polling Workers 2 menit; backoff maks 15 menit tanpa cursor advance pada kegagalan. Vercel jadwal tersering diizinkan + buka add-on + sebelum checkout; ukur jeda aktual. HOLD/RELEASE/EXPIRE/CONFIRM/CANCEL/perubahan pembayaran/pemesanan langsung wajib event. Catalogue event P2 di luar 0.3. Event hanya invalidasi, offers pemilik otoritatif.
- Status, ID, log, retensi 90 hari dan staf mengikuti STATUS_VOCABULARY.md dan INTEROP_LOG.md. STATUS_MAPPING.md tiap provider disetujui sebelum schemaVersion 1 diumumkan.
- Wisata resmi https://jogjawisata-service.vercel.app; alamat lama dialihkan atau pemberitahuan pindah. Opsi B JogjaTrip: pintu Hotel/Kendaraan/Wisata mengisi builder, tanpa checkout satuan.
- OpenAPI 3.1, previousDate, receiver_action, batas 1000 dan cursor log_id, --staging-ack disetujui.

## Acceptance per penyedia
Checker baru read-only dan mutasi sandbox lulus untuk semua fitur advertised, checker 0.2 lama tetap lulus (jangan menjalankan mutasi di produksi). Race 30 hold pada unit terakhir tepat satu sukses, termasuk uji persaingan booking langsung vs hold mitra. Setiap transisi event muncul dan diterima dua provider lain; p95 <=5 menit Workers, Wisata ukur aktual. Cancel reserved, refund sesuai policy, replay sama. STATUS_MAPPING.md/FLAGS.md disetujui, UI add-on sebelum bayar, batas baris, satu total, countdown, dua status dan tanpa tautan pemesanan eksternal.

## Matriks acceptance (belum diuji)
Setiap sel harus mempunyai tanggal, correlationId unik, hasil PASS/FAIL, link screenshot dan ekspor log. Jangan mengisi PASS berdasarkan fixture lokal.

| Kasus | Stay | Trans | Wisata | Trip | Bukti |
|---|---|---|---|---|---|
| E1 sukses | pending | pending | pending | pending | Produk utama + dua produk tiap mitra; Trip paket 3 provider; stok sebelum/sesudah, event dua pembaca, voucher per baris, log semua sistem |
| E2 add-on habis saat hold | pending | pending | pending | pending | Baris dikeluarkan, total berubah, tidak ditagih, pemberitahuan |
| E3 harga berubah | pending | pending | pending | pending | Dialog harga lama/baru, berhenti bila ditolak |
| E4 pembayaran gagal | pending | pending | pending | pending | Release semua, stok kembali, event released |
| E5 batal setelah bayar dengan refund parsial | pending | pending | pending | pending | Event cancelled, partially_refunded, reversed sebesar refundAmount |
| E6 provider mati saat checkout | pending | pending | pending | pending | Tidak bisa dihubungi bukan habis, transaksi lain selesai, tidak ada pembayaran ganda |

24 kasus + ulang E1 tiga asal provider ketika JogjaTrip dimatikan di staging (uji kemandirian tambahan). Bukti lama E8/E9 tetap relevan untuk recovery, bukan pengganti matriks ini.

## Urutan aktivasi produksi (belum dijalankan)
1. Deploy kode dengan seluruh flag mati; legacy checker read-only produksi lulus.
2. Keempat konsumen kompatibel 0.2.0 dan 0.3.0.
3. Penyedia nyalakan payment, event, cancel; checker 0.3 read-only produksi.
4. Pembaca event keempat sistem aktif; ukur jeda 24 jam.
5. Checkout add-on di tiga provider aktif bertahap.
6. JogjaTrip terakhir: BOOKING_ENABLED, lalu Interop Monitor dan opsi B.
7. Penyedia baru mengumumkan 0.3.0 setelah langkah 2 terbukti di produksi; urutan PM menempatkan ini di akhir.

Setiap langkah perlu approval pemilik sistem dan PM di FLAGS.md. Rollback matikan flag. Checker mutasi tidak pernah dijalankan di produksi. Satu transaksi uji produksi per sistem asal hanya dengan persetujuan PM tersendiri, tamu UJI-, segera dibatalkan dan dicatat. Tidak ada izin transaksi/deploy produksi dari dokumen ini saja.
