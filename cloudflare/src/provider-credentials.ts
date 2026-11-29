import type {WorkerEnv} from './types.ts';
export const NEW_WISATA_ORIGIN='https://jogjawisata-service.vercel.app';
/** Never forward a retired provider credential to the replacement origin. */
export function wisataToken(env:Pick<WorkerEnv,'WISATA_API_URL'|'WISATA_PARTNER_TOKEN'|'WISATA_NEW_PARTNER_TOKEN'>):string|undefined{
 let origin:string;try{const u=new URL(env.WISATA_API_URL||'');if(u.protocol!=='https:'||u.username||u.password)return undefined;origin=u.origin;}catch{return undefined;}
 return origin===NEW_WISATA_ORIGIN?env.WISATA_NEW_PARTNER_TOKEN:env.WISATA_PARTNER_TOKEN;
}
