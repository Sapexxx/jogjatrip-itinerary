import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=name=>readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
function browser(){
 const handlers={},main={innerHTML:'',addEventListener:(k,v)=>handlers[k]=v,focus(){}};
 const header={querySelector:()=>({textContent:''})};
 const location={hash:'#/susun'};
 const window={addEventListener:(k,v)=>handlers[k]=v,scrollTo(){}};
 const document={getElementById:id=>id==='demoMain'?main:id==='demoHeader'?header:null,body:{classList:{toggle(){}}}};
 const context={window,document,location,clearInterval(){},setInterval(){return 0},alert(){},fetch(){throw Error('Demo must not call network')},localStorage:{setItem(){throw Error('Demo must not persist guest data')}}};
 runInNewContext(source('hybrid-prompt2-rules.js')+'\n'+source('pdf-demo.js'),context);
 return {html:()=>main.innerHTML,go(route){location.hash='#/'+route;handlers.hashchange()},click(action,value=''){handlers.click({target:{closest:()=>({dataset:{action,value:String(value)},disabled:false})}})},change(field,value='',checked=false){handlers.change({target:{dataset:{field},value,checked}})}};
}
test('PDF demo: scope, fee, hold, consent, partial failure, replacement and change',()=>{
 const b=browser();assert.match(b.html(),/Susun liburan Jogja/);
 b.go('rencana');assert.match(b.html(),/Rp1\.340\.000/);
 b.click('scope','hotel');assert.match(b.html(),/Rp490\.000/);
 b.click('scope','transport');b.click('scope','wisata');assert.match(b.html(),/Simpan rencana saja/);assert.match(b.html(),/Biaya layanan<\/span><strong>Rp0/);
 for(const provider of ['hotel','transport','wisata'])b.click('scope',provider);
 b.click('checkout-custom');b.go('bayar');assert.match(b.html(),/Belum ditahan/);
 b.click('pay-start');assert.doesNotMatch(b.html(),/Konfirmasi pembayaran simulasi/);
 b.change('consent','',true);b.click('pay-start');assert.match(b.html(),/Konfirmasi pembayaran simulasi/);
 b.click('pay-confirm');b.go('pesanan');assert.match(b.html(),/Perlu tindakan/);
 b.click('replace-hotel',1);assert.match(b.html(),/Rp1\.370\.000/);
 b.go('voucher');assert.match(b.html(),/Hotel Sekar/);
 b.go('perubahan');b.click('change','accepted');assert.match(b.html(),/Disetujui/);
 b.go('pesanan');assert.match(b.html(),/Rp1\.500\.000/);
});
test('PDF demo: distinct package routes, consent and blocked dates',()=>{
 const b=browser();b.go('paket/heritage');assert.match(b.html(),/Rp2\.890\.000/);
 assert.match(b.html(),/data-value="25"[^>]+disabled/);
 b.click('pkg-date',19);assert.match(b.html(),/Setujui hotel pengganti/);b.click('pkg-approve');
 b.click('checkout-package','heritage');b.go('bayar');assert.match(b.html(),/Rp2\.930\.000/);
 b.go('paket/keluarga');assert.match(b.html(),/Keluarga Santai/);assert.doesNotMatch(b.html(),/Museum Ullen Sentalu/);
 b.go('paket/pantai');assert.match(b.html(),/Pantai Gunungkidul/);
});
test('PDF demo: hotel and transport filters, single-service checkout',()=>{
 const b=browser();b.go('hotel');assert.match(b.html(),/6 hotel cocok/);b.change('area','Sleman');assert.match(b.html(),/1 hotel cocok/);b.click('hotel-pick',0);b.click('checkout-single','hotel');b.go('bayar');assert.match(b.html(),/Rp590\.000/);assert.doesNotMatch(b.html(),/Sistem Transportasi/);
 b.go('kendaraan');b.change('type','Motor');b.change('driver','Dengan sopir');assert.match(b.html(),/Motor tidak tersedia dengan sopir/);
 b.click('reset-filter','transport');b.click('car-pick',1);b.click('checkout-single','transport');b.go('bayar');assert.match(b.html(),/Rp310\.000/);assert.doesNotMatch(b.html(),/Sistem Hotel/);
});
test('PDF demo: hotel addon default unchecked and skip remains a hotel-only checkout',()=>{
 const b=browser();b.go('hotel-system');assert.match(b.html(),/Rp850\.000/);
 assert.doesNotMatch(b.html(),/data-addon="\d+" checked/);
 b.click('hotel-addon','skip');b.go('bayar');assert.match(b.html(),/Rp850\.000/);assert.doesNotMatch(b.html(),/Sistem Wisata/);
});
test('live and demo entrypoints stay separate and booking guard remains installed',()=>{
 const html=source('index.html'),demo=source('pdf-demo.html');
 assert.match(html,/id="jtLivePrefForm"/);
 assert.doesNotMatch(html,/jt-pdf-preview-entry|href="\/pdf-demo\.html|Pratinjau Itinerary Jogja sesuai PDF/);
 assert.match(html,/src="\/cloudflare-status\.js"/);
 assert.doesNotMatch(demo,/src="\/(?:app|integrated|interop-checkout|cloudflare-status)\.js"/);
 assert.doesNotMatch(source('pdf-demo.js'),/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage)\s*[.(]/);
});

test('Prompt 2: alternative selection is explicit and undo restores exact amount',()=>{
 const b=browser();b.go('rencana');b.click('swap','keraton');assert.match(b.html(),/Pilih alternatif/);assert.match(b.html(),/Rp1\.340\.000/);
 b.click('apply-swap','keraton:0');assert.match(b.html(),/Rp1\.330\.000/);b.click('undo');assert.match(b.html(),/Rp1\.340\.000/);
 b.click('scope','hotel');assert.match(b.html(),/Pesan Hotel lewat kami/);b.click('enable-scope','hotel');assert.match(b.html(),/Rp1\.340\.000/);
 for(const p of ['hotel','transport','wisata'])b.click('scope',p);
 b.click('save-demo');assert.match(b.html(),/Rencana contoh disimpan selama sesi ini/);
});
test('Prompt 2: package fee is disclosed once, hold revoked on consent loss, voucher code is sample only',()=>{
 const b=browser();b.go('paket/heritage');b.click('checkout-package','heritage');b.go('bayar');assert.match(b.html(),/Rp50\.000 \(sudah termasuk paket\)/);assert.match(b.html(),/Rp2\.890\.000/);
 b.change('consent','',true);b.click('pay-start');assert.match(b.html(),/Konfirmasi pembayaran simulasi/);
 b.change('consent','',false);assert.doesNotMatch(b.html(),/Konfirmasi pembayaran simulasi/);
 b.change('consent','',true);b.click('pay-start');b.click('pay-confirm');b.go('voucher');assert.match(b.html(),/HTL-48213/);assert.match(b.html(),/TRX-77310/);assert.match(b.html(),/BUKAN QR RESMI/);b.click('wallet');assert.match(b.html(),/aria-pressed="true">✓ Tambah ke Google Wallet/);
});

test('Prompt 2: closure refunds only the closed attraction, replacement and undo preserve other components',()=>{
 const b=browser();b.go('rencana');b.click('checkout-custom');b.go('bayar');b.change('consent','',true);b.click('pay-start');b.click('pay-confirm');b.go('pesanan');b.click('replace-hotel',1);
 b.go('perubahan');assert.match(b.html(),/Refund Rp20\.000 tercatat/);
 b.go('pesanan');assert.match(b.html(),/Rp1\.350\.000/);
 b.go('perubahan');b.click('change','accepted');b.go('pesanan');assert.match(b.html(),/Rp1\.500\.000/);assert.match(b.html(),/Tebing Breksi/);assert.match(b.html(),/Candi Ratu Boko/);
 b.go('perubahan');b.click('change','pending');b.go('pesanan');assert.match(b.html(),/Rp1\.350\.000/);assert.doesNotMatch(b.html(),/Candi Ratu Boko/);assert.match(b.html(),/Hotel Sekar/);
 b.go('perubahan');b.click('replacement-choice','ijo');b.click('change','accepted');b.go('pesanan');assert.match(b.html(),/Rp1\.400\.000/);assert.match(b.html(),/Candi Ijo/);
});
