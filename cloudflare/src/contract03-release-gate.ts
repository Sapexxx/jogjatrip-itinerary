/** Production gate: an owner-reviewed external evidence manifest is required before the
 * approval flag is set. This runtime check is necessary, never sufficient evidence of readiness.
 * It does not implement or enable a production saga; staging execution stays pinned to staging.
 */
import type {WorkerEnv} from './types.ts';
const origin='https://jogjatrip-itinerary.azzahraghania110.workers.dev';
const peers={HOTEL_API_URL:'https://jogjastay-hotel-service.jogjawisata.workers.dev',TRANSPORT_API_URL:'https://jogjatrans-service.jogjawisata.workers.dev',WISATA_API_URL:'https://jogjawisata-service.vercel.app'} as const;
const tokenOk=(v:unknown)=>typeof v==='string'&&/^[\x21-\x7e]{32,256}$/.test(v);
export function productionReleaseReady(env:WorkerEnv,workerOrigin:string){
 if(env.PRODUCTION_RELEASE_APPROVED!=='true'||env.BOOKING_EVENT_SCOPE!=='production'||workerOrigin!==origin)return false;
 if(Object.entries(peers).some(([k,v])=>env[k as keyof typeof peers]!==v))return false;
 const tokens=[env.HOTEL_PARTNER_TOKEN,env.TRANSPORT_PARTNER_TOKEN,env.WISATA_NEW_PARTNER_TOKEN];
 if(!tokens.every(tokenOk)||new Set(tokens).size!==3||tokens.some(t=>[env.BOOKING_EVENT_OPERATOR_TOKEN,env.BOOKING_EVENT_HOTEL_TOKEN,env.BOOKING_EVENT_TRANSPORT_TOKEN,env.BOOKING_EVENT_WISATA_TOKEN,env.INTEROP_LOG_READ_TOKEN,env.INTEROP_LOG_HOTEL_TOKEN,env.INTEROP_LOG_TRANSPORT_TOKEN,env.INTEROP_LOG_WISATA_TOKEN].includes(t)))return false;
 return env.INTEROP_CONTRACT03_PRICING_ENABLED==='true'&&env.INTEROP_CONTRACT03_CHECKOUT_ENABLED==='true'&&env.INTEROP_LOG_ENABLED==='true'&&env.BOOKING_EVENT_ENABLED==='true';
}
export function bookingReleaseAllowed(env:WorkerEnv,workerOrigin:string){
 if(env.BOOKING_ENABLED!=='true')return false;
 if(workerOrigin===origin||env.BOOKING_EVENT_SCOPE==='production')return productionReleaseReady(env,workerOrigin);
 return true; // preserve legacy isolated test behavior; 0.3 execution remains separately gated.
}
