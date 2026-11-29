window.JTUI = (function () {
  const ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<path d="m10.29 3.86-8.47 14.11A2 2 0 0 0 3.53 21h16.94a2 2 0 0 0 1.71-3.03L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    minus: '<path d="M5 12h14"/>',
    sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>'
  };

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtRp(amount) {
    const n = Math.round(Number(amount) || 0);
    const abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-Rp' : 'Rp') + abs;
  }

  function fmtTimer(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  function icon(name, extraClass = '') {
    const path = ICONS[name] || ICONS.info;
    return `<svg class="ui-icon ${extraClass}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>`;
  }

  function catLabel(cat) {
    const map = {
      hotel: { cls: 'cat-hotel', text: 'Hotel', ic: 'building' },
      wisata: { cls: 'cat-wisata', text: 'Wisata', ic: 'map-pin' },
      transport: { cls: 'cat-transport', text: 'Transportasi', ic: 'car' }
    };
    const item = map[cat] || map.wisata;
    return `<span class="cat-pill ${item.cls}">${icon(item.ic, 'ui-icon-sm')}<span>${item.text}</span></span>`;
  }

  function statusBadge(text, tone = 'neutral', icName = '') {
    const toneClass = {
      ok: 'badge-ok',
      'ok-outline': 'badge-ok-outline',
      warn: 'badge-warn',
      navy: 'badge-navy',
      'navy-outline': 'badge-navy-outline',
      info: 'badge-info',
      neutral: 'badge-neutral'
    }[tone] || 'badge-neutral';
    const ic = icName ? icon(icName, 'ui-icon-sm') : '';
    return `<span class="status-badge ${toneClass}">${ic}<span>${esc(text)}</span></span>`;
  }

  function banner(tone, title, bodyHtml) {
    const cls = {
      ok: 'banner-ok',
      warn: 'banner-warn',
      info: 'banner-info',
      dashed: 'banner-dashed'
    }[tone] || 'banner-info';
    const ic = tone === 'ok' ? 'check' : tone === 'warn' ? 'alert' : 'info';
    return `<div class="banner ${cls}">${icon(ic)}<div>${title ? `<strong>${esc(title)}</strong> ` : ''}${bodyHtml}</div></div>`;
  }

  function helpCard(orderId, contextLabel) {
    const oid = esc(orderId || 'ORD-991');
    const ctx = esc(contextLabel || 'Pesanan Itinerary Jogja');
    return `
      <div class="card-dashed">
        <div class="stack-sm">
          <div style="display:flex;align-items:flex-start;gap:10px;">
            ${icon('message')}
            <div>
              <p style="font-weight:700;font-size:var(--fs-sm);">Butuh bantuan? Chat WhatsApp kami.</p>
              <p class="field-note">Nomor pesanan dan item terkait terisi otomatis.</p>
            </div>
          </div>
          <button type="button" class="btn btn-neutral btn-sm" data-action="open-wa" data-wa-order="${oid}" data-wa-item="${ctx}">
            ${icon('message', 'ui-icon-sm')}
            <span>Chat WhatsApp (${oid})</span>
          </button>
        </div>
      </div>
    `;
  }

  function sampleQrSvg(code) {
    let hash = 0;
    for (let i = 0; i < code.length; i += 1) {
      hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
    }
    const size = 9;
    let cells = '';
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const isCorner = (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
        const bit = ((hash >> ((r * size + c) % 24)) ^ (r * 3 + c)) & 1;
        if (isCorner || bit === 1) {
          cells += `<rect x="${4 + c * 10}" y="${4 + r * 10}" width="8" height="8" rx="1" fill="currentColor"/>`;
        }
      }
    }
    return `
      <div class="stack-sm" style="align-items:center;">
        <div class="qr-box" role="img" aria-label="QR contoh untuk kode ${esc(code)}">
          <svg viewBox="0 0 98 98" width="106" height="106" style="color:var(--text);" aria-hidden="true">${cells}</svg>
        </div>
        <span class="field-note" style="font-weight:600;">QR contoh</span>
      </div>
    `;
  }

  function renderHeader(route, state) {
    if (route === '/hotel-system') {
      return `
        <header class="site-header site-header--hotel">
          <div class="site-header-inner">
            <a href="#/hotel-system" class="brand-link">
              <span class="brand-mark" aria-hidden="true">HM</span>
              <span>Harper Malioboro</span>
            </a>
            <nav class="main-nav" aria-label="Menu Sistem Hotel">
              <a href="#/hotel-system" class="nav-link" data-action="hotel-nav-info">Kamar</a>
              <a href="#/hotel-system" class="nav-link" data-action="hotel-nav-info">Fasilitas</a>
              <a href="#/hotel-system" class="nav-link is-active" aria-current="page">Reservasi</a>
            </nav>
            <a href="#/susun" class="btn btn-neutral btn-sm">
              ${icon('arrow-left', 'ui-icon-sm')}
              <span>Kembali ke Itinerary Jogja</span>
            </a>
          </div>
        </header>
      `;
    }

    const susunActive = ['/susun', '/rencana', '/bayar', '/hotel', '/kendaraan'].includes(route);
    const paketActive = route === '/paket/heritage';
    const pesananActive = ['/pesanan', '/voucher', '/perubahan'].includes(route);

    const accountLabel = state.loggedIn
      ? `${icon('check', 'ui-icon-sm')}<span>${esc(state.user.name)}</span>`
      : `${icon('user', 'ui-icon-sm')}<span>Tamu · login nanti saja</span>`;

    return `
      <header class="site-header">
        <div class="site-header-inner">
          <a href="#/susun" class="brand-link">
            <span class="brand-mark" aria-hidden="true">IJ</span>
            <span>Itinerary Jogja</span>
          </a>
          <nav class="main-nav" aria-label="Navigasi utama">
            <a href="#/susun" class="nav-link ${susunActive ? 'is-active' : ''}" ${susunActive ? 'aria-current="page"' : ''}>Susun rencana</a>
            <a href="#/paket/heritage" class="nav-link ${paketActive ? 'is-active' : ''}" ${paketActive ? 'aria-current="page"' : ''}>Paket</a>
            <a href="#/pesanan" class="nav-link ${pesananActive ? 'is-active' : ''}" ${pesananActive ? 'aria-current="page"' : ''}>Pesanan saya</a>
          </nav>
          <button type="button" class="account-pill ${state.loggedIn ? 'is-logged-in' : ''}" data-action="open-login-modal" aria-label="${state.loggedIn ? 'Akun masuk: ' + esc(state.user.name) : 'Status tamu: masuk atau daftar nanti'}">
            ${accountLabel}
          </button>
        </div>
      </header>
    `;
  }

  return {
    esc,
    fmtRp,
    fmtTimer,
    icon,
    catLabel,
    statusBadge,
    banner,
    helpCard,
    sampleQrSvg,
    renderHeader
  };
})();
