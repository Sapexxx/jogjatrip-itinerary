# Log interoperabilitas — kandidat 0.3.0

Sistem tetap otonom. Setiap repo menyimpan log lokal, bukan database pusat. Endpoint GET {origin}/api/v1/interop/log?correlationId=<id> hanya staf, dengan bearer berbeda dari partner dan event; Accept application/json (default) atau text/csv. JSON {logs:[...]}; batasi 1000 baris per respons; bila melebihi batas, jangan menyatakan ekspor lengkap (mekanisme pagination perlu disepakati). Monitor membaca melalui backend; tidak menjadi dependency checkout. Format JSON kandidat tercantum di json-schema/interop-log-response.schema.json.

| Field | Makna |
|---|---|
| log_id | ID log unik lokal |
| correlation_id | ID pesanan induk sistem asal; null jika event/panggilan katalog tidak dapat dihubungkan dengan bukti |
| trace_id | 32 hex W3C, atau null |
| event_id | eventId, bila relevan |
| transaction_id | holdId / bookingId |
| request_id | Idempotency-Key |
| source, target | kode sistem hotel, transport, wisata, itinerary (usulan kode JogjaTrip) |
| direction | outbound/inbound dari sudut pencatat |
| operation | nama operasi baku; lihat schema |
| contract_version | 0.2.0 atau 0.3.0 |
| http_status, business_status | status HTTP dan bisnis terverifikasi; null jika tidak ada |
| latency_ms, retry_count | durasi, jumlah retry |
| error_code | kode aman, bukan raw error |
| before_json, after_json | objek terstruktur allowlist status/nominal/jumlah/stok atau null |
| receiver_action | stored, duplicate_ignored, marked_recheck, no_match, rejected, retry_scheduled, none (usulan enum) |
| created_at | UTC milidetik |

Gunakan correlationId sebagai awalan externalRef dan Idempotency-Key; suffix baris dan operasi unik/stabil, memenuhi batas lama 64/100 karakter. Jangan memotong ID hingga bertabrakan. Legacy 0.2 externalRef sama untuk seluruh pesanan tetap berlaku; format suffix 0.3 perlu persetujuan tim. Satu payment.reference tetap sama untuk paket.

Teruskan header W3C traceparent opsional: validasi version 00, trace-id 32 hex nonzero, parent-id 16 hex nonzero, trace-flags 2 hex; gunakan trace ID sama dan span baru per hop. Jika invalid, jangan menganggap terverifikasi; generate trace baru atau abaikan sesuai kebijakan. Header tidak mengubah otorisasi. Jangan menaruh data pribadi pada ID.

Catat panggilan keluar/masuk dan event yang benar-benar diproses; receiver_action merupakan tindakan aktual, bukan klaim otomatis. Jangan simpan raw request/response, token, password, kartu, nama, email, telepon, cookie, header Authorization, data pembayaran nyata, atau query berisi kredensial. Sebelum/after hanya allowlist dari schema. Validasi nilai ID bukan data pribadi, jangan mencatat nilai tidak tepercaya secara bebas. CSV escape kutip/newline serta lindungi dari formula injection; JSON dan CSV gunakan field sanitasi identik. Batasi akses dan retensi sesuai kesepakatan tim. Jangan menebak correlationId dari resource/date saja. Event publik yang belum dapat dikorelasikan tetap null; usulan correlationId opsional pada event harus dibahas terpisah.
