import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const health=readFileSync(new URL('../web/cloudflare-status.js',import.meta.url),'utf8');
const packages=readFileSync(new URL('../web/packages.js',import.meta.url),'utf8');
const checkout=readFileSync(new URL('../web/checkout.js',import.meta.url),'utf8');
const orders=readFileSync(new URL('../web/orders.js',import.meta.url),'utf8');
const statuses=readFileSync(new URL('../web/order-status.js',import.meta.url),'utf8');
const builder=readFileSync(new URL('../web/package-builder.js',import.meta.url),'utf8');

test('homepage has two main entrances and feature-gated optional one-service subsection',()=>{
  assert.match(html,/id="heroPlan"[^>]*>Susun rencana saya/);
  assert.match(html,/id="heroExplore"[^>]*>Jelajahi paket/);
  assert.match(html,/<details class="jt-pref-actions jt-single-options" hidden>/);
  for(const kind of ['hotel','transport','wisata'])assert.match(html,new RegExp('data-jt-single="'+kind+'"'));
  assert.match(health,/singleOptions\.hidden=true/);
  assert.match(health,/singleOptions\.hidden=!window\.JTSingleServiceBuilderEnabled/);
  assert.match(health,/health\.singleServiceBuilderEnabled===true&&window\.JTContract03CheckoutEnabled/);
  assert.match(html,/id="uxJourneyNotice" hidden/);
});
test('user-facing CTAs avoid jargon and correctly describe read-only review stage',()=>{
  assert.match(html,/id="packageBookBtn" disabled>Tinjau pemesanan/);
  assert.match(html,/id="jtBuildQuote" disabled>Cek harga terbaru/);
  assert.match(html,/id="syncBtn"[^>]*>[\s\S]*?Perbarui status pesanan<\/button>/);
  assert.match(html,/Kami akan memeriksa status terbaru ke penyedia/);
  assert.match(html,/id="jtCheckoutCountdown" role="timer" aria-live="off"/);
  assert.match(html,/id="jtCheckoutTimerNotice" role="status" aria-live="polite"/);
  assert.doesNotMatch(html,/>Checkout paket<\/button>/);
  assert.doesNotMatch(html,/Sinkronkan status penyedia/);
  assert.doesNotMatch(html,/source of truth/);
});
test('strict Contract 0.3 UI has only one payment total, no inherited fee and no invented hold',()=>{
  assert.doesNotMatch(html,/jtFacetDiscount|diskon khusus|aturan diskon/i);
  assert.doesNotMatch(packages,/legacyDiscount|diskon paket|Diskon pada perhitungan lama/i);
  assert.match(packages,/function readableQuoteName\(item\)/);
  assert.match(packages,/escapeHTML\(readableQuoteName\(x.item\)\)/);
  assert.doesNotMatch(packages,/<strong>\$\{escapeHTML\(x\.componentId\)\}<\/strong>/);
  assert.match(packages,/Total pembayaran \(simulasi\)/);
  assert.match(packages,/Harga baru diperiksa dan berlaku untuk peninjauan maksimal 5 menit/);
  assert.match(packages,/Stok belum ditahan/);
  assert.doesNotMatch(checkout,/Diskon bundling|Biaya layanan/i);
  assert.doesNotMatch(builder,/Diskon bundling/i);
  assert.match(checkout,/holdProof=data\?\.verifiedBy==='D1_JOURNAL'/);
  assert.match(checkout,/Pilihanmu ditahan/);
  assert.match(checkout,/total[^]*?\(simulasi\)/i);
});
test('provider unavailable is not silently treated as sold out in builder',()=>{
  assert.match(builder,/sedang tidak bisa dihubungi/);
  assert.match(builder,/Stok belum diperiksa/);
  assert.match(builder,/Habis untuk tanggal ini/);
  assert.match(builder,/Disediakan oleh/);
  assert.match(builder,/Lihat lainnya/);
  assert.match(builder,/Maksimal sembilan layanan/);
});
test('reservation/payment status labels remain separate and never infer paid from reservation',()=>{
  const context={};
  runInNewContext(statuses,context);
  const status=context.JTUXStatus;
  assert.equal(status.reservation('reserved'),'Terkonfirmasi');
  assert.equal(status.payment('unpaid'),'Belum dibayar (simulasi)');
  assert.equal(status.payment('paid'),'Dibayar (simulasi)');
  assert.equal(status.payment('refunded'),'Dikembalikan (simulasi)');
  assert.match(status.item({provider:'Hotel',reservationState:'reserved',paymentState:'unpaid'}),/Terkonfirmasi, pembayaran Belum dibayar/);
  assert.match(orders,/Tidak dapat memuat detail reservasi\. Periksa kode akses/);
});
test('audit did not enable production booking via committed configuration',()=>{
  const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
  for(const key of ['BOOKING_ENABLED','INTEROP_HOLDS','INTEROP_PREPARE_ENABLED','INTEROP_CONTRACT03_CHECKOUT_ENABLED','INTEROP_CONTRACT03_PRICING_ENABLED','SINGLE_SERVICE_BUILDER_ENABLED','PRODUCTION_RELEASE_APPROVED'])assert.equal(config.vars[key],'false',key);
  const manifest=JSON.parse(readFileSync(new URL('../docs/contract03-release-evidence.json',import.meta.url),'utf8'));
  assert.equal(manifest.status,'BLOCKED');
  assert.equal(manifest.e2e.filter(x=>x.status==='DEFERRED').length,24);
  assert.equal(manifest.independence.filter(x=>x.status==='PENDING').length,3);
});
