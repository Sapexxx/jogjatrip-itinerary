import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const web=n=>readFileSync(new URL('../web/'+n,import.meta.url),'utf8');
test('Prompt 6 footer groups navigation, provider attribution and simulation notice without changing transaction behavior',()=>{
 const html=web('index.html'),f=html.match(/<footer class="jt-site-footer"[\s\S]*?<\/footer>/)?.[0];
 assert.ok(f);assert.match(html,/href="\/pages\/footer\.css\?v=20261201"/);
 for(const [route,page] of [['beranda','explore'],['itinerary','journey'],['paket','packages'],['pesanan','orders']])assert.ok(f.includes('href="#/'+route+'" data-page="'+page+'"'));
 for(const provider of ['JogjaStay','JogjaTrans','JogjaWisata'])assert.ok(f.includes(provider));
 assert.match(f,/Pembayaran hanya simulasi/);assert.match(f,/Tidak ada pembayaran uang nyata/);
 assert.doesNotMatch(f,/Built for|Checkout belum aktif|href="https?:|↗|\b(?:hold|quote|interop|offer|sinkronkan)\b/i);
 assert.match(f,/<details class="jt-disclaimer">/);assert.match(f,/aria-label="Navigasi footer"/);
 const css=web('pages/footer.css');assert.match(css,/min-height:44px/);assert.match(css,/@media\(max-width:390px\)/);assert.match(css,/summary:focus-visible/);
});
