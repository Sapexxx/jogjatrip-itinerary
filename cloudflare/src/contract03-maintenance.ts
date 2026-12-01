/** Bounded, opt-in environment-scoped maintenance. No automatic takeover of a stale lock.
 * Only known unpaid expired HOLDs or paid lines with terminal provider proof.
 */
import type {D1Binding} from './types.ts';
import {createInteropJournal} from './interop-journal.ts';
import {createHoldSaga} from './interop-saga.ts';
import {createFailureRefundService} from './contract03-failure-refunds.ts';
type Clients=Parameters<typeof createHoldSaga>[1];
type Candidate={order_id:string;item_index:number;mode:'cleanup'|'refund'};
export async function maintainCheckout(db:D1Binding,clients:Clients,now=Date.now,auditEnabled=false,scope:'staging'|'production'='staging'){
 if(scope!=='staging'&&scope!=='production')throw Error('INVALID_MAINTENANCE_SCOPE');
 const tick=now(),stmt=db.prepare(`SELECT c.order_id,h.item_index,CASE WHEN p.state='paid' THEN 'refund' ELSE 'cleanup' END AS mode
 FROM jt_checkout_requests c JOIN jt_interop_operations h ON h.order_id=c.order_id AND h.operation='HOLD' AND h.state='SUCCEEDED'
 LEFT JOIN jt_order_locks l ON l.order_id=c.order_id
 LEFT JOIN jt_simulated_payments p ON p.order_id=c.order_id
 LEFT JOIN jt_line_failure_refunds f ON f.order_id=c.order_id AND f.item_index=h.item_index
 WHERE json_extract(c.intent_json,'$.contractVersion')='0.3.0' AND json_extract(c.intent_json,'$.paymentMode')='simulated'
 AND COALESCE(json_extract(c.intent_json,'$.executionScope'),'staging')=?
 AND l.owner_hash IS NULL
 AND NOT EXISTS(SELECT 1 FROM jt_interop_operations u WHERE u.order_id=c.order_id AND u.state IN ('UNKNOWN','IN_FLIGHT'))
 AND NOT EXISTS(SELECT 1 FROM jt_interop_operations x WHERE x.order_id=c.order_id AND x.item_index=h.item_index AND x.operation='CONFIRM' AND x.state='SUCCEEDED')
 AND ((COALESCE(p.state,'unpaid')='unpaid' AND NOT EXISTS(SELECT 1 FROM jt_interop_operations q WHERE q.order_id=c.order_id AND q.operation='CONFIRM')
 AND NOT EXISTS(SELECT 1 FROM jt_interop_operations q WHERE q.order_id=c.order_id AND q.item_index=h.item_index AND q.operation='RELEASE')
 AND julianday(json_extract(h.result_json,'$.expiresAt'))<=julianday(?))
 OR (p.state='paid' AND COALESCE(f.state,'')<>'DONE'
 AND EXISTS(SELECT 1 FROM jt_interop_operations q WHERE q.order_id=c.order_id AND q.operation='CONFIRM')
 AND (f.state='VERIFIED' OR julianday(json_extract(h.result_json,'$.expiresAt'))<=julianday(?))))
 ORDER BY h.updated_at LIMIT 6`).bind(scope,new Date(tick).toISOString(),new Date(tick).toISOString());
 if(!stmt.all)throw Error('MAINTENANCE_QUERY_UNAVAILABLE');
 const rows=(await stmt.all<Candidate>()).results;
 const stats={candidates:rows.length,cleaned:0,refunded:0,deferred:0};
 const handled=new Set<string>();
 for(const row of rows){
  if(row.mode==='cleanup'&&handled.has(row.order_id))continue;
  const permitted=(id:string)=>id===row.order_id;
  try{
   if(row.mode==='cleanup'){
    handled.add(row.order_id);
    const journal=createInteropJournal(db,{now,authorizeMaintenance:permitted});
    const saga=createHoldSaga(journal,clients,{now,authorizeAbort:permitted,verifyUnpaid:async id=>{const p=await db.prepare('SELECT state FROM jt_simulated_payments WHERE order_id=?').bind(id).first<{state:string}>();return !p||p.state==='unpaid';}});
    const outcome=await saga.cleanupExpiredUnpaid(row.order_id);
    if(outcome.status==='COMPENSATED')stats.cleaned++;else stats.deferred++;
   }else{
    const service=createFailureRefundService(db,clients,(id,i)=>permitted(id)&&(i===-1||i===row.item_index),now,true,auditEnabled);
    const outcome=await service.refund(row.order_id,null,row.item_index);
    if(outcome.state==='DONE')stats.refunded++;else stats.deferred++;
   }
  }catch{stats.deferred++}
 }
 return stats;
}
