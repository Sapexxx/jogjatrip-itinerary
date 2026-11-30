/** No provider's mutable refund policy is guessed from a fixture or applied by the consumer. */
export function refundPolicyNotice(provider:string){
 const name=provider==='hotel'?'JogjaStay':provider==='transport'?'JogjaTrans':provider==='wisata'?'JogjaWisata':'Penyedia';
 return {owner:name,verified:false as const,text:'Ketentuan pembatalan mengikuti '+name+'. Tarif refund aktual belum tersedia melalui kontrak penawaran. Pembatalan dapat ditolak atau menghasilkan refund penuh, parsial, atau Rp0. Nominal final hanya dari bukti provider yang terverifikasi.'};
}
