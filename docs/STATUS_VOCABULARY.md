# Kosakata status bersama — Contract 0.3.0

Acuan keputusan PM 30 November 2026, butir 6. Tujuh dimensi independen; wire 0.2 tetap sah, tidak ada penggantian state machine internal.

| Dimensi | Pemilik | Nilai |
|---|---|---|
| orderStatus | sistem asal | draft, awaiting_payment, paid, partially_fulfilled, cancelled, pending_confirmation |
| reservationState | penyedia | awaiting_payment, reserved, released, expired, cancelled |
| paymentState | asal; salinan penyedia | unpaid, paid, failed, refunded, partially_refunded, not_applicable |
| settlementState | asal (simulasi) | allocated, reversed |
| cancellationState | asal dan penyedia | none, requested, done, rejected |
| refundState | asal (simulasi) | none, pending, done |
| syncState | pembaca event | current, lagging, failed |

| Kondisi | Proyeksi kanonik | Label |
|---|---|---|
| Hold aktif | reservationState awaiting_payment | Ditahan |
| Confirm | reserved | Terkonfirmasi |
| RELEASE terbukti | released (wire lama boleh cancelled) | Dilepas |
| Hold kedaluwarsa | expired | Kedaluwarsa |
| CANCEL atau pembatalan staf | cancelled | Dibatalkan |
| Belum dibayar | paymentState unpaid | Belum dibayar |
| Pembayaran simulasi terbukti | paid | Dibayar (simulasi) |
| Pembayaran gagal terbukti | failed | Gagal |
| Refund penuh | refunded, refundState done | Dikembalikan (simulasi) |
| Refund parsial | partially_refunded, refundState done; simpan refundAmount | Dikembalikan sebagian (simulasi) Rp… |
| Tidak ada pembayaran | not_applicable | Tidak ada pembayaran |
| UNKNOWN / COMPENSATION_UNCERTAIN | orderStatus pending_confirmation | Sedang dipastikan |
| PARTIAL | orderStatus partially_fulfilled | Sebagian terkonfirmasi |

Status internal UNKNOWN, COMPENSATED, PARTIAL dan COMPENSATION_UNCERTAIN dipertahankan. Jangan menebak status dibayar dari reserved; expired pada wire paymentState lama tidak otomatis berarti gagal bayar. Jangan menampilkan hasil tidak pasti sebagai sukses. Setiap provider menyusun docs/STATUS_MAPPING.md dan memperoleh persetujuan sebelum schemaVersion "1" diumumkan.

Setelah confirm tidak pasti: GET hold setiap 2 menit hingga 30 menit; bila bukti terminal menunjukkan reservasi tidak terpenuhi, refund penuh baris itu; jika masih tidak pasti jangan membuat hold atau pembayaran baru. Eskalasi untuk rekonsiliasi staf adalah rekomendasi operasional saat 30 menit berakhir, bukan anggapan gagal. Event memakai reservationState sebagai status/previousStatus dan paymentState terpisah.

CANCEL pada reservasi legacy reserved tanpa receipt pembayaran: jika policy mengizinkan, reservationState cancelled, paymentState mempertahankan unpaid atau not_applicable, refundAmount 0. Tidak membuat settlement reversal atau refundState done untuk dana yang tidak pernah dibayar. Replay dan GET harus konsisten; tidak mengubah wire confirm kosong atau release 0.2. Aturan ini masih kandidat sampai provider menyetujui commit final.

Rekonsiliasi CANCEL: GET setelah CANCEL sukses wajib mengembalikan refundAmount dari jurnal, termasuk 0, sesuai respons dan replay, serta receipt historis asli jika berbayar. Missing/invalid/mismatch bukan bukti refund; jangan membuat reversal baru. RELEASE legacy tetap tidak memerlukan refundAmount.
