# Contract 0.3.0 — DRAF review empat developer

Acuan: Prompt 1 PM, 29 November 2026. Branch contract/0.3.0, satu PR. Tidak boleh merge sebelum JogjaStay, JogjaTrans, JogjaWisata menyetujui commit final. Tidak ada perubahan aplikasi/deployment.

## Kompatibilitas
Enam operasi 0.2 tetap sama. Capabilities menerima 0.2.0/0.3.0 pada checker baru; flag baru opsional dan default tidak didukung. Klien 0.2 yang strict (termasuk JogjaTrip saat ini) belum bisa menerima contract=0.3.0. Jangan mengubah versi yang diumumkan ke klien lama sebelum semua consumer mendukungnya; sepakati mekanisme version negotiation/rollout. Tidak ada versi yang diaktifkan dalam PR ini.
Berkas yang diganti diarsipkan di contracts/0.2.0; manifest ZIP asli tetap utuh. OpenAPI 3.1 diusulkan karena kontrak lama sudah memakai const, if/then, dan union type dari JSON Schema. Review kompatibilitas generator sebelum adopsi.

## Pembayaran
Diambil dari kontrak JogjaWisata main (ConfirmRequest dan payment receipt dengan paidAt). Body confirm opsional; payment hanya bila paymentSupported true dan paymentMode simulated. method simulated, reference 1–64 [A-Za-z0-9_-], amount integer IDR sama dengan totalPrice hold. Salah nominal 400 INVALID_PAYMENT, hold tidak berubah. Satu reference pesanan, setiap baris amount sendiri. Replay sama key+body hasil sama, beda body 409 IDEMPOTENCY_CONFLICT. GET hold untuk rekonsiliasi respons hilang. Tanpa payment, perilaku lama tetap; reserved bukan bukti paid. Diskon/biaya/settlement menunggu keputusan bersama.

## Event
GET /api/v1/interop/booking-events?after=0&limit=50, limit 1..100. Bearer terpisah per pembaca. Page events, nextCursor, hasMore. eventId = provider:sequence; sequence naik (tidak wajib berurutan tanpa gap), after eksklusif, nextCursor = sequence terakhir atau after bila kosong; hasMore tidak boleh true jika kosong. schemaVersion "1", timestamp ISO UTC milidetik. Tidak ada PII. Field status menggunakan usulan pemetaan reservationState, lihat STATUS_VOCABULARY. Bentuk diperiksa langsung dari tiga cabang feat/booking-event-feed: [JogjaStay src/booking-events.mjs](https://github.com/FaridAzis/jogjastay-hotel-service/blob/feat/booking-event-feed/src/booking-events.mjs) (blob 6dd0dcf), [JogjaTrans src/booking_events.rs](https://github.com/FaridAzis/jogjatrans-service/blob/feat/booking-event-feed/src/booking_events.rs) (207bdc2), dan [JogjaWisata booking_events.py](https://github.com/FaridAzis/jogjawisata-service/blob/feat/booking-event-feed/booking_events.py) (6d88d2a). Ketiganya memiliki previousDate dan beberapa field opsional bernilai null; pertahankan previousDate sebagai tambahan opsional untuk invalidasi tanggal lama, usulan yang perlu disetujui karena tidak tercantum di draf PM. Feed kandidat belum memuat schemaVersion; status lama berbeda-beda. Mapping status dan field opsional harus disahkan semua provider sebelum mengumumkan versi 1. Cursor maju atomik setelah penyimpanan, dedup eventId per scope/provider, backoff maksimal 15 menit, polling usulan 2 menit. Event hanya invalidasi/recheck penawaran, bukan perintah transaksi atau stok; sumber stok adalah provider. Jangan menyatakan stok habis dari event saja.

## Cancel
POST /api/v1/interop/holds/{holdId}/cancel, Idempotency-Key wajib. Hanya reserved dan pemilik hold; jika tidak diizinkan 409 CANCEL_NOT_ALLOWED, tanpa perubahan. Replay key+body sama tetap sama meskipun state sudah cancelled, konflik 409. Refund mengikuti policy provider; refundAmount integer 0..totalPrice, tidak ada transfer nyata. Event booking.changed setelah perubahan persisten. Jika response hilang, cek GET hold; jangan ulang dengan key baru. RELEASE legacy tetap untuk hold belum confirmed. Tentukan semantik refund parsial (paymentState paid bila sisa masih dibayar, refundAmount menyatakan nominal), cancel reserved tanpa pembayaran, dan bukti refund final pada GET sebelum implementasi.

## Multi-item
Usulan maksimal 3 baris per jenis produk mitra, satu hold per baris; JogjaTrip maksimal 9 baris jika tim menyetujui. Identitas baris unik, key stabil per baris/operasi, harga per hold, satu reference paket. Provider tetap otoritatif; jangan mengubah batasan aplikasi sebelum Prompt 5.

## Log dan flag
Lihat INTEROP_LOG.md, STATUS_VOCABULARY.md, FLAGS_TEMPLATE.md. Path kanonik semua endpoint /api/v1/interop/...; OpenAPI server berakhiran /api/v1. Semua fitur baru default off; capability tidak boleh true jika storage/operasi belum siap.

## Checker
Dari root: npm ci --prefix tools; node tools/interop-contract-check.mjs --base https://<provider> --read-only (INTEROP_PARTNER_TOKEN dan INTEROP_EVENT_TOKEN di environment).
Mutasi hanya sandbox yang disetujui: --staging-ack <exact origin> --confirm (dengan dummy data); gunakan resource terisolasi dan izin provider. --fixture hanya loopback. Perintah legacy dengan --confirm juga dapat membuat reservasi tanpa cancel; gunakan fixture/staging disposable. Tidak pernah jalankan mutasi terhadap produksi. SKIP fitur tidak diumumkan, FAIL bila advertised tetapi kredensial/semantik gagal; SKIP bukan bukti siap rilis.

## Keputusan untuk review
[ ] interval 2 menit dan 3 baris per jenis/9 total JogjaTrip.
[ ] rollout version negotiation 0.2/0.3, OpenAPI 3.1.
[ ] pemetaan event/status domain dan RELEASE, refund parsial/tanpa pembayaran, aturan diskon/fee, consent perubahan harga.
[ ] format correlationId, suffix baris, traceparent, enum log, pagination/retensi, event correlation opsional.
[ ] endpoint/credential staging resmi dan bukti checker pada masing-masing provider; produksi hanya read-only sampai persetujuan mutasi.
[ ] tiga developer menyetujui commit final, bukan sekadar status CI.
