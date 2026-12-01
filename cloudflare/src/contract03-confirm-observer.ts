import type {D1Binding,ProviderKind} from './types.ts';
import type {createInteropClient} from './interop.ts';
import {terminalUnfulfilled} from './contract03-terminal-proof.ts';
type Client=Pick<ReturnType<typeof createInteropClient>,'getHold'>;
type Candidate={order_id:string;item_index:number;provider:ProviderKind;hold_id:string;created_at:string;updated_at:string;offers_json:string;state:string;observation_state:string|null;last_checked_ms:number|null;first_uncertain_ms:number|null;expires_ms:number|null};
const interval=120000,windowMs=1800000;
export async function observePendingConfirms(db:D1Binding,clients:Partial<Record<ProviderKind,Client>>,now=Date.now,scope:'staging'|'production'='staging'){
 if(scope!=='staging'&&scope!=='production')throw Error('INVALID_OBSERVATION_SCOPE');
 const tick=now();
 // Query bounded candidates; no customer token or customer data is read.
 const statement=db.prepare(`SELECT o.order_id,o.item_index,o.provider,o.hold_id,o.created_at,o.updated_at,o.state,c.offers_json,
   x.state AS observation_state,x.last_checked_ms,x.first_uncertain_ms,l.expires_ms
   FROM jt_interop_operations o JOIN jt_checkout_requests c ON c.order_id=o.order_id
   LEFT JOIN jt_confirm_observations x ON x.order_id=o.order_id AND x.item_index=o.item_index
   LEFT JOIN jt_order_locks l ON l.order_id=o.order_id
   WHERE o.operation='CONFIRM' AND o.state IN ('UNKNOWN','IN_FLIGHT') AND o.hold_id IS NOT NULL
   AND json_extract(c.intent_json,'$.contractVersion')='0.3.0'
   AND COALESCE(json_extract(c.intent_json,'$.executionScope'),'staging')=?
   AND (l.expires_ms IS NULL OR l.expires_ms<=?)
   AND (x.state IS NULL OR (x.state='PENDING' AND x.last_checked_ms<=?))
   ORDER BY COALESCE(x.last_checked_ms,0),o.updated_at LIMIT 6`).bind(scope,tick,tick-interval);
 if(!statement.all)throw Error('CONFIRM_OBSERVATION_QUERY_UNAVAILABLE');
 const rows=(await statement.all<Candidate>()).results;
 const results={checked:0,confirmedEvidence:0,terminalEvidence:0,escalated:0,pending:0};
 for(const row of rows){
  const first=row.first_uncertain_ms??Date.parse(row.state==='UNKNOWN'?row.updated_at:row.created_at);
  if(!Number.isFinite(first)||first>tick)continue;
  const expired=tick-first>=windowMs;
  // CAS before network; overlapping Cron executions do not duplicate a GET.
  const claim=await db.prepare(`INSERT INTO jt_confirm_observations(order_id,item_index,first_uncertain_ms,last_checked_ms,attempts,state)
   VALUES(?,?,?,?,?,?) ON CONFLICT(order_id,item_index) DO UPDATE SET last_checked_ms=excluded.last_checked_ms,
   attempts=jt_confirm_observations.attempts+excluded.attempts,state=excluded.state
   WHERE jt_confirm_observations.state='PENDING' AND jt_confirm_observations.last_checked_ms<=?`)
   .bind(row.order_id,row.item_index,first,tick,expired?0:1,expired?'ESCALATED':'PENDING',tick-interval).run();
  if(claim.meta?.changes!==1)continue;
  if(expired){results.escalated++;continue}
  results.checked++;
  let state:'PENDING'|'CONFIRMED_EVIDENCE'|'TERMINAL_EVIDENCE'='PENDING';
  try{
   const offer=JSON.parse(row.offers_json)[row.item_index],client=clients[row.provider];
   if(!offer||offer.provider!==row.provider||!client)throw Error('missing provider');
   const correlation='TRP-'+row.order_id.slice(3),externalRef=correlation+'-L'+(row.item_index+1);
   const snapshot=await client.getHold(row.hold_id);
   const expected={holdId:row.hold_id,offerId:offer.offerId,externalRef,totalPrice:offer.totalPrice};
   if(terminalUnfulfilled(expected,snapshot))state='TERMINAL_EVIDENCE';
   else if(snapshot.holdId===expected.holdId&&snapshot.offerId===expected.offerId&&snapshot.externalRef===externalRef&&snapshot.totalPrice===expected.totalPrice&&snapshot.currency==='IDR'&&snapshot.reservationState==='reserved'&&snapshot.paymentState==='paid'&&snapshot.payment?.method==='simulated'&&snapshot.payment.reference==='PAY-'+correlation&&Number.isFinite(Date.parse(snapshot.payment.paidAt))&&snapshot.voucher?.code)state='CONFIRMED_EVIDENCE';
  }catch{}
  await db.prepare("UPDATE jt_confirm_observations SET state=? WHERE order_id=? AND item_index=? AND last_checked_ms=? AND state='PENDING'").bind(state,row.order_id,row.item_index,tick).run();
  if(state==='CONFIRMED_EVIDENCE')results.confirmedEvidence++;
  else if(state==='TERMINAL_EVIDENCE')results.terminalEvidence++;
  else results.pending++;
 }
 return results;
}
export async function readConfirmObservations(db:D1Binding,id:string,count:number){
 const rows=[];
 for(let i=0;i<count;i++){
  const row=await db.prepare('SELECT item_index,first_uncertain_ms,last_checked_ms,attempts,state FROM jt_confirm_observations WHERE order_id=? AND item_index=?').bind(id,i).first<{item_index:number;first_uncertain_ms:number;last_checked_ms:number;attempts:number;state:string}>();
  if(row)rows.push({index:row.item_index,state:row.state,attempts:row.attempts,firstUncertainAt:new Date(row.first_uncertain_ms).toISOString(),lastCheckedAt:new Date(row.last_checked_ms).toISOString()});
 }
 return rows;
}
