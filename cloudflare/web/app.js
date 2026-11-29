(function () {
  const DATA = window.ITINERARY_DATA;
  const UI = window.JTUI;
  const MainScreens = window.JTScreensMain;
  const ExtraScreens = window.JTScreensExtra;

  const VALID_ROUTES = [
    '/susun',
    '/rencana',
    '/bayar',
    '/pesanan',
    '/voucher',
    '/perubahan',
    '/paket/heritage',
    '/hotel',
    '/kendaraan',
    '/hotel-system'
  ];

  // State hanya disimpan di memori (tanpa penyimpanan lokal browser)
  const state = {
    loggedIn: false,
    user: { ...DATA.meta.sampleUser },
    form: {
      dateId: '12-14',
      participants: DATA.meta.defaultParticipants,
      budget: DATA.meta.defaultBudget,
      included: { hotel: true, transport: true, wisata: true },
      interests: ['Sejarah & Budaya', 'Alam & Pemandangan'],
      vehicleMode: 'motor',
      arrival: DATA.meta.arrivalText
    },
    activePlanDay: 1,
    planDays: JSON.parse(JSON.stringify(DATA.planDays)),
    gunungkidulAltSelected: false,
    packageDetail: {
      activeDay: 1,
      selectedDay: 12,
      hotelId: 'harper'
    },
    hotelFilter: {
      area: 'Semua',
      maxPrice: 'all',
      facilities: [],
      sort: 'cheapest'
    },
    selectedHotelId: null,
    compareHotelIds: [],
    vehicleFilter: {
      kind: 'Semua',
      rentalMode: 'Semua',
      transmission: 'Semua',
      handover: 'Stasiun Tugu'
    },
    selectedVehicleId: null,
    hotelSystemAddOns: [],
    checkout: {
      origin: 'rencana', // 'rencana' | 'paket' | 'hotel' | 'kendaraan' | 'paket-gunungkidul'
      paymentMethod: 'qris',
      consentRequired: false,
      consentPromo: false,
      holdActive: false,
      holdSecondsLeft: 15 * 60,
      processing: false,
      errors: {}
    },
    order: {
      paidAmount: 1340000,
      paidMethodLabel: 'QRIS',
      hotelIssueState: 'pending', // 'pending' | 'replaced' | 'refunded'
      selectedReplacementId: 'sekar',
      holdSecondsLeft: 30 * 60,
      timeline: JSON.parse(JSON.stringify(DATA.orderSimulation.initialTimeline))
    },
    voucherSelectedWisata: 'keraton',
    day2Change: {
      decision: 'pending', // 'pending' | 'accepted' | 'declined'
      selectedAltId: 'ratu-boko',
      minorUndone: false
    }
  };

  let holdTimerId = null;
  let orderHoldTimerId = null;
  let toastTimerId = null;
  let lastFocusedEl = null;

  function parseRoute() {
    const raw = (window.location.hash || '#/susun').replace(/^#/, '');
    const [pathPart] = raw.split('?');
    return VALID_ROUTES.includes(pathPart) ? pathPart : '/susun';
  }

  function navigate(route) {
    const target = '#' + route;
    if (window.location.hash === target) {
      render();
    } else {
      window.location.hash = target;
    }
  }

  function showToast(msg) {
    const el = document.getElementById('appToast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimerId);
    toastTimerId = setTimeout(() => {
      el.hidden = true;
    }, 3200);
  }

  function openModal(title, bodyHtml) {
    lastFocusedEl = document.activeElement;
    const modal = document.getElementById('appModal');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    const closeBtn = document.getElementById('modalCloseBtn');
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    closeBtn.innerHTML = UI.icon('close', 'ui-icon-sm');
    modal.hidden = false;
    closeBtn.focus();
  }

  function closeModal() {
    const modal = document.getElementById('appModal');
    modal.hidden = true;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function calcPlanTotals() {
    let hotel = 0;
    let transport = 0;
    let wisata = 0;
    let wisataCount = 0;

    state.planDays.forEach((day) => {
      day.items.forEach((it) => {
        if (!state.form.included[it.category]) return;
        if (it.category === 'hotel') hotel += it.price;
        if (it.category === 'transport') transport += it.price;
        if (it.category === 'wisata') {
          wisata += it.price;
          wisataCount += 1;
        }
      });
    });

    const hasAnyItem = state.form.included.hotel || state.form.included.transport || state.form.included.wisata;
    const serviceFee = hasAnyItem ? DATA.meta.serviceFee : 0;
    return {
      hotel,
      transport,
      wisata,
      wisataCount,
      serviceFee,
      hasAnyItem,
      total: hotel + transport + wisata + serviceFee
    };
  }

  function buildCheckoutPayload() {
    const origin = state.checkout.origin;
    const providers = [];
    let serviceFee = 0;

    if (origin === 'paket') {
      const pkg = DATA.heritageDetail;
      const calCell = pkg.calendarDec2026.find((c) => c.day === state.packageDetail.selectedDay) || pkg.calendarDec2026[11];
      const hotelOpt = pkg.hotelSwapOptions.find((h) => h.id === state.packageDetail.hotelId) || pkg.hotelSwapOptions[0];
      const total = (calCell.price || 2890000) + hotelOpt.diff;
      const dateSpan = `${calCell.day}–${calCell.day + 2} Des 2026`;
      const hotelPrice = 850000 + hotelOpt.diff;
      const transportPrice = 1860000;
      const wisataPrice = total - hotelPrice - transportPrice;

      providers.push(
        {
          category: 'transport',
          systemName: DATA.providers.transport.systemName,
          policy: DATA.providers.transport.cancelPolicy,
          subtotal: transportPrice,
          items: [{ name: 'Toyota Avanza + sopir + BBM (3 hari)', dateText: dateSpan, price: transportPrice }]
        },
        {
          category: 'wisata',
          systemName: DATA.providers.wisata.systemName,
          policy: DATA.providers.wisata.cancelPolicy,
          subtotal: wisataPrice,
          items: [{ name: '4 tiket destinasi paket Heritage & Merapi (2 dewasa)', dateText: dateSpan, price: wisataPrice }]
        },
        {
          category: 'hotel',
          systemName: DATA.providers.hotel.systemName,
          policy: DATA.providers.hotel.cancelPolicy,
          subtotal: hotelPrice,
          items: [{ name: `${calCell.state === 'warn' ? 'Hotel Sekar Malioboro (otomatis)' : hotelOpt.name} · 2 malam`, dateText: dateSpan, price: hotelPrice }]
        }
      );
      return { backHash: '#/paket/heritage', backLabel: 'Kembali ke paket', providers, serviceFee: 0, total };
    }

    if (origin === 'paket-gunungkidul') {
      providers.push(
        {
          category: 'transport',
          systemName: DATA.providers.transport.systemName,
          policy: DATA.providers.transport.cancelPolicy,
          subtotal: 1240000,
          items: [{ name: 'MPV + sopir (2 hari)', dateText: '19–21 Des 2026', price: 1240000 }]
        },
        {
          category: 'hotel',
          systemName: DATA.providers.hotel.systemName,
          policy: DATA.providers.hotel.cancelPolicy,
          subtotal: 580000,
          items: [{ name: 'Penginapan pantai (1 malam, 2 dewasa)', dateText: '19–20 Des 2026', price: 580000 }]
        },
        {
          category: 'wisata',
          systemName: DATA.providers.wisata.systemName,
          policy: DATA.providers.wisata.cancelPolicy,
          subtotal: 160000,
          items: [{ name: 'Tiket Pantai Indrayanti, Goa Pindul, HeHa Sky View', dateText: '19–21 Des 2026', price: 160000 }]
        }
      );
      return { backHash: '#/susun', backLabel: 'Kembali ke paket', providers, serviceFee: 0, total: 1980000 };
    }

    if (origin === 'hotel') {
      const h = DATA.hotelsOnly.find((x) => x.id === state.selectedHotelId) || DATA.hotelsOnly[3];
      const total = h.pricePerNight * 2;
      providers.push({
        category: 'hotel',
        systemName: DATA.providers.hotel.systemName,
        policy: DATA.providers.hotel.cancelPolicy,
        subtotal: total,
        items: [{ name: `${h.name} · 1 kamar standar (2 malam)`, dateText: '12–14 Des 2026', price: total }]
      });
      return { backHash: '#/hotel', backLabel: 'Kembali ke daftar hotel', providers, serviceFee: 0, total };
    }

    if (origin === 'kendaraan') {
      const v = DATA.vehiclesOnly.find((x) => x.id === state.selectedVehicleId) || DATA.vehiclesOnly[1];
      const total = v.pricePerDay * 3;
      providers.push({
        category: 'transport',
        systemName: DATA.providers.transport.systemName,
        policy: DATA.providers.transport.cancelPolicy,
        subtotal: total,
        items: [{ name: `${v.name} · 3 hari (${v.rentalMode}, serah terima ${state.vehicleFilter.handover})`, dateText: '12–14 Des 2026', price: total }]
      });
      return { backHash: '#/kendaraan', backLabel: 'Kembali ke daftar kendaraan', providers, serviceFee: 0, total };
    }

    // Default: jalur rencana susun sendiri
    const dateOpt = DATA.dateOptions.find((d) => d.id === state.form.dateId) || DATA.dateOptions[0];
    const calc = calcPlanTotals();
    serviceFee = calc.serviceFee;

    if (state.form.included.hotel) {
      providers.push({
        category: 'hotel',
        systemName: DATA.providers.hotel.systemName,
        policy: DATA.providers.hotel.cancelPolicy,
        subtotal: calc.hotel,
        items: [{ name: 'Harper Malioboro Yogyakarta · 1 kamar (2 malam)', dateText: dateOpt.short, price: calc.hotel }]
      });
    }
    if (state.form.included.wisata) {
      const wItems = [];
      state.planDays.forEach((d) => {
        d.items.forEach((it) => {
          if (it.category === 'wisata') {
            wItems.push({ name: `${it.title} (${it.unitLabel})`, dateText: d.dateLabel, price: it.price });
          }
        });
      });
      providers.push({
        category: 'wisata',
        systemName: DATA.providers.wisata.systemName,
        policy: DATA.providers.wisata.cancelPolicy,
        subtotal: calc.wisata,
        items: wItems
      });
    }
    if (state.form.included.transport) {
      const tItem = state.planDays[0].items[0];
      providers.push({
        category: 'transport',
        systemName: DATA.providers.transport.systemName,
        policy: DATA.providers.transport.cancelPolicy,
        subtotal: calc.transport,
        items: [{ name: tItem.title, dateText: dateOpt.short, price: calc.transport }]
      });
    }

    return {
      backHash: '#/rencana',
      backLabel: 'Kembali ke rencana',
      providers,
      serviceFee,
      total: calc.total
    };
  }

  function startPayHoldCountdown() {
    state.checkout.holdActive = true;
    state.checkout.holdSecondsLeft = 15 * 60;
    clearInterval(holdTimerId);
    holdTimerId = setInterval(() => {
      if (state.checkout.holdSecondsLeft > 0) {
        state.checkout.holdSecondsLeft -= 1;
        if (parseRoute() === '/bayar') render();
      } else {
        clearInterval(holdTimerId);
      }
    }, 1000);
  }

  function ensureOrderCountdown() {
    if (state.order.hotelIssueState !== 'pending') {
      clearInterval(orderHoldTimerId);
      orderHoldTimerId = null;
      return;
    }
    if (orderHoldTimerId) return;
    orderHoldTimerId = setInterval(() => {
      if (state.order.hotelIssueState !== 'pending') {
        clearInterval(orderHoldTimerId);
        orderHoldTimerId = null;
        return;
      }
      if (state.order.holdSecondsLeft > 0) {
        state.order.holdSecondsLeft -= 1;
        if (parseRoute() === '/pesanan') render();
      }
    }, 1000);
  }

  function applyVehicleModeToPlan() {
    const vMode = DATA.vehicleModes.find((v) => v.id === state.form.vehicleMode) || DATA.vehicleModes[0];
    const d1 = state.planDays[0];
    const d3 = state.planDays[2];
    if (d1 && d1.items[0]) {
      d1.items[0].title = vMode.itemTitle;
      d1.items[0].description = vMode.detail;
      d1.items[0].price = vMode.price;
      d1.items[0].meta = 'Disediakan oleh Sistem Transportasi · ' + vMode.meta;
      d1.items[0].reason = vMode.reason;
    }
    if (d3 && d3.items[1]) {
      d3.items[1].title = `Kembalikan kendaraan (${vMode.vehicleName.split(' · ')[0]})`;
    }
  }

  function validateCheckoutGuest() {
    const errs = {};
    if (!state.user.name.trim()) errs.name = 'Nama lengkap wajib diisi sesuai KTP/paspor.';
    if (!state.user.email.trim() || !state.user.email.includes('@')) errs.email = 'Masukkan alamat email yang valid.';
    if (!state.user.phone.trim()) errs.phone = 'Nomor WhatsApp wajib diisi untuk kabar perubahan.';
    if (!state.checkout.consentRequired) errs.consent = 'Centang persetujuan wajib untuk melanjutkan.';
    state.checkout.errors = errs;
    return Object.keys(errs).length === 0;
  }

  function processPaymentFlow() {
    const payload = buildCheckoutPayload();
    const methodObj = DATA.paymentMethods.find((m) => m.id === state.checkout.paymentMethod) || DATA.paymentMethods[0];
    startPayHoldCountdown();
    state.checkout.processing = true;
    render();

    setTimeout(() => {
      state.checkout.processing = false;
      state.order.paidAmount = payload.total;
      state.order.paidMethodLabel = methodObj.title;
      state.order.hotelIssueState = 'pending';
      state.order.holdSecondsLeft = 30 * 60;
      state.order.timeline = JSON.parse(JSON.stringify(DATA.orderSimulation.initialTimeline));
      state.order.timeline[0].text = `Pembayaran ${methodObj.title} ${UI.fmtRp(payload.total)} diterima`;
      navigate('/pesanan');
    }, 650);
  }

  function openLoginModal(onComplete) {
    openModal('Masuk atau daftar', `
      <form id="loginModalForm" class="stack-sm">
        <p class="field-note">Masuk diperlukan sebelum membayar agar voucher dan kabar perubahan jadwal tersimpan ke akun Anda.</p>
        <div class="field">
          <label class="field-label" for="loginName">Nama lengkap</label>
          <input id="loginName" class="field-input" type="text" value="${UI.esc(state.user.name)}" required>
        </div>
        <div class="field">
          <label class="field-label" for="loginEmail">Email</label>
          <input id="loginEmail" class="field-input" type="email" value="${UI.esc(state.user.email)}" required>
        </div>
        <div class="field">
          <label class="field-label" for="loginPhone">WhatsApp</label>
          <input id="loginPhone" class="field-input" type="tel" value="${UI.esc(state.user.phone)}" required>
        </div>
        <div class="btn-group" style="margin-top:var(--space-2);">
          <button type="submit" class="btn btn-primary btn-wide">Masuk sebagai ${UI.esc(state.user.name)}</button>
        </div>
      </form>
    `);

    const form = document.getElementById('loginModalForm');
    if (form) {
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const n = document.getElementById('loginName').value.trim() || DATA.meta.sampleUser.name;
        const e = document.getElementById('loginEmail').value.trim() || DATA.meta.sampleUser.email;
        const p = document.getElementById('loginPhone').value.trim() || DATA.meta.sampleUser.phone;
        state.user = { name: n, email: e, phone: p };
        state.loggedIn = true;
        closeModal();
        showToast(`Masuk sebagai ${n}`);
        render();
        if (typeof onComplete === 'function') onComplete();
      });
    }
  }

  function render() {
    const route = parseRoute();
    const headerEl = document.getElementById('appHeader');
    const mainEl = document.getElementById('appMain');

    if (route === '/pesanan') {
      state.loggedIn = true;
      ensureOrderCountdown();
    } else if (route === '/voucher' || route === '/perubahan') {
      state.loggedIn = true;
    }

    headerEl.innerHTML = UI.renderHeader(route, state);

    let html = '';
    if (route === '/susun') {
      html = MainScreens.renderHome(state, DATA);
    } else if (route === '/rencana') {
      html = MainScreens.renderPlan(state, DATA, calcPlanTotals());
    } else if (route === '/bayar') {
      html = MainScreens.renderCheckout(state, DATA, buildCheckoutPayload());
    } else if (route === '/pesanan') {
      html = MainScreens.renderOrderStatus(state, DATA);
    } else if (route === '/voucher') {
      html = MainScreens.renderVouchers(state, DATA);
    } else if (route === '/perubahan') {
      html = ExtraScreens.renderDay2Change(state, DATA);
    } else if (route === '/paket/heritage') {
      html = ExtraScreens.renderPackageDetail(state, DATA);
    } else if (route === '/hotel') {
      html = ExtraScreens.renderHotelsOnly(state, DATA);
    } else if (route === '/kendaraan') {
      html = ExtraScreens.renderVehiclesOnly(state, DATA);
    } else if (route === '/hotel-system') {
      html = ExtraScreens.renderHotelSystem(state, DATA);
    }

    mainEl.innerHTML = html;
  }

  // Event delegation
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) {
      if (e.target.id === 'appModal' || e.target.closest('#modalCloseBtn')) {
        closeModal();
      }
      return;
    }

    const action = target.dataset.action;

    if (action === 'scroll-packages') {
      e.preventDefault();
      const el = document.getElementById('paketSiapPakai');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (action === 'back-to-packages') {
      e.preventDefault();
      navigate('/susun');
      setTimeout(() => {
        const el = document.getElementById('paketSiapPakai');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }

    if (action === 'open-login-modal') {
      openLoginModal();
      return;
    }

    if (action === 'open-wa') {
      const orderId = target.dataset.waOrder || 'ORD-991';
      const item = target.dataset.waItem || 'Pesanan';
      openModal('Chat WhatsApp Bantuan', `
        <div class="stack-sm">
          <p class="field-note">Pesan berikut terisi otomatis saat Anda membuka WhatsApp tim Itinerary Jogja:</p>
          <div class="card-soft-cream" style="font-size:var(--fs-sm);">
            "Halo Tim Itinerary Jogja, saya butuh bantuan untuk pesanan <strong>${UI.esc(orderId)}</strong> terkait: <strong>${UI.esc(item)}</strong>."
          </div>
          <button type="button" class="btn btn-primary" data-action="close-modal-toast" data-msg="Simulasi: jendela WhatsApp dibuka dengan nomor pesanan ${UI.esc(orderId)}.">Buka WhatsApp (simulasi)</button>
        </div>
      `);
      return;
    }

    if (action === 'close-modal-toast') {
      const msg = target.dataset.msg || 'Selesai.';
      closeModal();
      showToast(msg);
      return;
    }

    // Home actions
    if (action === 'toggle-interest') {
      const val = target.dataset.value;
      const idx = state.form.interests.indexOf(val);
      if (idx >= 0) state.form.interests.splice(idx, 1);
      else state.form.interests.push(val);
      render();
      return;
    }

    if (action === 'toggle-include') {
      const k = target.dataset.key;
      state.form.included[k] = !state.form.included[k];
      render();
      return;
    }

    if (action === 'select-vehicle-mode') {
      state.form.vehicleMode = target.dataset.value;
      applyVehicleModeToPlan();
      render();
      return;
    }

    if (action === 'select-alt-package-date') {
      state.gunungkidulAltSelected = true;
      render();
      showToast('Tanggal 19–21 Des dipilih untuk Pantai Gunungkidul.');
      return;
    }

    if (action === 'book-gunungkidul-alt') {
      state.checkout.origin = 'paket-gunungkidul';
      state.checkout.holdActive = false;
      navigate('/bayar');
      return;
    }

    if (action === 'open-package') {
      state.packageDetail.activeDay = 1;
      return;
    }

    // Plan actions (Screen B)
    if (action === 'select-plan-day') {
      state.activePlanDay = Number(target.dataset.day);
      render();
      return;
    }

    if (action === 'open-replace-wisata') {
      const itemId = target.dataset.itemId;
      const group = target.dataset.altGroup;
      const alternatives = DATA.wisataAlternatives[group] || [];
      let currentItem = null;
      state.planDays.forEach((d) => {
        const found = d.items.find((x) => x.id === itemId);
        if (found) currentItem = found;
      });
      const currentPrice = currentItem ? currentItem.price : 0;

      openModal('Ganti pilihan wisata', `
        <p class="field-note" style="margin-bottom:var(--space-3);">Diurutkan dari jarak terdekat. Penggantian langsung memperbarui total.</p>
        <div class="stack-sm">
          ${alternatives.map((alt, i) => {
            const diff = alt.price - currentPrice;
            const diffText = diff === 0 ? 'Harga sama' : diff > 0 ? `+${UI.fmtRp(diff)}` : UI.fmtRp(diff);
            const isCurrent = currentItem && currentItem.title === alt.title;
            return `
              <div class="card card-compact ${isCurrent ? 'card-soft-blue' : ''}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div class="stack-sm" style="gap:4px;">
                  <p style="font-weight:700;">${UI.esc(alt.title)}</p>
                  <p class="field-note">${UI.esc(alt.description)}</p>
                  <p class="field-note">${String(alt.distanceKm).replace('.', ',')} km (±${alt.distanceMin} mnt) · Kuota ${alt.quota} · ${UI.esc(diffText)}</p>
                </div>
                <button type="button" class="btn ${isCurrent ? 'btn-neutral' : 'btn-primary'} btn-sm" data-action="apply-wisata-alt" data-item-id="${UI.esc(itemId)}" data-group="${UI.esc(group)}" data-idx="${i}" ${isCurrent ? 'disabled' : ''}>
                  ${isCurrent ? 'Dipilih' : 'Pilih'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `);
      return;
    }

    if (action === 'apply-wisata-alt') {
      const itemId = target.dataset.itemId;
      const group = target.dataset.group;
      const idx = Number(target.dataset.idx);
      const alt = (DATA.wisataAlternatives[group] || [])[idx];
      if (alt) {
        state.planDays.forEach((d) => {
          const item = d.items.find((x) => x.id === itemId);
          if (item) {
            item.title = alt.title;
            item.description = alt.description;
            item.price = alt.price;
            item.meta = `Disediakan oleh Sistem Wisata · Kuota ${alt.quota} · diperbarui ${DATA.meta.updatedAtLabel}`;
            item.reason = alt.reason;
          }
        });
        closeModal();
        showToast(`Diganti ke ${alt.title}`);
        render();
      }
      return;
    }

    if (action === 'go-checkout-plan') {
      state.checkout.origin = 'rencana';
      state.checkout.holdActive = false;
      state.checkout.errors = {};
      navigate('/bayar');
      return;
    }

    // Checkout actions (Screen C)
    if (action === 'submit-payment') {
      if (!validateCheckoutGuest()) {
        render();
        return;
      }
      if (!state.loggedIn) {
        openLoginModal(() => {
          processPaymentFlow();
        });
      } else {
        processPaymentFlow();
      }
      return;
    }

    // Order status actions (Screen D)
    if (action === 'confirm-replacement-room') {
      const room = DATA.orderSimulation.replacementRooms.find((r) => r.id === state.order.selectedReplacementId) || DATA.orderSimulation.replacementRooms[0];
      state.order.hotelIssueState = 'replaced';
      state.order.timeline.push({
        time: '14.45',
        text: `Anda memilih kamar pengganti: ${room.name} (${room.diffLabel}). Sistem Hotel menerbitkan voucher.`
      });
      clearInterval(orderHoldTimerId);
      orderHoldTimerId = null;
      navigate('/voucher');
      return;
    }

    if (action === 'cancel-hotel-refund') {
      openModal('Konfirmasi pembatalan kamar', `
        <div class="stack-sm">
          <p>Anda akan membatalkan pesanan kamar Harper Malioboro dan memproses <strong>refund Rp850.000</strong> ke QRIS asal (perkiraan hingga 7 hari, contoh kebijakan).</p>
          <p class="field-note">Tiket wisata (4 tempat) dan sewa motor Yamaha NMAX 155 Anda tetap aktif dan aman.</p>
          <div class="btn-group" style="margin-top:var(--space-2);">
            <button type="button" class="btn btn-primary" data-action="confirm-hotel-refund">Ya, batalkan kamar saja</button>
            <button type="button" class="btn btn-neutral" data-action="close-modal-only">Kembali</button>
          </div>
        </div>
      `);
      return;
    }

    if (action === 'confirm-hotel-refund') {
      state.order.hotelIssueState = 'refunded';
      state.order.timeline.push({
        time: '14.45',
        text: 'Kamar hotel dibatalkan. Refund Rp850.000 diproses ke QRIS asal. Tiket wisata & motor tetap aktif.'
      });
      clearInterval(orderHoldTimerId);
      orderHoldTimerId = null;
      closeModal();
      showToast('Refund kamar Rp850.000 diproses.');
      render();
      return;
    }

    if (action === 'close-modal-only') {
      closeModal();
      return;
    }

    if (action === 'reset-order-sim') {
      state.order.hotelIssueState = 'pending';
      state.order.selectedReplacementId = 'sekar';
      state.order.holdSecondsLeft = 30 * 60;
      state.order.timeline = JSON.parse(JSON.stringify(DATA.orderSimulation.initialTimeline));
      showToast('Simulasi status pesanan diulang.');
      render();
      return;
    }

    // Voucher actions (Screen E)
    if (action === 'select-wisata-voucher') {
      state.voucherSelectedWisata = target.dataset.ticketId;
      render();
      return;
    }

    if (action === 'wallet-add') {
      showToast('Simulasi: 6 voucher ditambahkan ke Google Wallet.');
      return;
    }

    if (action === 'share-vouchers') {
      openModal('Bagikan ke teman seperjalanan', `
        <div class="stack-sm">
          <p class="field-note">Tautan khusus tampilan voucher (hanya baca, tanpa akses ubah pesanan):</p>
          <div class="card-soft-cream" style="font-size:var(--fs-sm);word-break:break-all;">
            https://itineraryjogja.contoh/voucher/ORD-991-tamu
          </div>
          <button type="button" class="btn btn-primary" data-action="close-modal-toast" data-msg="Tautan voucher disalin (simulasi).">Salin tautan</button>
        </div>
      `);
      return;
    }

    // Day 2 Change actions (Screen F)
    if (action === 'day2-accept') {
      state.day2Change.decision = 'accepted';
      showToast('Pengganti Hari 2 disetujui.');
      render();
      return;
    }

    if (action === 'day2-decline') {
      state.day2Change.decision = 'declined';
      showToast('Rencana asli dipertahankan; refund Rp20.000 dicatat.');
      render();
      return;
    }

    if (action === 'day2-alternatives') {
      openModal('Alternatif lain di radius 5 km', `
        <div class="stack-sm">
          ${DATA.day2Change.alternatives.map((a) => `
            <div class="card card-compact ${state.day2Change.selectedAltId === a.id ? 'card-soft-blue' : ''}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
              <div>
                <p style="font-weight:700;">${UI.esc(a.name)}</p>
                <p class="field-note">${UI.esc(a.distance)} · kuota ${a.quota}</p>
                <p style="font-size:var(--fs-xs);font-weight:600;color:var(--primary);margin-top:4px;">${UI.esc(a.diffText)}</p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-action="pick-day2-alt" data-alt-id="${a.id}">Pilih</button>
            </div>
          `).join('')}
        </div>
      `);
      return;
    }

    if (action === 'pick-day2-alt') {
      state.day2Change.selectedAltId = target.dataset.altId;
      state.day2Change.decision = 'pending';
      closeModal();
      render();
      return;
    }

    if (action === 'toggle-minor-undo') {
      state.day2Change.minorUndone = !state.day2Change.minorUndone;
      showToast(state.day2Change.minorUndone ? 'Pergeseran jam diurungkan ke 11.00 WIB.' : 'Pengembalian motor digeser ke 11.15 WIB.');
      render();
      return;
    }

    // Package Detail actions (Screen G)
    if (action === 'select-pkg-day') {
      state.packageDetail.activeDay = Number(target.dataset.day);
      render();
      return;
    }

    if (action === 'select-pkg-cal-day') {
      state.packageDetail.selectedDay = Number(target.dataset.day);
      render();
      return;
    }

    if (action === 'open-pkg-hotel-swap') {
      openModal('Tukar hotel bintang setara', `
        <div class="stack-sm">
          ${DATA.heritageDetail.hotelSwapOptions.map((h) => {
            const active = state.packageDetail.hotelId === h.id;
            const diffText = h.diff === 0 ? 'Termasuk paket' : h.diff > 0 ? `Tambah ${UI.fmtRp(h.diff)}` : `Hemat ${UI.fmtRp(Math.abs(h.diff))}`;
            return `
              <div class="card card-compact ${active ? 'card-soft-blue' : ''}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
                <div>
                  <p style="font-weight:700;">${UI.esc(h.name)}</p>
                  <p class="field-note">Bintang ${h.stars} · ${UI.esc(h.distance)} · ${UI.esc(h.note)}</p>
                  <p style="font-size:var(--fs-xs);font-weight:700;color:var(--primary);margin-top:4px;">${UI.esc(diffText)}</p>
                </div>
                <button type="button" class="btn ${active ? 'btn-neutral' : 'btn-primary'} btn-sm" data-action="apply-pkg-hotel" data-hotel-id="${h.id}" ${active ? 'disabled' : ''}>
                  ${active ? 'Dipilih' : 'Pilih'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `);
      return;
    }

    if (action === 'apply-pkg-hotel') {
      state.packageDetail.hotelId = target.dataset.hotelId;
      closeModal();
      showToast('Hotel paket diperbarui.');
      render();
      return;
    }

    if (action === 'book-package') {
      state.checkout.origin = 'paket';
      state.checkout.holdActive = false;
      state.checkout.errors = {};
      navigate('/bayar');
      return;
    }

    // Hotels only (Screen H)
    if (action === 'hotel-filter-area') {
      state.hotelFilter.area = target.dataset.value;
      render();
      return;
    }

    if (action === 'hotel-filter-price') {
      state.hotelFilter.maxPrice = target.dataset.value;
      render();
      return;
    }

    if (action === 'hotel-filter-fac') {
      const val = target.dataset.value;
      const idx = state.hotelFilter.facilities.indexOf(val);
      if (idx >= 0) state.hotelFilter.facilities.splice(idx, 1);
      else state.hotelFilter.facilities.push(val);
      render();
      return;
    }

    if (action === 'hotel-cycle-sort') {
      const order = ['cheapest', 'nearest', 'stars'];
      const next = order[(order.indexOf(state.hotelFilter.sort) + 1) % order.length];
      state.hotelFilter.sort = next;
      render();
      return;
    }

    if (action === 'hotel-reset-filter') {
      state.hotelFilter = { area: 'Semua', maxPrice: 'all', facilities: [], sort: 'cheapest' };
      render();
      return;
    }

    if (action === 'select-hotel-only') {
      state.selectedHotelId = target.dataset.hotelId;
      render();
      return;
    }

    if (action === 'clear-compare') {
      state.compareHotelIds = [];
      render();
      return;
    }

    if (action === 'open-compare-modal') {
      const list = DATA.hotelsOnly.filter((h) => state.compareHotelIds.includes(h.id));
      openModal('Perbandingan hotel terpilih', `
        <div class="stack-sm">
          ${list.map((h) => `
            <div class="card card-compact">
              <p style="font-weight:700;">${UI.esc(h.name)} (Bintang ${h.stars})</p>
              <p class="field-note">${UI.esc(h.area)} · ${UI.esc(h.distanceText)} · Sisa ${h.roomsLeft} kamar</p>
              <p class="field-note" style="color:var(--text);">${UI.esc(h.facilitiesText)}</p>
              <p style="font-weight:700;margin-top:4px;">${UI.fmtRp(h.pricePerNight)}/malam (Total 2 malam: ${UI.fmtRp(h.pricePerNight * 2)})</p>
            </div>
          `).join('')}
        </div>
      `);
      return;
    }

    if (action === 'checkout-hotel-only') {
      state.checkout.origin = 'hotel';
      state.checkout.holdActive = false;
      state.checkout.errors = {};
      navigate('/bayar');
      return;
    }

    // Vehicles only (Screen I)
    if (action === 'veh-filter') {
      state.vehicleFilter[target.dataset.key] = target.dataset.value;
      render();
      return;
    }

    if (action === 'veh-reset-filter') {
      state.vehicleFilter = { kind: 'Semua', rentalMode: 'Semua', transmission: 'Semua', handover: 'Stasiun Tugu' };
      render();
      return;
    }

    if (action === 'select-vehicle-only') {
      state.selectedVehicleId = target.dataset.vehicleId;
      render();
      return;
    }

    if (action === 'checkout-vehicle-only') {
      state.checkout.origin = 'kendaraan';
      state.checkout.holdActive = false;
      state.checkout.errors = {};
      navigate('/bayar');
      return;
    }

    // Hotel system (Screen J)
    if (action === 'hotel-nav-info') {
      e.preventDefault();
      showToast('Anda sedang berada di halaman simulasi Sistem Hotel (Harper Malioboro).');
      return;
    }

    if (action === 'hs-skip-pay') {
      state.hotelSystemAddOns = [];
      render();
      showToast('Add-on dilewati. Lanjut bayar kamar Rp850.000 di Sistem Hotel (simulasi).');
      return;
    }

    if (action === 'hs-proceed-pay') {
      const hs = DATA.hotelSystem;
      const allAddOns = [...hs.wisataAddOns, ...hs.transportAddOns];
      const chosen = allAddOns.filter((a) => state.hotelSystemAddOns.includes(a.id));
      const total = hs.basePrice + chosen.reduce((s, a) => s + a.price, 0);
      openModal('Pembayaran di Sistem Hotel (simulasi)', `
        <div class="stack-sm">
          <p><strong>Harper Malioboro</strong> menerima pembayaran tunggal sebesar <strong>${UI.fmtRp(total)}</strong>.</p>
          <p class="field-note">${chosen.length > 0 ? `${chosen.length} add-on interoperabilitas akan menerbitkan vouchernya masing-masing dari Sistem Wisata/Transportasi setelah lunas.` : 'Hanya reservasi kamar hotel yang diproses.'}</p>
          <button type="button" class="btn btn-hotel" data-action="close-modal-toast" data-msg="Reservasi Sistem Hotel selesai (simulasi).">Selesai</button>
        </div>
      `);
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;

    if (t.dataset.field) {
      const f = t.dataset.field;
      state.form[f] = f === 'budget' ? Number(t.value) || 0 : t.value;
      return;
    }

    if (t.dataset.guestField) {
      state.user[t.dataset.guestField] = t.value;
      if (state.checkout.errors[t.dataset.guestField]) {
        delete state.checkout.errors[t.dataset.guestField];
        render();
      }
      return;
    }

    const action = t.dataset.action;
    if (action === 'select-payment') {
      state.checkout.paymentMethod = t.value;
      render();
    } else if (action === 'toggle-consent-req') {
      state.checkout.consentRequired = t.checked;
      if (t.checked && state.checkout.errors.consent) delete state.checkout.errors.consent;
      render();
    } else if (action === 'toggle-consent-promo') {
      state.checkout.consentPromo = t.checked;
      render();
    } else if (action === 'select-replacement-room') {
      state.order.selectedReplacementId = t.value;
      render();
    } else if (action === 'toggle-compare-hotel') {
      const id = t.dataset.hotelId;
      const idx = state.compareHotelIds.indexOf(id);
      if (idx >= 0) {
        state.compareHotelIds.splice(idx, 1);
      } else if (state.compareHotelIds.length < 3) {
        state.compareHotelIds.push(id);
      } else {
        t.checked = false;
        showToast('Maksimal membandingkan 3 hotel sekaligus.');
        return;
      }
      render();
    } else if (action === 'veh-handover') {
      state.vehicleFilter.handover = t.value;
      render();
    } else if (action === 'toggle-hs-addon') {
      const id = t.dataset.addonId;
      const idx = state.hotelSystemAddOns.indexOf(id);
      if (idx >= 0) state.hotelSystemAddOns.splice(idx, 1);
      else state.hotelSystemAddOns.push(id);
      render();
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'homePlanForm') {
      e.preventDefault();
      applyVehicleModeToPlan();
      state.activePlanDay = 1;
      navigate('/rencana');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('appModal');
      if (modal && !modal.hidden) closeModal();
    }
  });

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  });

  if (!window.location.hash) {
    window.history.replaceState(null, '', '#/susun');
  }

  render();
})();
