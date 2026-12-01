# Fase 11 — Audit internal JogjaTrip menyeluruh terhadap Prompt Perbaikan Interoperabilitas untuk Empat Developer (1)

Tanggal: 1 Desember 2026. Sumber kriteria: **“Prompt Perbaikan Interoperabilitas untuk Empat Developer (1).md”**, khusus Prompt 1 (kontrak), Prompt 5 (JogjaTrip), Prompt 6 (UI/UX), tabel kritik JogjaTrip dan checklist hasil. Ruang lingkup: `Sapexxx/jogjatrip-itinerary`, tanpa mengubah JogjaStay, JogjaTrans atau JogjaWisata.

## Keputusan desain yang harus diikuti

Dokumen 29 November mengusulkan hanya dua pintu utama: **Paket** dan **Susun Sendiri**, menghapus menu ketiga. Keputusan PM 30 November memilih **Satu Layanan Opsi B**. Penyelesaiannya: tetap hanya dua pintu utama, sementara Satu Layanan menjadi subopsi dalam Susun Sendiri yang dikunci oleh flag `SINGLE_SERVICE_BUILDER_ENABLED` dan membutuhkan checkout/pricing 0.3 aktif. Tidak membuka jalur pemesanan bypass. Pada fitur OFF, subopsi disembunyikan sampai health terverifikasi dan flag aktif; tidak menghapus kemampuan membaca katalog lama secara terpisah.

Kontrak 0.3 PM mengunci biaya layanan dan diskon nol, harga berubah **berapa pun** perlu persetujuan ulang, maksimal sembilan baris total (hotel <=3, kendaraan <=3), PAYMENT simulated, dan tiga penyedia tetap otonom. UI tidak boleh menebak pembayaran, ketersediaan, voucher atau refund.

## Temuan audit dan tindak lanjut berdasarkan alur hulu ke hilir

| Tahap | Acuan Prompt 5/6 | Temuan source (baseline main) | Perbaikan di PR ini | Bukti/yang belum selesai |
|---|---|---|---|---|
| A. Navigasi utama | Dua pintu + Opsi B tidak jadi checkout lain | Hero menuju Susun rencana dan Jelajahi paket; subpilihan `jt-single-options` terlihat walau OFF | Subpilihan disembunyikan fail-closed sampai health menyatakan single-service, strict pricing dan checkout aktif | Static regression dan browser fixture; keputusan PM dipertahankan |
| B. Katalog dan preferensi | Sumber provider, tanggal, wilayah, kuantitas | Builder `package-builder.js` sudah memakai katalog via API, `Disediakan oleh`, filter, 6 awal + Lihat lainnya | Tidak memindahkan logika stok ke frontend | Filter hotel/wisata berdasarkan data otoritatif untuk seluruh skenario nyata belum disertifikasi |
| C. Stok | Beda Habis vs penyedia tak terhubung | `unitsAvailable=0` hanya untuk rental dengan tanggal/jenis yang cocok; hotel/wisata stok tak pasti | Mempertahankan kategori unknown; error tidak dinyatakan Habis | Pemeriksaan race sesungguhnya di provider PENDING |
| D. Penyusunan dan tambahan | Main service lalu dua kartu add-on | Builder mendukung kartu dua provider dan batas baris, Option B; checkout bersama | Opsi B tidak menjadi pintu ketiga publik | Hasil 6 produk dan penghapusan di fixture internal; uji antarsistem belum ada |
| E. Harga dan peninjauan | Per item, satu total, tak ada fee/diskon Contract03 | `packages.js` menampilkan banyak subtotal, diskon lama, dan label teknis quote; `checkout.js` masih menampilkan biaya layanan legacy pada jalur plan | Pakai satu baris **Total pembayaran (simulasi)**, tampilkan diskon legacy hanya bila benar-benar berasal dari harga lama; strict 0.3 menyembunyikan fee/diskon. Harga diperiksa maksimal 5 menit dan belum jadi HOLD | Bukti harga live dari provider belum tersedia; jangan label Harga pasti sebelum HOLD |
| F. Perubahan harga | Rp1 pun meminta persetujuan | Gate ketat sudah berada di backend, review saat harga berubah ada | UI membedakan tinjau dari membayar, tidak membuka bayar lewat pergantian teks | Tes pricing internal 0.3 ada; origin riil PENDING |
| G. HOLD dan masa berlaku | Countdown dari expiresAt otoritatif | `checkout.js` hanya menampilkan countdown jika D1_JOURNAL + expiry sah | Dipertahankan; tidak membuat tombol Tahan ulang tanpa bukti RELEASE atau persetujuan ulang harga | UI countdown dan expiries harus dilihat di screenshot fixture; tidak ada live HOLD |
| H. Pembayaran | Satu pembayaran simulasi, tanpa duit nyata | UI operator staging terpisah dan flags default OFF | Seluruh angka tampil sesuai konteks simulasi dan istilah umum, tidak menambah executor pembayaran di browser | Customer checkout satu aksi yang nyata **BELUM** disertifikasi; production executor 0.3 pending |
| I. Bukti/voucher | Status reservasi dan bayar terpisah setiap baris, voucher penerbit | `order-status.js`, `order-details.js`, `checkout-simulation.js` memisahkan status dan membatasi voucher pada bukti | Pertahankan, tegaskan bukan bukti uang nyata | Receipt tiga provider nyata masih PENDING |
| J. Status parsial/tidak pasti | Jelaskan apa yang berhasil, gagal, dan tak ditagih | Jurnal D1 dan `PARTIAL/UNKNOWN` telah diterapkan; beberapa layar masih mengeluarkan `e.message` backend | Perbaiki teks paket/pesanan agar tidak memperlihatkan error mentah atau menyebut gagal stok tanpa bukti | Perlu user-journey mobile lengkap untuk UNKNOWN/PARTIAL live |
| K. Event dan sinkronisasi | Event 2 menit, cursor persisten, pemberitahuan non-popup | `booking-event-feed.ts`, monitor, hint tersimpan ada; fitur OFF. Status pada Pesanan saya masih berbunyi Sinkronkan status penyedia | Ganti menjadi **Perbarui status pesanan**, jelaskan ketidakpastian dan bukan bukti sudah terkirim | Observasi empat sistem, lag 24 jam dan dua receiver per provider belum ada |
| L. Batal/refund | Refund kebijakan provider dan hasil per baris | Jurnal cancel, GET/reconciliation dan UI bukti sudah menjadi kandidat internal | Tidak menambah refund spekulatif atau mengeksekusi CANCEL | Pembatalan asli lintas layanan pending, tanpa owner approve |
| M. Log/Monitor | Satu correlationId, 4 sumber, staff-only, CSV | `interop-log.ts`, `interop-monitor.ts`, `web/interop-monitor.html` tersedia dengan flags OFF | Tidak membuka log/token di browser publik | Ekspor lintas empat sumber dengan correlationId sama PENDING |
| N. Fitur dan rilis | Semua default OFF, verifikasi CI sebelum produksi | 18 flags OFF di `cloudflare/wrangler.jsonc`, release manifest BLOCKED | Regression memeriksa flags dan 24+3 kasus tetap pending | I6 NO-GO, deploy produksi tidak dibuat |
| O. Aksesibilitas/390 px | Fokus, kontras, target sentuh, aria-live | Source memuat skip link, role timer, aria-live, CSS; fixture lama tersedia | Tambah CI screenshot desktop + mobile 390 px, token/kontras dan tiga browser journey tanpa mutasi | Perlu review manual screenshot dan NVDA/VoiceOver manusia |

## Perubahan yang diusulkan pada PR

- `cloudflare/web/index.html`: sembunyikan subopsi Satu Layanan sampai health + flag, bersihkan copy seperti `Checkout paket`, `Sinkronkan status penyedia`, `source of truth`, penanda review/harga dan pembayaran simulasi.
- `cloudflare/web/cloudflare-status.js`: tampilkan subopsi Opsi B hanya setelah capability + 0.3 pricing/checkout menyatakan aktif; bila health gagal tetap tersembunyi.
- `cloudflare/web/packages.js`: tampilkan rincian per produk dan satu total simulasi, tanpa diskon di strict 0.3; harga belum mengunci stok; tidak tampilkan pesan error backend mentah.
- `cloudflare/web/checkout.js`: label harga simulasi tiap produk; hindari biaya layanan legacy nol pada checkout 0.3; pesan pemulihan bukan jargon jurnal.
- `cloudflare/web/orders.js`: kegagalan pemeriksaan pesan dalam bahasa pengguna, bukan raw error.
- `cloudflare/tests/phase11-internal-prompt56-ux-regression.test.mjs`: regresi copy, flags, harga, label status, ketersediaan; tanpa provider.
- `.github/workflows/phase11-internal-prompt56-ux.yml`: tes statis + syntax, kontras, token, browser screenshot pada 390px, tiga perjalanan read-only synthetic fixture.

## Exit criteria internal, dengan status evidensi

1. Semua tes Node/TypeScript/JogjaTrip dan screenshot browser workflow PR **harus SUCCESS di exact head**. Hasil CI disertakan melalui link GitHub Actions sesudah run, bukan diasumsikan dari PR.
2. Review manusia lima langkah desktop + mobile, produk habis, penyedia offline, harga berubah, countdown kedaluwarsa, hasil parsial, keyboard, pembaca layar: **belum bisa dinyatakan selesai hanya dari tes statis/synthetic**.
3. Backend 0.3 menjaga idempotency, diskon/biaya nol, per-line proof, refunds tidak dikarang; internal Phase 10 telah menguji 24 skenario dengan **mock providers**, bukan acceptance nyata.
4. Real 24 E1–E6 × 4 origin + tiga independence tests: **DEFERRED/PENDING**. Event 24h dan owner approval juga PENDING.
5. Tidak ada kode, flags atau konfigurasi provider yang dimutasi. Tidak ada deployment, migrasi atau transaksi provider.
6. Satu alur pembayaran konsumen riil lintas sistem belum bisa dinyatakan berfungsi saat flags OFF. Penyempurnaan UI tidak sama dengan siap menerima transaksi.

## Urutan aman sesudah koreksi internal

Review PR dan screenshot, luluskan regresi internal, lalu lakukan kesepakatan kesiapan provider dan isolasi data uji. Setelah semua owner menyetujui endpoint/mode uji, lakukan acceptance nyata, kumpulkan correlationId dan bukti log, baru evaluasi gerbang I6. Keputusan menggunakan produksi alih-alih staging memerlukan perubahan formal kontrak/test gate, tidak boleh sekadar menganggap staging PASS.
