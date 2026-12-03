import type { WorkerEnv } from './types.ts';
import {handleLog,purgeInteropLog} from './interop-log.ts';
import {handleInteropMonitor,monitorScope} from './interop-monitor.ts';
import {bookingReleaseAllowed,productionReleaseReady,productionPrerequisitesConfigured,productionScope} from './contract03-release-gate.ts';
import {createProductionCheckoutExecutor,productionCheckoutAvailable} from './contract03-production-executor.ts';
import {PriceApprovalError} from './contract03-pricing.ts';
import {checkoutItinerary} from './contract03-itinerary.ts';
import {createInteropJournal} from './interop-journal.ts';
import {checkout03Enabled,singleServiceEnabled} from './contract03-checkout.ts';
import {eventScope,eventOperatorAuthorized,eventMonitor,syncBookingEvents,syncScheduledBookingEvents,planEventFingerprint,planEventHint} from './booking-event-feed.ts';
import {handlePhase4Demo,demoEnabled} from './phase4-demo.ts';
import {createInteropReadGateway} from './interop-gateway.ts';
import {JournalError} from './interop-journal.ts';
import {createMaterialSelectionPolicy} from './interop-selection.ts';
import {createInteropPlanPreparation,PreparationError} from './interop-plan-preparation.ts';
import {ApiError,fail,json,readJSON,noSecret,semanticVocabulary} from './core.ts';
import {catalog,recommendations} from './provider.ts';
import {quote,book,getOrder,syncOrder,details} from './orders.ts';
import {createPlan,getPlan,updatePlan,analyze,quotePlan,bookPlan,syncPlan,reviewSavedPlan} from './plans.ts';
import {authorizedPlan,authorizedOrder} from './db.ts';
import {templates,getPackage,expand,bookPackage,planFromOrder} from './packages.ts';
import {quoteCustomPackage} from './custom-package.ts';
import {verifiedCurated,getVerifiedCurated} from './curated-catalog.ts';
import {handleSimulationStaging,handlePackagePreparationStaging,simulationCustomerEnabled,issueSimulationApproval,handleCustomerPackagePreparation,handleCustomerSimulation,handleLineCancellation,handleConfirmReconciliation,cancellationStagingEnabled,handleUnfulfilledRefund,observeConfirmStaging,handleConfirmObservations,handleSelectionConsent,maintainCheckoutStaging} from './simulation-staging-route.ts';
import {quotePackageWithSwap,packageHotelAlternatives,calendarPackageDay} from './package-swap.ts';
function parts(path: string){return path.split('/').filter(Boolean)}
async function handle(req: Request,env: WorkerEnv): Promise<Response>{if(!env.DB)fail(503,'Binding Cloudflare D1 belum dikonfigurasi');let u=new URL(req.url),p=parts(u.pathname),method=req.method;
 if(p[0]!=='api')return env.ASSETS.fetch(req);
 if(u.pathname==='/api/v1/interop/log')return handleLog(env,req);
 if(u.pathname==='/api/v1/interop/monitor')return handleInteropMonitor(env,req);
 if(p[1]==='phase4'&&p[2]==='demo-orders'&&(p.length===3||p.length===4))return handlePhase4Demo(req,env,p[3]);
 // Candidate event feed: separate opt-in and operator authentication.
 if(p.length===4&&p[1]==='interop'&&p[2]==='events'&&(p[3]==='monitor'||p[3]==='sync')){
  if(!eventScope(env))fail(404,'Endpoint tidak tersedia');
  if(!await eventOperatorAuthorized(env,req))fail(403,'Operator tidak diotorisasi');
  if(p[3]==='monitor'&&method==='GET')return Response.json(await eventMonitor(env),{headers:{'Cache-Control':'no-store'}});
  if(p[3]==='sync'&&method==='POST'){if(req.headers.get('Origin')!==u.origin)fail(403,'Origin tidak valid');return Response.json(await syncBookingEvents(env),{headers:{'Cache-Control':'no-store'}});}
  fail(404,'Endpoint tidak tersedia');
 }
 if(p.length===5&&p[1]==='interop'&&p[2]==='itineraries'&&p[4]==='event-hint'&&method==='GET'){
  if(!eventScope(env))fail(404,'Endpoint tidak tersedia');
  const plan=await authorizedPlan(env,p[3],req);
  return Response.json(await planEventHint(env,plan.activities,plan.updatedAt),{headers:{'Cache-Control':'no-store'}});
 }
 // Production customer routes are independently scoped. Never dispatch into staging or legacy.
 if(p[1]==='interop'&&p[2]==='production'){
  if(!productionCheckoutAvailable(env,u.origin))fail(503,'Pemesanan produksi belum diotorisasi');
  const executor=createProductionCheckoutExecutor(env);
  if(p.length===6&&p[3]==='operator'&&p[5]==='observations'&&method==='GET')return executor.inspectForOperator(req,p[4]);
  if(method!=='POST')fail(404,'Endpoint tidak tersedia');
  if(p.length===6&&p[3]==='packages'&&p[5]==='prepare')return executor.preparePackage(req,p[4]);
  if(p.length===6&&p[3]==='itineraries'&&p[5]==='prepare')return executor.preparePlan(req,p[4]);
  if(p.length===6&&p[3]==='checkouts'){
   if(p[5]==='accept-selection')return executor.acceptSelection(req,p[4]);
   if(p[5]==='cancel-line')return executor.cancelLine(req,p[4]);
   return executor.action(req,p[4],p[5]);
  }
  fail(404,'Endpoint tidak tersedia');
 }
 // I5: recover the original persisted checkout without repeating preflight or creating an order.
 if(p.length===5&&p[1]==='interop'&&p[2]==='itineraries'&&p[4]==='prepare'&&method==='GET'){
  if(env.INTEROP_HOLDS!=='true')fail(404,'Endpoint tidak tersedia');
  const result=await createInteropPlanPreparation(env,()=>{throw Error('Recovery must not fetch providers')}).recover(p[3],req,req.headers.get('X-Checkout-Key')||'',req.headers.get('X-Interop-Token')||'');
  return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff'}});
 }
 // I5: authenticated PLAN-only preparation. No provider mutation; no built-in
 // trusted selection verifier unless the separate prepare-only flag is enabled.
 if(p.length===5&&p[1]==='interop'&&p[2]==='itineraries'&&p[4]==='prepare'&&method==='POST'){
  if(productionScope(env,u.origin)&&!productionReleaseReady(env,u.origin))fail(503,'Persiapan checkout produksi belum diotorisasi');
  if(env.INTEROP_HOLDS!=='true')fail(404,'Endpoint tidak tersedia');
  const input=await readJSON(req);
  const enabled=env.INTEROP_PREPARE_ENABLED==='true'&&env.BOOKING_ENABLED==='false';
  const fetcher=(url:string,init:RequestInit)=>fetch(url,init);
  if(enabled){
   const origin=req.headers.get('Origin');
   if(origin!==null&&origin!==u.origin)fail(403,'Origin checkout tidak valid');
   if(!Array.isArray(input?.approvedItems))throw new PreparationError('APPROVED_SELECTION_REQUIRED',400);
  }
  const output=await createInteropPlanPreparation(env,fetcher,enabled?createMaterialSelectionPolicy(env,fetcher):{},{allowSimulatedPaymentPreparation:enabled&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'}).prepare(p[3],req,input);
  return new Response(JSON.stringify(output),{status:output.created?201:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 // Phase 3: scoped operator-approved customer flow; never active on production.
 if(p.length===4&&p[1]==='interop'&&p[2]==='simulation'&&p[3]==='approval'&&method==='POST')return issueSimulationApproval(req,env);
 if(p.length===5&&p[1]==='interop'&&p[2]==='packages'&&p[4]==='customer-prepare'&&method==='POST')return handleCustomerPackagePreparation(req,env,p[3]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='itinerary'&&method==='GET'){
  const view=await createInteropJournal(env.DB).readJournal(p[3],req.headers.get('X-Interop-Token')||'');
  return Response.json(await checkoutItinerary(env.DB,view),{headers:{'Cache-Control':'no-store'}});
 }
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='accept-selection'&&method==='POST')return handleSelectionConsent(req,env,p[3]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='cancel-line'&&method==='POST')return handleLineCancellation(req,env,p[3]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='reconcile-confirm'&&method==='POST')return handleConfirmReconciliation(req,env,p[3]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='refund-unfulfilled'&&method==='POST')return handleUnfulfilledRefund(req,env,p[3]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='confirm-observations'&&method==='POST')return handleConfirmObservations(req,env,p[3]);
 if(p.length===6&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='customer-simulation')return handleCustomerSimulation(req,env,p[3],p[5]);
 // Phase 3: default-off operator-only isolated staging execution (not public checkout).
 if(p.length===5&&p[1]==='interop'&&p[2]==='packages'&&p[4]==='prepare'&&method==='POST')return handlePackagePreparationStaging(req,env,p[3]);
 if(p.length===6&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='simulation')return handleSimulationStaging(req,env,p[3],p[5]);
 if(p.length===5&&p[1]==='interop'&&p[2]==='checkouts'&&p[4]==='details'&&method==='GET'){
  if(env.INTEROP_HOLDS!=='true')fail(404,'Endpoint tidak tersedia');
  return Response.json(await createInteropReadGateway(env.DB).details(p[3],req.headers.get('X-Interop-Token')||''),{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 // I4/I5: token-authenticated, read-only D1 status. No provider calls or mutation.
 if(p.length===4&&p[1]==='interop'&&p[2]==='checkouts'&&method==='GET'){
  if(env.INTEROP_HOLDS!=='true')fail(404,'Endpoint tidak tersedia');
  const token=req.headers.get('X-Interop-Token')||'';
  const snapshot=await createInteropReadGateway(env.DB).lookup(p[3],token);
  return new Response(JSON.stringify(snapshot),{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache','X-Content-Type-Options':'nosniff'}});
 }
 if(p.length===2&&p[1]==='semantic'&&method==='GET')return json(semanticVocabulary);
 if(p.length===2&&p[1]==='health'&&method==='GET')return json({service:'JogjaTrip',status:'ok',storage:'cloudflare-d1',bookingEnabled:bookingReleaseAllowed(env,u.origin),productionReleaseReady:productionReleaseReady(env,u.origin),productionCheckoutEnabled:productionCheckoutAvailable(env,u.origin),productionPrerequisitesConfigured:productionPrerequisitesConfigured(env,u.origin),simulationCustomerEnabled:simulationCustomerEnabled(env,u.origin),phase4DemoEnabled:demoEnabled(env,u.origin),bookingEventFeedEnabled:!!eventScope(env),interopMonitorEnabled:!!monitorScope(env,u.origin),singleServiceBuilderEnabled:singleServiceEnabled(env),contract03PricingEnabled:env.INTEROP_CONTRACT03_PRICING_ENABLED==='true',contract03CheckoutEnabled:checkout03Enabled(env),contract03CancelEnabled:(productionCheckoutAvailable(env,u.origin)&&env.INTEROP_CONTRACT03_CANCEL_ENABLED==='true')||(cancellationStagingEnabled(env,u.origin)&&simulationCustomerEnabled(env,u.origin)),interopPreparationEnabled:!productionScope(env,u.origin)&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.BOOKING_ENABLED==='false',simulatedPaymentPreparationEnabled:!productionScope(env,u.origin)&&env.INTEROP_HOLDS==='true'&&env.INTEROP_PREPARE_ENABLED==='true'&&env.INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED==='true'&&env.BOOKING_ENABLED==='false',providers:{hotel:!!env.HOTEL_API_URL,wisata:!!env.WISATA_API_URL,transport:!!env.TRANSPORT_API_URL},note:'Konfigurasi URL bukan pemeriksaan konektivitas provider'});
 if(p.length===3&&p[1]==='catalog'&&method==='GET')return json(await catalog(env,p[2],u.searchParams.get('region')||'',u.searchParams));
 if(p.length===2&&p[1]==='recommendations'&&method==='GET')return json(await recommendations(env,u.searchParams.get('hotelId')||''));
 if(p.length===2&&p[1]==='quote'&&method==='POST')return json(await quote(env,await readJSON(req)));
 if(p.length===2&&p[1]==='book'&&method==='POST'){if(!bookingReleaseAllowed(env,u.origin)||env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');return json(await book(env,await readJSON(req)))}
 if(p[1]==='orders'&&p[2]){
  let id=p[2];if(p.length===3&&method==='GET')return json(await getOrder(env,id,req));
  if(p.length===4&&p[3]==='details'&&method==='GET')return json(await details(env,id,req));
  if(p.length===4&&p[3]==='sync'&&method==='POST')return json(await syncOrder(env,id,req));
  if(p.length===4&&p[3]==='itinerary'&&method==='POST'){let o=await authorizedOrder(env,id,req);return json(await planFromOrder(env,o),201)}
 }
 if(p[1]==='itineraries'){
  if(p.length===2&&method==='POST')return json(await createPlan(env,await readJSON(req)),201);
  if(p.length===3&&method==='GET')return json(await getPlan(env,p[2],req));
  if(p.length===3&&method==='PUT')return json(await updatePlan(env,p[2],req,await readJSON(req)));
  if(p.length===4&&p[3]==='saved-review'&&method==='POST'){if(!eventScope(env))fail(404,'Endpoint tidak tersedia');return Response.json(await reviewSavedPlan(env,p[2],req),{headers:{'Cache-Control':'no-store'}})}
  if(p.length===4&&p[3]==='analyze'&&method==='POST'){let pl=await authorizedPlan(env,p[2],req);return json(analyze(pl))}
  if(p.length===4&&p[3]==='quote'&&method==='POST'){let pl=await authorizedPlan(env,p[2],req);const eventFingerprint=await planEventFingerprint(env,pl.activities);const quoted=await quotePlan(env,pl);return json({...quoted,...(eventFingerprint?{eventFingerprint}:{})})}
  if(p.length===4&&p[3]==='book'&&method==='POST'){if(!bookingReleaseAllowed(env,u.origin)||env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');let pl=await authorizedPlan(env,p[2],req);return json(await bookPlan(env,pl,await readJSON(req)))}
  if(p.length===4&&p[3]==='sync'&&method==='POST'){let pl=await authorizedPlan(env,p[2],req);return json(await syncPlan(env,pl))}
 }
 // Flexible package preview: no provider mutation and no customer details.
 if(p.length===4&&p[1]==='packages'&&p[2]==='custom'&&p[3]==='quote'&&method==='POST')return json(await quoteCustomPackage(env,await readJSON(req)));
 if(p[1]==='packages'){
  // Compatibility listing remains for legacy clients; Phase 3 UI uses verified listing.
  if(p.length===2&&method==='GET'&&u.searchParams.get('verified')==='1'){const packages=await verifiedCurated(env,Number(u.searchParams.get('guests')||2));return json({packages,catalogVerified:true,activeCount:packages.length,targetCount:12})}
  if(p[2]?.startsWith('curated-')){
   if(p.length===3&&method==='GET')return json(await getVerifiedCurated(env,p[2],Number(u.searchParams.get('guests')||2)));
   if(p.length===4&&method==='POST'&&['quote','alternatives','calendar'].includes(p[3])){const body=await readJSON(req),pack=await getVerifiedCurated(env,p[2],body?.guests);return json(p[3]==='quote'?await quotePackageWithSwap(env,pack,body):p[3]==='calendar'?await calendarPackageDay(env,pack,body):await packageHotelAlternatives(env,pack,body))}
   fail(404,'Endpoint paket terkurasi tidak tersedia');
  }
  if(p.length===2&&method==='GET')return json({packages:templates});
  if(p.length>=3){let pack=getPackage(p[2]);if(p.length===3&&method==='GET')return json(pack);
   if(p.length===4&&p[3]==='quote'&&method==='POST')return json(await quotePackageWithSwap(env,pack,await readJSON(req)));
   if(p.length===4&&p[3]==='alternatives'&&method==='POST')return json(await packageHotelAlternatives(env,pack,await readJSON(req)));
   if(p.length===4&&p[3]==='calendar'&&method==='POST')return json(await calendarPackageDay(env,pack,await readJSON(req)));
   if(p.length===4&&p[3]==='book'&&method==='POST'){if(!bookingReleaseAllowed(env,u.origin)||env.INTEROP_CONTRACT03_PRICING_ENABLED==='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');const input=await readJSON(req);if(input?.hotelSwap!==undefined)fail(409,'Booking paket dengan hotel pengganti belum diaktifkan');return json(await bookPackage(env,pack,input))}
  }
 }
 fail(404,'Endpoint tidak tersedia')
}
export default {async scheduled(_controller:unknown,env:WorkerEnv){await Promise.all([syncScheduledBookingEvents(env),observeConfirmStaging(env),maintainCheckoutStaging(env),createProductionCheckoutExecutor(env).observe(),createProductionCheckoutExecutor(env).maintain(),purgeInteropLog(env)])},async fetch(request: Request,env: WorkerEnv): Promise<Response>{try{return await handle(request,env)}catch(err){if(err instanceof PriceApprovalError)return json({error:err.message,changes:err.changes},409);if(err instanceof ApiError)return json({error:err.message},err.code);if(err instanceof PreparationError){return new Response(JSON.stringify({error:err.code}),{status:err.status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})}if(err instanceof JournalError){return new Response(JSON.stringify({error:err.status===404?'Checkout tidak ditemukan atau token tidak valid':'Status checkout belum dapat diverifikasi'}),{status:err.status===404?404:409,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}})}console.error('Worker error',err?.stack||err);return json({error:'Kesalahan server. Periksa Workers Logs dan konfigurasi D1.'},503)}}};
