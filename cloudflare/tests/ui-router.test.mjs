import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../web/' + p, import.meta.url), 'utf8');

function mountApp(initialHash = '#/susun') {
  const ids = new Map([
    ['appHeader', { innerHTML: '' }],
    ['appMain', { innerHTML: '' }],
    ['appModal', { hidden: true }],
    ['modalTitle', { textContent: '' }],
    ['modalBody', { innerHTML: '' }],
    ['modalCloseBtn', { innerHTML: '', focus() {} }],
    ['appToast', { hidden: true, textContent: '' }]
  ]);

  const listeners = { click: [], change: [], submit: [], keydown: [] };
  const winListeners = { hashchange: [] };

  let currentHash = initialHash;
  const location = {
    get hash() {
      return currentHash;
    },
    set hash(val) {
      const normalized = val.startsWith('#') ? val : '#' + val;
      if (normalized !== currentHash) {
        currentHash = normalized;
        winListeners.hashchange.forEach((fn) => fn());
      }
    }
  };
  const windowObj = {
    location,
    history: {
      replaceState(_s, _t, u) {
        currentHash = u.startsWith('#') ? u : '#' + u;
      }
    },
    scrollTo() {},
    addEventListener(ev, fn) {
      if (winListeners[ev]) winListeners[ev].push(fn);
    }
  };

  const documentObj = {
    activeElement: null,
    getElementById: (id) => ids.get(id) || null,
    addEventListener(ev, fn) {
      if (listeners[ev]) listeners[ev].push(fn);
    }
  };

  const ctx = vm.createContext({
    window: windowObj,
    document: documentObj,
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    JSON
  });
  ctx.window = ctx;
  Object.assign(ctx, windowObj);

  for (const file of ['data.js', 'ui.js', 'screens-main.js', 'screens-extra.js', 'app.js']) {
    vm.runInContext(read(file), ctx, { filename: file });
  }

  function go(hash) {
    location.hash = hash;
    winListeners.hashchange.forEach((fn) => fn());
  }

  return {
    go,
    click(dataset) {
      const el = { dataset, closest: () => ({ dataset }) };
      listeners.click.forEach((fn) => fn({ target: el, preventDefault() {} }));
    },
    change(dataset, value, checked = false) {
      const el = { dataset, value, checked };
      listeners.change.forEach((fn) => fn({ target: el }));
    },
    header: () => ids.get('appHeader').innerHTML,
    main: () => ids.get('appMain').innerHTML,
    data: ctx.ITINERARY_DATA
  };
}

test('all 10 required routes render expected Indonesian screens and key copy', () => {
  const app = mountApp('#/susun');
  assert.match(app.main(), /Susun liburan Jogja tanpa pindah-pindah aplikasi/);
  assert.match(app.main(), /Paket siap pakai/);
  assert.match(app.header(), /Tamu · login nanti saja/);

  app.go('#/rencana');
  assert.match(app.main(), /Rencana 12–14 Des 2026/);
  assert.match(app.main(), /Rp1\.340\.000/);
  assert.match(app.main(), /Rute Hari 1/);
  assert.match(app.main(), /Ilustrasi\. Versi final memakai peta sungguhan/);

  app.go('#/bayar');
  assert.match(app.main(), /Tinjau dan bayar/);
  assert.match(app.main(), /Rincian per penyedia/);
  assert.match(app.main(), /Sistem Hotel, Sistem Wisata, dan Sistem Transportasi/);
  assert.match(app.main(), /id="payNowBtn"[^>]*disabled/);

  app.go('#/pesanan');
  assert.match(app.main(), /Pesanan ORD-991/);
  assert.match(app.main(), /Pembayaran diterima/);
  assert.match(app.main(), /Pilih kamar pengganti/);
  assert.match(app.header(), /Dewi Lestari/);

  app.go('#/voucher');
  assert.match(app.main(), /Bukti pesanan/);
  assert.match(app.main(), /HTL-48213/);
  assert.match(app.main(), /TRX-77310/);
  assert.match(app.main(), /WSA-1201/);
  assert.match(app.main(), /QR contoh/);

  app.go('#/perubahan');
  assert.match(app.main(), /Ada perubahan di Hari 2/);
  assert.match(app.main(), /Candi Ratu Boko/);
  assert.match(app.main(), /Perubahan kecil: otomatis/);

  app.go('#/paket/heritage');
  assert.match(app.main(), /Heritage &amp; Merapi/);
  assert.match(app.main(), /Desember 2026/);
  assert.match(app.main(), /Rp2\.890\.000/);

  app.go('#/hotel');
  assert.match(app.main(), /Pesan hotel saja/);
  assert.match(app.main(), /6 hotel cocok/);

  app.go('#/kendaraan');
  assert.match(app.main(), /Pesan kendaraan saja/);
  assert.match(app.main(), /6 kendaraan cocok/);

  app.go('#/hotel-system');
  assert.match(app.header(), /site-header--hotel/);
  assert.match(app.header(), /Harper Malioboro/);
  assert.match(app.main(), /Selesaikan reservasi kamar/);
  assert.match(app.main(), /Lengkapi perjalanan Anda/);
});

test('interactive behaviors update totals, calendar hotel switches, and hotel-system add-ons', () => {
  const app = mountApp('#/rencana');
  assert.match(app.main(), /Rp1\.340\.000/);

  // Matikan hotel di rencana -> total turun Rp850.000 menjadi Rp490.000, status "Tidak dipesan" muncul
  app.click({ action: 'toggle-include', key: 'hotel' });
  assert.match(app.main(), /Rp490\.000/);
  assert.match(app.main(), /Tidak dipesan/);

  // Pilih tanggal 19 di paket Heritage & Merapi -> banner hotel diganti otomatis muncul
  app.go('#/paket/heritage');
  app.click({ action: 'select-pkg-cal-day', day: '19' });
  assert.match(app.main(), /Hotel diganti otomatis/);
  assert.match(app.main(), /Hotel Sekar Malioboro/);

  // Centang add-on di halaman Sistem Hotel -> total Rp850.000 bertambah Rp30.000 jadi Rp880.000
  app.go('#/hotel-system');
  assert.match(app.main(), /Rp850\.000/);
  app.change({ action: 'toggle-hs-addon', addonId: 'hs-keraton' }, '', true);
  assert.match(app.main(), /Rp880\.000/);

  // Pilih hotel di halaman hotel-only -> checkout menampilkan hotel tersebut
  app.go('#/hotel');
  app.click({ action: 'select-hotel-only', hotelId: 'sekar-malioboro' });
  assert.match(app.main(), /Rp880\.000/);
  app.click({ action: 'checkout-hotel-only' });
  assert.match(app.main(), /Tinjau dan bayar/);
  assert.match(app.main(), /Hotel Sekar Malioboro/);
});
