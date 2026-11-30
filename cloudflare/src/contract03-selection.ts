import type {CheckoutRecord,JournalRecord} from './interop-journal.ts';
export type SelectionProposal={excluded:number[];included:number[];originalTotal:number;payable:number};
export type SelectionView={checkout:CheckoutRecord;operations:JournalRecord[];selection?:SelectionProposal&{accepted:boolean}};
/** Only explicit definitive NOT_AVAILABLE can be omitted. Unknown, price change, or other error cannot be omitted. */
export function selectionProposal(checkout:CheckoutRecord,operations:JournalRecord[]):SelectionProposal|null{
 if(checkout.intent.contractVersion!=='0.3.0')return null;
 const holds=checkout.offers.map((_,index)=>operations.find(o=>o.itemIndex===index&&o.operation==='HOLD'));
 if(holds.some((o,i)=>!o||o.state!=='SUCCEEDED'&&!(checkout.intent.items[i].optionalAddon===true&&o.state==='REJECTED'&&o.errorCode==='NOT_AVAILABLE'&&o.httpStatus===409)))return null;
 const included:number[]=[],excluded:number[]=[];
 holds.forEach((o,index)=>(o!.state==='SUCCEEDED'?included:excluded).push(index));
 if(!included.length||!excluded.length)return null;
 const originalTotal=checkout.offers.reduce((n,o)=>n+o.totalPrice,0),payable=included.reduce((n,i)=>n+checkout.offers[i].totalPrice,0);
 if(!Number.isSafeInteger(originalTotal)||!Number.isSafeInteger(payable))throw Error('INVALID_TOTAL');
 return {included,excluded,originalTotal,payable};
}
export function activeIndexes(v:SelectionView){return v.selection?.accepted?v.selection.included:v.checkout.offers.map((_,i)=>i)}
export function approvedGross(v:SelectionView){return activeIndexes(v).reduce((n,i)=>n+v.checkout.offers[i].totalPrice,0)}
