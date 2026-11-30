import type {HoldSnapshot} from './interop.ts';
export type TerminalHoldEvidence={holdId:string;offerId:string;externalRef:string;totalPrice:number;currency:'IDR';reservationState:'expired'|'cancelled';paymentState:'unpaid'|'expired'|'not_applicable'};
/** A timeout, missing hold, still-active hold or provider payment receipt is not terminal non-fulfillment. */
export function terminalUnfulfilled(expected:{holdId:string;offerId:string;externalRef:string;totalPrice:number},snapshot:HoldSnapshot):TerminalHoldEvidence|null{
 if(!snapshot||snapshot.holdId!==expected.holdId||snapshot.offerId!==expected.offerId||snapshot.externalRef!==expected.externalRef||snapshot.currency!=='IDR'||!Number.isSafeInteger(expected.totalPrice)||expected.totalPrice<0||snapshot.totalPrice!==expected.totalPrice||
 (snapshot.reservationState!=='expired'&&snapshot.reservationState!=='cancelled')||
 (snapshot.paymentState!=='unpaid'&&snapshot.paymentState!=='expired'&&snapshot.paymentState!=='not_applicable')||
 snapshot.payment!==undefined||snapshot.voucher!==undefined||(snapshot.refundAmount!==undefined&&snapshot.refundAmount!==0))return null;
 return {...expected,currency:'IDR',reservationState:snapshot.reservationState,paymentState:snapshot.paymentState};
}
