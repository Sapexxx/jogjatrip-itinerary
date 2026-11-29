// Checkout context is memory-only. Initial checkout deep links always render the source page first.
(()=>{
const jtRoutes=Object.freeze({explore:'beranda',packages:'paket',journey:'itinerary',hotel:'hotel',transport:'kendaraan',orders:'pesanan'});
function jtRouteHash(name,day=null,packageId=null){
 if(name==='orders'&&typeof packageId==='string'&&/^JT-[a-f0-9]{32}$/.test(packageId))return '#/pesanan/'+packageId+(['bukti','perubahan'].includes(day)?'/'+day:'');
 if(name==='buildPackage')return '#/paket/rakit';
 if(name==='checkout')return '#/checkout/'+(packageId?'paket/'+packageId:day==='hotel'?'hotel':day==='transport'?'kendaraan':'itinerary');
 if(name==='packages'&&typeof packageId==='string'&&packageId!=='rakit'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(packageId))return '#/paket/'+packageId;
 if(name==='planner')name='journey';
 const route=Object.prototype.hasOwnProperty.call(jtRoutes,name)?name:'explore';
 return '#/'+jtRoutes[route]+(route==='journey'&&Number.isInteger(day)&&day>=1&&day<=16?'/hari-'+day:'');
}
function jtParseRoute(hash){
 const raw=String(hash||'');
 const order=/^#\/pesanan\/(JT-[a-f0-9]{32})(?:\/(bukti|perubahan))?$/.exec(raw);
 if(order)return {name:'orders',day:order[2]||'detail',packageId:order[1]};
 if(raw==='#/pilihan')return {name:'journey',day:null};
 if(raw==='#/checkout/itinerary')return {name:'checkout',day:'itinerary'};
 if(raw==='#/checkout/hotel')return {name:'checkout',day:'hotel'};
 if(raw==='#/checkout/kendaraan')return {name:'checkout',day:'transport'};
 const pkgCheckout=/^#\/checkout\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(pkgCheckout&&pkgCheckout[1]!=='rakit')return {name:'checkout',day:'package',packageId:pkgCheckout[1]};
 if(raw==='#/paket/rakit')return {name:'buildPackage',day:null};
 const packageMatch=/^#\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(packageMatch)return {name:'packages',day:null,packageId:packageMatch[1]};
 const match=/^#\/(beranda|paket|itinerary|hotel|kendaraan|pesanan)(?:\/hari-([1-9]|1[0-6]))?$/.exec(String(hash||''));
 if(!match||(match[2]&&match[1]!=='itinerary'))return {name:'explore',day:null};
 return {name:Object.keys(jtRoutes).find(key=>jtRoutes[key]===match[1]),day:match[2]?Number(match[2]):null};
}

const r=jtParseRoute(location.hash);const name=r.name==='checkout'?(r.packageId==='custom'?'buildPackage':r.packageId?'packages':r.day==='hotel'?'hotel':r.day==='transport'?'transport':'journey'):r.name;document.documentElement.dataset.initialPage=['hotel','transport'].includes(name)?'services':name;
})();
