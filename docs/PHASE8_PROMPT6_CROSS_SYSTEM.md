# Fase 8 · Penyelarasan Prompt 6 empat sistem

**Sumber:** `Prompt Perbaikan Interoperabilitas untuk Empat Developer (1).md`, Prompt 6, 29 November 2026 (tabel kritik UI/UX dan persyaratan bersama). Audit internal 1 Desember 2026 WIB. Fokus: alur, kata, status, bukti dan konsistensi. Identitas visual tiap provider tetap miliknya.

## Keputusan pelaksanaan
- **JogjaTrip / Itinerary Jogja**: implementasi frontend dalam branch terbatas dari kandidat Contract 0.3, bukan dari `main`. Menu utama tetap **Paket** dan **Susun Sendiri**. Satu Layanan Opsi B adalah prefill `primaryKind` pada builder yang sama; tidak ada checkout/redirect baru.
- **JogjaStay, JogjaTrans, JogjaWisata**: token akses GitHub yang tersedia menunjukkan `push=false` untuk ketiga repository. Audit kode dilakukan secara **read-only**, tanpa perubahan repo atau deployment provider. Handoff di bawah wajib diterapkan oleh developer masing-masing sebelum menyatakan penyelarasan empat sistem selesai.
- **Batas keselamatan**: hanya frontend/teks, CSS, tes, dokumentasi. Tidak mengubah kontrak, server routes, D1, stok/pembayaran frontend, secrets, konfigurasi flag atau deployment. Semua 18 flags transaksi OFF pada staging/produksi, sehingga live checkout belum diuji.

## Standar Prompt 6 yang harus sama di empat sistem
1. Pilih produk utama dengan wilayah/tanggal, lalu dua kartu layanan tambahan dari provider lain **sebelum membayar**. Enam produk awal + `Lihat lainnya`; satu tombol `+ Tambah` atau `Hapus` per item; daftar mengikuti batas baris PM. Data sumber tertulis `Disediakan oleh …`.
2. Stok hanya dari **respon otoritatif** untuk tanggal bersangkutan. Nol terverifikasi berarti `Habis untuk tanggal ini` dan tidak dapat dipilih; tidak ada respons berarti `<provider> sedang tidak bisa dihubungi. Coba lagi`. Status tak diketahui bukan stok habis.
3. Tinjau semua baris dan persetujuan data; **satu total** dan satu pembayaran simulasi. Wajib minta persetujuan perubahan harga berapa pun. Jangan mengarang diskon, biaya layanan, pemindahan dana atau refund.
4. Pita hitung mundur `Pilihanmu ditahan mm:ss` bersumber dari `expiresAt` terverifikasi; ketika habis/UNKNOWN, **periksa status dan pelepasan dulu** sebelum kemungkinan menahan ulang. Tidak ada POST ulang membabi buta.
5. Bukti per produk: penerbit, kode voucher **hanya dari provider terverifikasi**, status reservasi dan pembayaran **dua lencana yang berbeda**, alasan tidak ditagih untuk baris dikeluarkan, refund sesuai angka provider yang telah dibuktikan. Event dari provider yang disimpan melahirkan penanda perubahan di Pesanan Saya, bukan pop-up palsu.
6. Kalimat sederhana, tidak ada jargon backend pada layar pelanggan; ikon garis berlabel, panah keluar hanya untuk situs eksternal; target >=44px, kontras >=4.5:1, `aria-live` sopan, responsif 390px. Pembayaran diberi penanda **(simulasi)**.

## Implementasi JogjaTrip (kandidat ini)
| Temuan Prompt 6 | Penanganan |
| --- | --- |
| Banner global checkout nonaktif di beranda | Sudah dibatasi pada titik tindakan melalui pekerjaan Prompt 6 awal. |
| Menu Satu Layanan sebagai pintu ketiga | Opsi B tetap subpilihan Susun Sendiri dan menggunakan builder serta checkout paket yang sama; instruksi lama yang menyebut menu ketiga dibersihkan. |
| Jargon HOLD dan status jurnal kode mentah | Tombol `Tahan pilihan`, `Perbarui status pesanan`, hasil status dengan peta label yang aman (`JTUXStatus.journal`). |
| Total harga + biaya/diskon Rp0 pada Contract 0.3 | Baris kosong Rp0 tidak ditampilkan; satu total pembayaran simulasi. Mekanisme harga asli tetap dari server. |
| Bukti berantakan, status parsial/refund | Blok bukti masing-masing layanan mencakup reservasi dan pembayaran, voucher terbukti, kebijakan batal dan refund terverifikasi; status parsial mempunyai penjelasan yang tidak menjanjikan pengembalian tanpa jurnal. |
| Stok tidak jelas | Kendaraan hanya dilabeli habis jika `unitsAvailable===0` secara eksplisit pada tanggal/jenis yang sedang dipilih. Kamar dan wisata tetap `Stok belum diperiksa` bila tidak ada bukti stok; tidak mengarang kuota. |
| Bukti mobile 390px belum ada | Chrome fixture menambah viewport 390px, serta CSS kartu bukti, tambahan screenshot dan audit keyboard/ARIA. |

**Batas kandidat JogjaTrip:** Alur transaksi di staging masih operator-gated dengan tindakan aman yang terpisah (tahan, persiapan pembayaran, konfirmasi). UI tidak boleh menyembunyikan perbedaan status atau mengeksekusi tiga mutasi secara membabi buta hanya demi satu tombol. Lengkap lima tahap dengan simulasi expired/price change di empat website masih membutuhkan fixture browser khusus dan partner staging berizin. Ini bukan bukti E2E sungguhan.

## Handoff per pemilik provider, audit source read-only
| Sistem | Kandidat diperiksa | Perbaikan wajib dari Prompt 6 |
| --- | --- | --- |
| JogjaStay | [PR #28](https://github.com/FaridAzis/jogjastay-hotel-service/pull/28); `public/index.html`, `public/app.js` | Dua kartu kendaraan dan wisata **sama-sama terbuka** pada formulir reservasi; kendaraan dalam kartu berlabel kursi/harga/stok tepercaya, bukan dropdown panjang; wisata lebih dari satu item; hilangkan ringkasan dan total ganda; tampilkan hold countdown, bukti per item dan dua status. |
| JogjaTrans | [PR #27](https://github.com/FaridAzis/jogjatrans-service/pull/27); `web/index.html`, `web/v2.html` | Tambahkan hotel dan wisata sebelum pesan kendaraan, hilangkan panah luar dari tautan internal, jadikan pembayaran simulasi utama untuk add-on, pertahankan stok kendaraan yang terverifikasi, hapus petunjuk pemesanan di situs mitra. |
| JogjaWisata | [PR #8](https://github.com/FaridAzis/jogjawisata-service/pull/8); `public/index.html` | Hotel dan kendaraan pada langkah 2 `Lengkapi perjalanan`, jangan tombol `Pesan di` situs mitra, beritahu error provider secara eksplisit, ganti emoji dengan ikon garis+label, bukti terpisah reservasi/pembayaran. |

PR ketiga provider masih draft pada pemeriksaan ini, dan belum dapat ditandai berhasil oleh pengujian JogjaTrip. Beberapa istilah kode yang ditemukan dari audit string adalah petunjuk untuk review, **bukan** bukti kegagalan UI live; pengembang harus menguji route aktif dan flag runtime masing-masing.

## Bukti dan gerbang
- CI wajib: `npm test`, TypeScript check, Wrangler dry-run, audit kontrak tetap NO-GO, script test Prompt 6, pemeriksaan kontras dan token, browser 375/390/768/1024/1440 screenshot, 3 user journeys dengan API fixture read-only, tanpa mutasi provider.
- Screenshot lima langkah checkout, habis, timeout, harga berubah, hold habis dan hasil parsial pada empat sistem: **BELUM LENGKAP**; hasil yang tidak diperiksa harus ditandai DEFERRED.
- **24/24** skenario E1–E6 lintas empat sistem, tiga uji kemandirian dan 24h event lag: **DEFERRED**, menunggu persetujuan staging provider.
- **Fase 8 JogjaTrip** layak di-merge ke branch pengembangan **hanya setelah exact-head CI hijau**. Aktivasi produksi dan merge `main` tetap NO-GO. Acuan: `docs/PM_DECISIONS_2026-11-30.md`, `docs/PROMPT6_JOGJATRIP_UX.md`, `cloudflare/docs/contract03-release-evidence.json`.
