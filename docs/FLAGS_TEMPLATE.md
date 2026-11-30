# FLAGS.md — templat untuk tiap repo

| Flag (nama aktual repo) | Default | Syarat menyala | Pemilik aktivasi | Cara mematikan / verifikasi |
|---|---|---|---|---|
| BOOKING_ENABLED (contoh JogjaTrip) | false | checker versi disepakati, token terpasang, staging tiga penyedia lulus, persetujuan release | owner deployment + PM | set false; cek health dan tidak ada transaksi baru |
| INTEROP_HOLDS / INTEROP_PREPARE_ENABLED | false | storage durabel, checker, sandbox disetujui, token | owner deployment | set false; jangan menghapus jurnal/hold aktif |
| BOOKING_EVENT_ENABLED | false | semua feed scope terkait lulus; token pembaca terpisah; inbox/cursor/backoff diuji | owner deployment | set false; pertahankan cursor |
| Flag pembayaran/cancel/add-on/menu baru | false | capability, policy, tes staging dan keputusan PM yang relevan | owner repo | set false; verifikasi capability tidak diumumkan |

Isi semua flag aktual, nama variabel secret (tanpa nilai), scope staging/produksi, dependency, risiko rollback dan cara rekonsiliasi pesanan berjalan. Default off, fail closed. Checklist produksi read-only tidak menggantikan pengujian mutasi staging. Template bukan perubahan konfigurasi; tidak mengizinkan aktivasi.
