# Fase 9 · Observability empat sistem pariwisata (internal)

**Status:** pengembangan dan demonstrasi fixture internal; **BUKAN aktivasi monitor empat provider sungguhan.** Baseline: JogjaTrip Contract 0.3 branch, langkah 7.7 (log) + 7.8 (monitor). Sumber konsep: `docs/INTEROP_LOG.md`.

## Keputusan teknis yang tidak boleh berubah
- Keempat sistem **tetap otonom**, memiliki penyimpanan log **lokal**, bukan database transaksi atau log pusat.
- JogjaTrip menggabungkan tampilan *read-only* melalui `GET /api/v1/interop/monitor?correlationId=...`. Endpoint dibatasi origin staging/production yang dipin, token staf JogjaTrip (bukan token provider), serta tiga token staf provider **berbeda** di backend saja.
- Setiap provider menyiapkan `GET /api/v1/interop/log?correlationId=...&after=...&limit=...` yang mendukung `{logs,nextCursor,hasMore}`, 1000 rekaman per halaman maksimal, dan kontrak field di `json-schema/interop-log-response.schema.json`. Pagination berbasis `log_id`; jangan klaim log utuh dari satu halaman saja.
- `correlationId` awal sistem asal sesuai prefix STY/TRN/WIS/TRP, `externalRef=...-L<n>`, W3C `traceparent`. `receiver_action` menyatakan keputusan nyata, tidak boleh direkayasa. Jangan menebak correlationId dari kemiripan tanggal/produk.
- Hanya status dan angka yang masuk allowlist; **tidak ada** nama, email, telepon, kredensial, token, cookie, payload mentah, URL rahasia, atau data kartu. Retensi log 90 hari.
- Tidak ada pembelian, HOLD, CONFIRM, RELEASE, refund atau rekonsiliasi yang dapat dipicu dari monitor. Tidak boleh membuat scheduler baru yang menghubungi provider tanpa otorisasi.

## Tambahan Fase 9
- Backend mengeluarkan `evidence` **hanya** untuk permintaan empat sistem, termasuk `systemsRead`, `systemsWithLogs`, `rowsRead`, `noMatchingLogs`, `unavailable`, `notConfigured`, `pagesPending`, `observedErrors`, dan `traceContinuity`.
- `coverage='partial'` jika ada provider belum tersambung, gagal dibaca, atau masih ada halaman berikutnya. `coverage='no_matching_logs'` jika semua log berhasil dibaca tetapi tidak ada baris. `coverage='all_pages_read'` berarti **hanya log yang ditelusuri lengkap**, bukan checkout terkonfirmasi.
- `traceContinuity='multiple_traces'` adalah temuan yang perlu diperiksa, bukan kepastian transaksi salah. Perbedaan jam dan urutan event tidak membuktikan kausalitas.
- UI menampilkan cakupan yang jujur, daftar provider tanpa data/belum tersambung, catatan error, serta peringatan tidak ada bukti stok/pembayaran atau E2E acceptance. Pagination lanjutan di browser memperbarui ringkasan tanpa menyimpan token.
- Test dengan Miniflare D1 lokal dan tiga HTTP provider *mock*: semua 4 terbaca; provider 503; tanpa log; masih ada halaman; trace berbeda; token salah, flag OFF, parameter salah; tidak ada POST ke provider. Ini **fixture-only**.

## Gerbang aktivasi nyata, belum terpenuhi
| Gerbang | Kondisi Fase 9 internal | Keputusan |
| --- | --- | --- |
| `INTEROP_LOG_ENABLED`, `INTEROP_MONITOR_ENABLED` | Semua lingkungan cloud harus tetap OFF, hanya fixture lokal boleh ON | NOT ENABLED |
| Token `INTEROP_LOG_READ_TOKEN` staf JogjaTrip | Belum tersedia untuk pengujian nyata; tidak ada hardcode di repo | PENDING |
| `INTEROP_LOG_HOTEL_TOKEN`, `INTEROP_LOG_TRANSPORT_TOKEN`, `INTEROP_LOG_WISATA_TOKEN` | Masing-masing berbeda, diberi pemilik provider secara aman, disimpan sebagai secret Worker JogjaTrip | PENDING |
| Empat endpoint log terotorisasi pada staging provider | Ketiganya harus dikonfirmasi pemilik provider serta schema, cursor, auth, latensi | PENDING |
| Event receiver `receiver_action` dan watermark aktual | Harus cocok dengan inbox provider dan audit per origin | DEFERRED |
| 24 E2E riil, tiga uji kemandirian, observasi lag 24h | Bukan bagian yang dapat dilewati oleh keberhasilan fixture | DEFERRED |
| Pengaktifan produksi | Release gate I6 dan persetujuan PM/pemilik | NO-GO |

**Catatan keamanan:** Bahkan bila pemilik provider sudah siap, kebijakan proyek mewajibkan seluruh fitur baru nonaktif sampai pengujian interoperabilitas selesai. Persetujuan aktivasi monitor terpisah dibutuhkan sebelum mengubah flag. Jangan menampilkan badge hijau “Connected” dari sumber mock.

## Handoff developer
- [JogjaStay PR #28](https://github.com/FaridAzis/jogjastay-hotel-service/pull/28): ekspor log lokal Hotel, catat HOLD/CONFIRM/RELEASE/REFUND dan `receiver_action` event aktual, pagination aman dan token staff read-only terpisah, lakukan smoke GET dengan persetujuan pemilik.
- [JogjaTrans PR #27](https://github.com/FaridAzis/jogjatrans-service/pull/27): ekspor log lokal Transport, termasuk stok kendaraan hanya berdasarkan bukti sumber, concurrency last unit, event status dan timeout, cursor, token unik.
- [JogjaWisata PR #8](https://github.com/FaridAzis/jogjawisata-service/pull/8): ekspor log lokal Wisata, termasuk status bayar simulasi dan voucher terverifikasi, retry event sesuai Vercel actual lag, token read-only.
- Pemilik JogjaTrip boleh mengerjakan repo ini; koneksi GitHub saat audit menunjukkan **`push=false`** di ketiga repo provider. Tidak ada perubahan provider atas nama pemiliknya.

## Pemeriksaan demo internal (tanpa traffic provider)
D1: fixture correlation `TRP-...` pada sistem asal, log lokal ditulis dengan field allowlist, GET query staf berhasil.
D2: tiga HTTP mock provider dengan `correlationId` sama menghasilkan gabungan empat baris; catat bahwa ini hanya contoh.
D3: provider Wisata gagal 503 atau log belum dikonfigurasi; tampilkan `partial` tanpa mengarang keberhasilan, tidak ada retry mutasi.
D4: seluruh sistem terbaca tetapi kosong, atau trace berbeda; tampilkan penjelasan tanpa mengubah status pembayaran.
D5: flag OFF atau token salah menghasilkan 404/403 dan **0 panggilan provider**.

Test: `cd cloudflare && node --experimental-strip-types --test tests/phase9-monitor-evidence.test.mjs tests/contract03-monitor.test.mjs tests/contract03-interop-log.test.mjs`.

**Kondisi final yang benar:** *Phase 9 internal fixture ready* jika CI hijau; *Four-provider live monitor enabled* tetap PENDING hingga owner, PM, kontrak dan release gate terpenuhi. Tidak ada perubahan `main`, produksi, atau aset staf yang mengaktifkan panggilan provider tanpa gate.

## Penetapan status Fase 9 · 1 Desember 2026 WIB

**INTERNAL DEVELOPMENT AND TESTING: COMPLETE.** Kode Fase 9 telah digabungkan melalui [PR #61](https://github.com/Sapexxx/jogjatrip-itinerary/pull/61) ke `feat/contract-03-rollout`. Pemeriksaan lengkap [CI 46503612623](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46503612623) menunjukkan **388/388 PASS**. Pengujian tersasar observability dan GET-only smoke [CI 46504043023](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46504043023) **SUCCESS**, termasuk pemeriksaan monitor endpoint menolak akses `404` karena flag OFF.

**FOUR-SYSTEM LIVE OBSERVABILITY: PENDING**, belum diaktifkan. Endpoint log nyata dan token staf unik dari JogjaStay, JogjaTrans dan JogjaWisata menunggu izin dan konfigurasi aman dari tiap pemilik provider. Tidak ada bukti log lintas sistem real-time, webhook/cursor aktual, atau pengamatan jeda 24 jam. **18/18 flag staging OFF**, `main` dan Worker produksi tidak berubah. Catatan ini bukan *provider acceptance* maupun persetujuan rilis I6.

Lanjutan pengembangan internal: [Fase 10 simulasi 24 skenario](PHASE10_INTERNAL_ACCEPTANCE_24.md). Hasilnya hanya `SIMULATED_PASS`; 24 bukti provider asli pada release manifest tetap `DEFERRED`.
