/** Immutable 0.3 checkout identity; old D1 order ID stays internal for compatibility. */
import type {WorkerEnv} from './types.ts';
export const checkout03Enabled=(env:Pick<WorkerEnv,'INTEROP_CONTRACT03_CHECKOUT_ENABLED'|'INTEROP_CONTRACT03_PRICING_ENABLED'>)=>env.INTEROP_CONTRACT03_CHECKOUT_ENABLED==='true'&&env.INTEROP_CONTRACT03_PRICING_ENABLED==='true';
export function validLineLimits(items:readonly {type:string}[]){
 return Array.isArray(items)&&items.length>=1&&items.length<=9&&items.every(x=>x&&['hotel','wisata','transport'].includes(x.type))&&items.filter(x=>x.type==='hotel').length<=3&&items.filter(x=>x.type==='transport').length<=3;
}
export function correlationFor(orderId:string){if(!/^JT-[a-f0-9]{32}$/.test(orderId))throw Error('INVALID_INTERNAL_ORDER_ID');return 'TRP-'+orderId.slice(3)}
export function lineRef(correlation:string,index:number){if(!/^TRP-[a-f0-9]{32}$/.test(correlation)||!Number.isInteger(index)||index<0||index>=9)throw Error('INVALID_LINE_ID');return correlation+'-L'+(index+1)}
export const operationKey=(correlation:string,index:number,operation:'HOLD'|'CONFIRM'|'RELEASE'|'CANCEL')=>lineRef(correlation,index)+'-'+({HOLD:'HOLD',CONFIRM:'CONF',RELEASE:'REL',CANCEL:'CANC'} as const)[operation];

/** Option B is a UI/quote extension, not an authorization to book. */
export const singleServiceEnabled=(env:Pick<WorkerEnv,'SINGLE_SERVICE_BUILDER_ENABLED'|'INTEROP_CONTRACT03_CHECKOUT_ENABLED'|'INTEROP_CONTRACT03_PRICING_ENABLED'>)=>env.SINGLE_SERVICE_BUILDER_ENABLED==='true'&&checkout03Enabled(env);
