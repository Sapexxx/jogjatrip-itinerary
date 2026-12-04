import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const web=n=>readFileSync(new URL('../web/'+n,import.meta.url),'utf8');
test('Prompt 6 Contract 0.3 never renders a discount or fee row, regardless of pricing flag',()=>{
 const a=web('checkout.js'),b=web('package-builder.js'),p=web('packages.js'),i=web('itinerary.js');
 for(const source of [a,b,p,i]){
  assert.doesNotMatch(source,/Diskon bundling|Diskon pada perhitungan lama|Biaya layanan|Total sebelum diskon/i);
  assert.doesNotMatch(source,/JTContract03PricingEnabled===true\?'':/);
 }
 assert.match(a,/Total pembayaran \(simulasi\)/);
 assert.match(b,/Total pembayaran \(simulasi\)/);
 assert.match(a,/money\(packageMode\?q\.pricing\.total:q\.total\)/);
 assert.match(b,/quote\.pricing\.total/);
});
test('Prompt 6 never leaks raw journal state or HOLD jargon in the stage UI',()=>{
 const stage=web('checkout-simulation.js'),status=web('order-status.js');
 assert.match(stage,/1\. Tahan pilihan/);
 assert.doesNotMatch(stage,/Tahan stok \(HOLD\)/);
 assert.match(stage,/root\.JTUXStatus\.journal\(data\.status\)/);
 assert.match(status,/NOT_STARTED:'Belum ditahan'/);
 assert.match(stage,/Perbarui status pesanan/);
});
test('Prompt 6 verified provider voucher, cancellation and refund stay in same item card',()=>{
 const stage=web('checkout-simulation.js');
 assert.match(stage,/className='jt-stage-proof'/);
 assert.match(stage,/proof\.append\(voucher\)/);
 assert.match(stage,/proof\.append\(policy\)/);
 assert.match(stage,/Pengembalian dana:/);
 assert.match(stage,/Sebagian layanan belum terkonfirmasi/);
 assert.match(stage,/item\.paymentVerified===true&&item\.paymentState==='paid'/);
});
test('Prompt 6 never calls zero stock on unknown provider and disables explicit sold out',()=>{
 const builder=web('package-builder.js');
 assert.match(builder,/v\.unitsAvailable!==null&&v\.unitsAvailable!==undefined&&v\.unitsAvailable!==''/);
 assert.match(builder,/Number\(v\.unitsAvailable\)===0/);
 assert.match(builder,/v\.startDate===c\.date&&v\.endDate===endDate/);
 assert.match(builder,/button\.disabled=true;button\.setAttribute\('aria-disabled','true'\)/);
 assert.match(builder,/Habis untuk tanggal ini/);
 assert.match(builder,/sedang tidak bisa dihubungi/);
 assert.match(builder,/Stok belum diperiksa/);
 assert.match(builder,/pool\.slice\(0,expanded\.has\(kind\)\?pool\.length:6\)/);
});
test('Prompt 6 six viewport visual gate and accessible live status are required',()=>{
 const evidence=readFileSync(new URL('../tools/ui-evidence.mjs',import.meta.url),'utf8');
 assert.match(evidence,/for\(const width of \[360,375,390,768,1024,1440\]\)/);
 assert.match(web('index.html'),/jtBuildSummary" aria-live="polite"/);
 assert.match(web('index.html'),/jtCheckoutTimerNotice" role="status" aria-live="polite"/);
 assert.match(web('pages/trip-flow.css'),/@media\(max-width:390px\)/);
});
