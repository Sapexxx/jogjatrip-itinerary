/** Production UI release only: legacy D1 + public quotes, no I6, demo or transaction execution routes. */
import type { WorkerEnv } from './types.ts';
import {ApiError,fail,json,readJSON,noSecret,semanticVocabulary} from './core.ts';
import {catalog,recommendations} from './provider.ts';
import {quote,book,getOrder,syncOrder,details} from './orders.ts';
import {createPlan,getPlan,updatePlan,analyze,quotePlan,bookPlan,syncPlan} from './plans.ts';
import {authorizedPlan,authorizedOrder} from './db.ts';
import {templates,getPackage,bookPackage,planFromOrder} from './packages.ts';
import {quoteCustomPackage} from './custom-package.ts';
import {verifiedCurated,getVerifiedCurated} from './curated-catalog.ts';
import {quotePackageWithSwap,packageHotelAlternatives,calendarPackageDay} from './package-swap.ts';
function parts(path: string){return path.split('/').filter(Boolean)}
async function handle(req: Request,env: WorkerEnv): Promise<Response>{if(!env.DB)fail(503,'Binding Cloudflare D1 belum dikonfigurasi');let u=new URL(req.url),p=parts(u.pathname),method=req.method;
 if(p[0]!=='api')return env.ASSETS.fetch(req);
 if(p.length===2&&p[1]==='semantic'&&method==='GET')return json(semanticVocabulary);
 if(p.length===2&&p[1]==='health'&&method==='GET')return json({service:'JogjaTrip',status:'ok',storage:'cloudflare-d1',bookingEnabled:false,interopPreparationEnabled:false,simulatedPaymentPreparationEnabled:false,simulationCustomerEnabled:false,phase4DemoEnabled:false,bookingEventFeedEnabled:false,release:'phase0-5-ui',providers:{hotel:!!env.HOTEL_API_URL,wisata:!!env.WISATA_API_URL,transport:!!env.TRANSPORT_API_URL},note:'Konfigurasi URL bukan pemeriksaan konektivitas provider'});
 if(p.length===3&&p[1]==='catalog'&&method==='GET')return json(await catalog(env,p[2],u.searchParams.get('region')||'',u.searchParams));
 if(p.length===2&&p[1]==='recommendations'&&method==='GET')return json(await recommendations(env,u.searchParams.get('hotelId')||''));
 if(p.length===2&&p[1]==='quote'&&method==='POST')return json(await quote(env,await readJSON(req)));
 if(p.length===2&&p[1]==='book'&&method==='POST'){if(env.BOOKING_ENABLED!=='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');return json(await book(env,await readJSON(req)))}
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
  if(p.length===4&&p[3]==='analyze'&&method==='POST'){let pl=await authorizedPlan(env,p[2],req);return json(analyze(pl))}
  if(p.length===4&&p[3]==='quote'&&method==='POST'){let pl=await authorizedPlan(env,p[2],req);return json(await quotePlan(env,pl))}
  if(p.length===4&&p[3]==='book'&&method==='POST'){if(env.BOOKING_ENABLED!=='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');let pl=await authorizedPlan(env,p[2],req);return json(await bookPlan(env,pl,await readJSON(req)))}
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
   if(p.length===4&&p[3]==='book'&&method==='POST'){if(env.BOOKING_ENABLED!=='true')fail(503,'Checkout provider dinonaktifkan sampai pengujian integrasi selesai');const input=await readJSON(req);if(input?.hotelSwap!==undefined)fail(409,'Booking paket dengan hotel pengganti belum diaktifkan');return json(await bookPackage(env,pack,input))}
  }
 }
 fail(404,'Endpoint tidak tersedia')
}
export default {async fetch(request: Request,env: WorkerEnv): Promise<Response>{try{return await handle(request,{...env,BOOKING_ENABLED:'false',INTEROP_HOLDS:'false',INTEROP_PREPARE_ENABLED:'false',INTEROP_SIMULATED_PAYMENT_PREPARE_ENABLED:'false',BOOKING_EVENT_ENABLED:'false'})}catch(err){if(err instanceof ApiError)return json({error:err.message},err.code);console.error('Worker error',err?.stack||err);return json({error:'Kesalahan server. Periksa Workers Logs dan konfigurasi D1.'},503)}}};
