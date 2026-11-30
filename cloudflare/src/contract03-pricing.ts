/** Contract 0.3 pricing policy: immutable per-line approval, no netting changes. */
export type PriceDelta={line:number;previous:number;current:number};
export class PriceApprovalError extends Error{
 readonly changes:PriceDelta[];
 constructor(changes:PriceDelta[]){super('PRICE_APPROVAL_CHANGED');this.name='PriceApprovalError';this.changes=changes}
}
export function validApprovedPrices(approved:unknown,length:number):approved is number[]{
 return Array.isArray(approved)&&approved.length===length&&approved.every(x=>Number.isSafeInteger(x)&&x>=0);
}
export function sameApprovedPrices(approved:unknown,actual:readonly number[]){
 return validApprovedPrices(approved,actual.length)&&actual.every((x,i)=>Number.isSafeInteger(x)&&x>=0&&x===approved[i]);
}
export function assertApprovedPrices(approved:unknown,actual:readonly number[]){
 if(!validApprovedPrices(approved,actual.length)||!actual.every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('INVALID_LINE_PRICE_APPROVAL');
 const changes=actual.flatMap((current,i)=>current===approved[i]?[]:[{line:i+1,previous:approved[i],current}]);
 if(changes.length)throw new PriceApprovalError(changes);
}
