// Same route parser as app.js; checked for parity by regression tests.
(()=>{
const jtRoutes=Object.freeze({explore:'beranda',packages:'paket',journey:'itinerary',hotel:'hotel',transport:'kendaraan',orders:'pesanan'});
function jtRouteHash(name,day=null,packageId=null){
 if(name==='packages'&&typeof packageId==='string'&&packageId!=='rakit'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(packageId))return '#/paket/'+packageId;
 if(name==='planner')name='journey';
 const route=Object.prototype.hasOwnProperty.call(jtRoutes,name)?name:'explore';
 return '#/'+jtRoutes[route]+(route==='journey'&&Number.isInteger(day)&&day>=1&&day<=16?'/hari-'+day:'');
}
function jtParseRoute(hash){
 const raw=String(hash||'');
 if(raw==='#/pilihan'||raw==='#/checkout/itinerary')return {name:'journey',day:null};
 if(raw==='#/checkout/hotel')return {name:'hotel',day:null};
 if(raw==='#/checkout/kendaraan')return {name:'transport',day:null};
 const pkgCheckout=/^#\/checkout\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(pkgCheckout&&pkgCheckout[1]!=='rakit')return {name:'packages',day:null,packageId:pkgCheckout[1]};
 if(raw==='#/paket/rakit')return {name:'packages',day:null};
 const packageMatch=/^#\/paket\/([a-z0-9][a-z0-9-]{0,63})$/.exec(raw);
 if(packageMatch)return {name:'packages',day:null,packageId:packageMatch[1]};
 const match=/^#\/(beranda|paket|itinerary|hotel|kendaraan|pesanan)(?:\/hari-([1-9]|1[0-6]))?$/.exec(String(hash||''));
 if(!match||(match[2]&&match[1]!=='itinerary'))return {name:'explore',day:null};
 return {name:Object.keys(jtRoutes).find(key=>jtRoutes[key]===match[1]),day:match[2]?Number(match[2]):null};
}

const route=jtParseRoute(location.hash);document.documentElement.dataset.initialPage=['hotel','transport'].includes(route.name)?'services':route.name;
})();
