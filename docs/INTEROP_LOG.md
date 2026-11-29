# Log interoperabilitas — kandidat 0.3.0

Sistem tetap otonom. Setiap repo menyimpan log lokal, bukan database pusat. Endpoint GET {origin}/api/v1/interop/log?correlationId=<id> hanya staf, dengan bearer berbeda dari partner dan event; Accept application/json (default) atau text/csv. JSON {logs:[...], nextCursor, hasMore}; maksimal 1000 baris per respons. Implementasi wire yang diajukan: query after=<log_id> eksklusif, limit=1..1000 (default 1000), urutan stabil log_id naik; nextCursor = log_id terakhir atau null bila kosong, hasMore boolean. CSV memakai urutan dan filter yang sama; usulan header X-Next-Cursor dan X-Has-More untuk pagination. Nama parameter/header adalah rincian teknis untuk review final, bukan kutipan keputusan PM. Gabungkan semua halaman sebelum menyatakan ekspor lengkap. Monitor membaca melalui backend; tidak menjadi dependency checkout. Format JSON kandidat tercantum di json-schema/interop-log-response.schema.json.

| Field | Makna |
|---|---|
| log_id | ID log unik lokal |
| correlation_id | ID pesanan induk sistem asal; null jika event/panggilan katalog tidak dapat dihubungkan dengan bukti |
| trace_id | 32 hex W3C, atau null |
| event_id | eventId, bila relevan |
| transaction_id | holdId / bookingId |
| request_id | Idempotency-Key |
| source, target | kode sistem hotel, transport, wisata, itinerary  |
| direction | outbound/inbound dari sudut pencatat |
| operation | nama operasi baku; lihat schema |
| contract_version | 0.2.0 atau 0.3.0 |
| http_status, business_status | status HTTP dan bisnis terverifikasi; null jika tidak ada |
| latency_ms, retry_count | durasi, jumlah retry |
| error_code | kode aman, bukan raw error |
| before_json, after_json | objek terstruktur allowlist status/nominal/jumlah/stok atau null |
| receiver_action | stored, duplicate_ignored, marked_recheck, no_match, rejected, retry_scheduled, none (disetujui PM) |
| created_at | UTC milidetik |

correlationId = STY|TRN|WIS|TRP-<kode pesanan induk> (satu awalan sistem, bukan literal pipa); panjang 8–56, [A-Za-z0-9-]. externalRef = <correlationId>-L<n>, n=1..9, maksimal 64. Idempotency-Key = <correlationId>-L<n>-<HOLD|CONF|REL|CANC>, 16–100; replay memakai kunci yang sama. payment.reference = PAY-<correlationId>, maksimal 64, satu per checkout. Pertahankan kunci jurnal 0.2 yang berjalan; jangan potong/pakai ulang ID hingga bertabrakan. Untuk format lama yang tidak dapat dikorelasikan secara sah, jangan membuat korelasi palsu.

Teruskan header W3C traceparent opsional: validasi version 00, trace-id 32 hex nonzero, parent-id 16 hex nonzero, trace-flags 2 hex; gunakan trace ID sama dan span baru per hop. Jika invalid, jangan menganggap terverifikasi; buat trace baru dan catat penggantian. Header tidak mengubah otorisasi. Jangan menaruh data pribadi pada ID.

Catat panggilan keluar/masuk dan event yang benar-benar diproses; receiver_action merupakan tindakan aktual, bukan klaim otomatis. Jangan simpan raw request/response, token, password, kartu, nama, email, telepon, cookie, header Authorization, data pembayaran nyata, atau query berisi kredensial. Sebelum/after hanya allowlist dari schema. Validasi nilai ID bukan data pribadi, jangan mencatat nilai tidak tepercaya secara bebas. CSV escape kutip/newline serta lindungi dari formula injection; JSON dan CSV gunakan field sanitasi identik. Retensi 90 hari, lalu hapus; ekspor laporan sebelum itu. Login staf lokal memakai mekanisme yang sudah ada. Monitor memakai bearer INTEROP_LOG_READ_TOKEN berbeda per sistem, read-only, berbeda dari token mitra/event, disimpan hanya pada backend JogjaTrip dan diganti setelah demo. Jangan menebak correlationId dari resource/date saja. Event publik yang belum dapat dikorelasikan tetap null; Jangan menambahkan correlationId ke event publik tanpa perubahan kontrak yang disepakati.
