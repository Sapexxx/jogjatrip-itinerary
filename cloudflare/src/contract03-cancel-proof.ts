import type {CancelResponse, HoldSnapshot, PaymentReceipt} from './interop.ts';

/** Read-only proof. Caller must persist the original identity and receipt before CANCEL.
 * No ledger mutation is authorized by the CANCEL response alone.
 */
export type CancelEvidence = {
 holdId:string; offerId:string; externalRef:string; totalPrice:number; currency:'IDR';
 payment:PaymentReceipt;
};
export function verifiedRefundAmount(expected:CancelEvidence, response:CancelResponse, snapshot:HoldSnapshot):number {
 const amount=response.refundAmount;
 if(!Number.isSafeInteger(expected.totalPrice)||expected.totalPrice<0||
 !Number.isSafeInteger(amount)||amount<0||amount>expected.totalPrice||
 response.reservationState!=='cancelled'||snapshot.reservationState!=='cancelled'||
 snapshot.holdId!==expected.holdId||snapshot.offerId!==expected.offerId||
 snapshot.externalRef!==expected.externalRef||snapshot.totalPrice!==expected.totalPrice||
 snapshot.currency!==expected.currency||snapshot.refundAmount!==amount||
 snapshot.paymentState!==response.paymentState||
 expected.payment.method!=='simulated'||snapshot.payment?.method!==expected.payment.method||
 snapshot.payment.reference!==expected.payment.reference||
 snapshot.payment.paidAt!==expected.payment.paidAt)
 throw new Error('CANCEL_EVIDENCE_MISMATCH');
 if(response.paymentState==='refunded'&&amount===expected.totalPrice&&amount>0)return amount;
 if(response.paymentState==='partially_refunded'&&amount>0&&amount<expected.totalPrice)return amount;
 if(response.paymentState==='paid'&&amount===0)return 0;
 throw new Error('CANCEL_EVIDENCE_MISMATCH');
}
