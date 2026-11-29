# Kosakata status bersama — kandidat 0.3.0

Tujuh dimensi independen. Status wire 0.2 tetap sah pada enam operasi lama; kosakata baru dipakai pada proyeksi 0.3 dan event versi 1, bukan mengganti state machine internal.

| Dimensi | Pemilik | Nilai 0.3 |
|---|---|---|
| orderStatus | sistem asal | draft, awaiting_payment, paid, partially_fulfilled, cancelled |
| reservationState | penyedia | awaiting_payment, reserved, released, expired, cancelled |
| paymentState | asal; salinan penyedia | unpaid, paid, failed, refunded |
| settlementState | asal (simulasi) | allocated, reversed |
| cancellationState | asal dan penyedia | none, requested, done, rejected |
| refundState | asal (simulasi) | none, pending, done |
| syncState | pembaca event | current, lagging, failed |

Reservasi: Ditahan; Terkonfirmasi; Dilepas; Kedaluwarsa; Dibatalkan.
Pembayaran: Belum dibayar; Dibayar (simulasi); Gagal; Dikembalikan (simulasi).
Tampilkan kedua status per baris, bukan menginferensikan paid dari reserved.

### Kompatibilitas dan ketidakpastian
- RELEASE lama mengembalikan cancelled; tampilkan Dilepas bila operasi RELEASE terverifikasi. CANCEL baru menandakan Dibatalkan. Jangan menebak asal transisi dari status saja.
- partially_refunded, expired, not_applicable pada Hold 0.2 tetap diterima. Jangan mengubah partially_refunded menjadi refunded penuh: simpan nominal, proyeksikan paid + refundState done hanya bila sisa dibayar terbukti; tampilkan pengembalian sebagian eksplisit. expired bukan failed tanpa bukti kegagalan pembayaran; not_applicable tidak boleh diklaim paid.
- UNKNOWN, COMPENSATED, PARTIAL, COMPENSATION_UNCERTAIN tetap internal; jangan mengulang pembayaran/reservasi yang belum pasti. Proyeksi hanya berdasar bukti, bukan status sukses sintetis.
- Usulan event status/previousStatus: reservationState bersama; paymentState terpisah. Status domain lama perlu mapping masing-masing provider sebelum schemaVersion 1 diumumkan. Tim harus mengesahkan mapping ini.
