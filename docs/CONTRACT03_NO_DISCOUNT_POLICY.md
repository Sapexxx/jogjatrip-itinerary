# Contract 0.3.0 — kebijakan harga tanpa diskon dan biaya layanan

Tanggal 1 Desember 2026. Sumber: [Keputusan PM 30 November 2026](PM_DECISIONS_2026-11-30.md) dan [Contract 0.3.0](CONTRACT_0.3.0.md).

- Seluruh peninjauan harga baru: template terkurasi, paket rakitan, itinerary, dan Satu Layanan, termasuk saat strict pricing flag OFF: total = jumlah harga layanan. Diskon dan biaya platform selalu nol. Konfigurasi lingkungan diskon/fee lama tidak dapat mengubah kebijakan ini. Layanan tambahan nyata tetap mengikuti harga penyedia; agenda otomatis tidak dikenakan biaya.
- API tetap membawa field kompatibilitas bundleDiscount/appliedDiscount/approvedDiscount, selalu nol untuk penawaran baru. Jurnal menolak intent baru dengan diskon/fee nonnol, tetapi replay dari kunci lama yang identik tetap dapat membaca jumlah historis. Tidak ada perubahan/migrasi D1 dan tidak menghitung ulang harga transaksi yang sudah dicatat.
- Hapus promosi, filter diskon, baris diskon dan biaya dari antarmuka pemesanan baru. Tampilkan nilai historis ketika perlu untuk audit. Template legacy Go dan demo terisolasi juga diselaraskan; harga demo tetap data sintetis, bukan quote provider.
- Pengujian regresi memeriksa flag OFF maupun ON, total per baris, penolakan diskon dan fee baru, replay historis, browser dan Go. Uji CI belum merupakan acceptance provider nyata.
- Semua feature flag transaksi tetap OFF; I6 tetap NO-GO; tidak ada mutasi atau deployment ke provider lain. Tidak membuka checkout produksi. Deployment tampilan/harga hanya setelah CI lulus dan izin rilis UI-only.
