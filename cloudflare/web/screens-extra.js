window.JTScreensExtra = (function () {
  const UI = window.JTUI;

  function renderDay2Change(state, data) {
    const ch = state.day2Change;
    const alt = data.day2Change.alternatives.find((a) => a.id === ch.selectedAltId) || data.day2Change.alternatives[0];
    const accepted = ch.decision === 'accepted';
    const declined = ch.decision === 'declined';

    const breksiBadge = accepted
      ? UI.statusBadge('Diganti', 'neutral')
      : declined
        ? UI.statusBadge('Ditutup · Refund', 'warn', 'alert')
        : UI.statusBadge('Ditutup', 'warn', 'alert');

    const proposalBadge = accepted
      ? UI.statusBadge('Diterima', 'ok', 'check')
      : declined
        ? UI.statusBadge('Ditolak', 'neutral')
        : UI.statusBadge('Usulan', 'info');

    const decisionBanner = accepted
      ? UI.banner('ok', 'Pengganti disetujui.', `${UI.esc(alt.name)} ditambahkan ke Hari 2. Tiket Tebing Breksi tetap tercatat sebagai "Diganti" dan Rp20.000 dikembalikan otomatis.`)
      : declined
        ? UI.banner('info', 'Rencana asli dipertahankan.', 'Tebing Breksi ditandai tutup dan Rp20.000 dikembalikan otomatis. Anda bisa memilih alternatif lain kapan saja.')
        : '';

    return `
      <a href="#/pesanan" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Kembali ke pesanan</span></a>
      <div class="page-header">
        <h1>Ada perubahan di Hari 2</h1>
        <p class="page-subtitle">Minggu, 13 Des 2026 · kabar diterima Sabtu 12 Des, 17.42 WIB</p>
      </div>

      ${decisionBanner ? `<div style="margin-bottom:var(--space-5);">${decisionBanner}</div>` : ''}

      <div class="card card-compact" style="margin-bottom:var(--space-6);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;">
          <div class="stack-sm" style="flex:1;min-width:240px;">
            <div>${UI.statusBadge('Notifikasi', 'navy')}</div>
            <p><strong>Tebing Breksi ditutup sementara besok.</strong> Kami sudah menyiapkan pengganti di dekatnya. Tiket Breksi Rp20.000 dikembalikan otomatis. Anda tinggal menyetujui.</p>
          </div>
          <p class="field-note" style="max-width:240px;">Dikirim lewat aplikasi. Bila belum dibuka dalam 2 jam, kami kirim ulang lewat WhatsApp.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card stack-sm" aria-labelledby="diffHeading">
          <h2 id="diffHeading">Yang berubah di Hari 2</h2>

          <div class="diff-row">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <p class="item-time">08.30–11.30 · Candi Prambanan</p>
                <p class="field-note">2 tiket · tidak berubah</p>
              </div>
              ${UI.statusBadge('Tetap', 'neutral')}
            </div>
          </div>

          <div class="diff-row ${accepted ? 'diff-row--replaced' : 'diff-row--closed'}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <p class="item-time">12.30–15.00 · Tebing Breksi</p>
                <p class="field-note" style="color:var(--text);">Ditutup sementara 13 Des. Kabar dari Sistem Wisata, 17.40 WIB.</p>
              </div>
              ${breksiBadge}
            </div>
          </div>

          <div class="diff-row ${declined ? 'diff-row--replaced' : 'diff-row--proposal'}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
              <div>
                <p class="item-time">12.45–15.15 · ${UI.esc(alt.name)}</p>
                <p class="field-note" style="color:var(--text);">2 tiket · ${UI.esc(alt.distance)} · kuota ${alt.quota}</p>
                <p style="font-size:var(--fs-sm);font-weight:700;color:var(--primary);margin-top:4px;">${UI.esc(alt.diffText)}</p>
              </div>
              ${proposalBadge}
            </div>
          </div>

          <div class="diff-row">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <p class="item-time">16.30 · Kembali ke hotel</p>
                <p class="field-note">Perjalanan ±35 menit dari lokasi baru, masih muat</p>
              </div>
              ${UI.statusBadge('Tetap', 'neutral')}
            </div>
          </div>

          <div class="btn-group" style="margin-top:var(--space-2);">
            <button type="button" class="btn btn-primary" data-action="day2-accept" ${accepted ? 'disabled' : ''}>Terima pengganti</button>
            <button type="button" class="btn btn-outline" data-action="day2-alternatives">Lihat alternatif lain</button>
            <button type="button" class="btn btn-neutral" data-action="day2-decline" ${declined ? 'disabled' : ''}>Pertahankan rencana asli</button>
          </div>
        </section>

        <aside class="sticky-col">
          <section class="card card-compact stack-sm" aria-labelledby="minorChangeHeading">
            <h2 id="minorChangeHeading">Perubahan kecil: otomatis</h2>
            <p class="field-note">Geser jam ±30 menit tanpa mengganti tempat. Diterapkan sendiri, Anda diberi tahu, dan bisa diurungkan.</p>
            <div class="card-soft-cream stack-sm">
              ${ch.minorUndone ? `
                <p style="font-size:var(--fs-sm);"><strong>Diurungkan:</strong> pengembalian motor 14 Des tetap pukul <strong>11.00 WIB</strong>. Sistem Transportasi diberitahu.</p>
                <button type="button" class="btn btn-neutral btn-sm" data-action="toggle-minor-undo">Terapkan ulang geser 11.15</button>
              ` : `
                <p style="font-size:var(--fs-sm);"><strong>Pengembalian motor 14 Des digeser 11.00 → 11.15</strong>. Sistem Transportasi mengatur ulang jadwal petugas. Check-out hotel tetap aman. Anda dikabari 17.20 WIB.</p>
                <button type="button" class="btn btn-neutral btn-sm" data-action="toggle-minor-undo">Urungkan</button>
              `}
            </div>
          </section>

          <section class="card card-compact stack-sm">
            <h3>Ganti tempat: butuh persetujuan</h3>
            <p class="field-note">Mengganti destinasi memengaruhi rute, biaya, dan tiket. Kami tidak mengubahnya diam-diam, dan item lama selalu tetap terlihat sebagai “Diganti”.</p>
          </section>

          <section class="card card-compact stack-sm" aria-labelledby="msgLogHeading">
            <h3 id="msgLogHeading">Riwayat kabar</h3>
            <ol class="timeline">
              ${data.day2Change.timeline.map((ev) => `
                <li class="timeline-entry">
                  <p class="timeline-time">${UI.esc(ev.time)}</p>
                  <p>${UI.esc(ev.text)}</p>
                </li>
              `).join('')}
            </ol>
          </section>
        </aside>
      </div>
    `;
  }

  function renderPackageDetail(state, data) {
    const pkg = data.heritageDetail;
    const pkgState = state.packageDetail;
    const activeDay = pkg.days.find((d) => d.dayNumber === pkgState.activeDay) || pkg.days[0];
    const selectedHotel = pkg.hotelSwapOptions.find((h) => h.id === pkgState.hotelId) || pkg.hotelSwapOptions[0];
    const calCell = pkg.calendarDec2026.find((c) => c.day === pkgState.selectedDay) || pkg.calendarDec2026[11];

    const startDay = calCell.day;
    const endDay = startDay + 2;
    const basePrice = calCell.price || 2890000;
    const totalPrice = basePrice + selectedHotel.diff;
    const isAutoHotelSwitch = calCell.state === 'warn';

    const dayTabsHtml = pkg.days.map((d) => {
      const selected = d.dayNumber === activeDay.dayNumber;
      return `
        <button type="button" role="tab" id="pkg-tab-${d.dayNumber}" aria-controls="pkg-panel-${d.dayNumber}" aria-selected="${selected}" class="day-tab" data-action="select-pkg-day" data-day="${d.dayNumber}">
          ${UI.esc(d.tabLabel)}
        </button>
      `;
    }).join('');

    const itemsHtml = activeDay.items.map((it, idx) => {
      let title = it.title;
      let desc = it.desc;
      if (it.canSwapHotel) {
        title = isAutoHotelSwitch
          ? 'Check-in Hotel Sekar Malioboro (pengganti otomatis)'
          : `Check-in ${selectedHotel.name}`;
        desc = `1 kamar standar, 2 malam, ${selectedHotel.distance}, bintang ${selectedHotel.stars}, check-in mulai 14.00.`;
      }
      return `
        <article class="itinerary-item">
          <div class="itinerary-item-head">
            <div class="itinerary-item-left">
              <span class="item-num" aria-hidden="true">${idx + 1}</span>
              <div>
                <div class="item-meta-row">
                  <span class="item-time">${UI.esc(it.time)}</span>
                  ${UI.catLabel(it.category)}
                  ${UI.statusBadge(it.badge, it.badgeTone)}
                </div>
                <h3 class="item-title">${UI.esc(title)}</h3>
                <p class="item-desc">${UI.esc(desc)}</p>
                <p class="item-provider-meta">${UI.esc(it.meta)}</p>
                ${it.canSwapHotel && !isAutoHotelSwitch ? `
                  <div class="item-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-action="open-pkg-hotel-swap">Ganti hotel</button>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');

    // Calendar Dec 2026: Mon-Sun headers. Dec 1, 2026 is Tuesday -> 1 leading blank cell.
    const dayNames = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    const calHeaders = dayNames.map((n) => `<div class="cal-head">${n}</div>`).join('');
    const leadingBlank = '<div class="cal-cell is-empty" aria-hidden="true"></div>';
    const calCells = pkg.calendarDec2026.map((cell) => {
      const selected = cell.day === pkgState.selectedDay;
      const disabled = cell.state === 'full' || cell.state === 'unavailable';
      const cls = [
        'cal-cell',
        cell.state === 'warn' ? 'is-warn' : '',
        cell.state === 'full' ? 'is-full' : '',
        cell.state === 'unavailable' ? 'is-unavailable' : '',
        selected ? 'is-selected' : ''
      ].filter(Boolean).join(' ');
      const titleAttr = cell.warnNote ? `title="${UI.esc(cell.warnNote)}"` : '';
      const ariaLabel = `${cell.day} Des 2026, ${cell.price ? UI.fmtRp(cell.price) : cell.shortPrice}${cell.warnNote ? ', hotel diganti otomatis' : ''}`;
      return `
        <button type="button" class="${cls}" ${disabled ? 'disabled' : ''} ${titleAttr} data-action="select-pkg-cal-day" data-day="${cell.day}" aria-label="${UI.esc(ariaLabel)}" aria-pressed="${selected}">
          <span class="cal-day">${cell.day}</span>
          <span class="cal-price">${UI.esc(cell.shortPrice)}</span>
        </button>
      `;
    }).join('');

    return `
      <a href="#/susun" class="back-link" data-action="back-to-packages">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Semua paket</span></a>
      <div class="page-header">
        <h1>${UI.esc(pkg.title)}</h1>
        <p class="page-subtitle">${UI.esc(pkg.subtitle)}</p>
        <div class="chip-row" style="margin-top:var(--space-3);">
          ${pkg.chips.map((c) => UI.statusBadge(c, 'neutral')).join('')}
        </div>
      </div>

      <div class="grid-2">
        <div class="stack">
          <div class="day-tabs" role="tablist" aria-label="Jadwal paket per hari">
            ${dayTabsHtml}
          </div>

          <div id="pkg-panel-${activeDay.dayNumber}" role="tabpanel" aria-labelledby="pkg-tab-${activeDay.dayNumber}" class="stack-sm">
            ${itemsHtml}
          </div>

          <div class="grid-2-equal">
            <section class="card card-compact stack-sm">
              <h2>Termasuk</h2>
              <ul class="stack-sm">
                ${pkg.included.map((x) => `<li style="display:flex;gap:8px;font-size:var(--fs-sm);">${UI.icon('check', 'ui-icon-sm')}<span>${UI.esc(x)}</span></li>`).join('')}
              </ul>
            </section>
            <section class="card card-compact stack-sm">
              <h2>Tidak termasuk</h2>
              <ul class="stack-sm">
                ${pkg.excluded.map((x) => `<li style="display:flex;gap:8px;font-size:var(--fs-sm);color:var(--text-muted);">${UI.icon('minus', 'ui-icon-sm')}<span>${UI.esc(x)}</span></li>`).join('')}
              </ul>
            </section>
          </div>

          <section class="card card-compact">
            <p style="font-size:var(--fs-sm);"><strong>Pembatalan dan jadwal ulang.</strong> ${UI.esc(pkg.policy)}</p>
          </section>
        </div>

        <aside class="sticky-col">
          <section class="card card-summary stack-sm" aria-labelledby="calHeading">
            <h2 id="calHeading">Desember 2026</h2>
            <div class="cal-grid" role="group" aria-label="Kalender keberangkatan Desember 2026">
              ${calHeaders}
              ${leadingBlank}
              ${calCells}
            </div>
            <p class="field-note">Putih: tersedia · Kuning: hotel diganti otomatis · Abu-abu: penuh</p>
            ${isAutoHotelSwitch ? UI.banner('warn', 'Hotel diganti otomatis.', UI.esc(calCell.warnNote)) : ''}

            <div class="stack-sm" style="padding-top:var(--space-3);border-top:1px solid var(--border);" aria-live="polite">
              <p class="field-note"><strong>Berangkat ${startDay} Des · pulang ${endDay} Des 2026</strong> · Dicek langsung ke tiga sistem, ${data.meta.updatedAtLabel}</p>
              <ul class="stack-sm" style="font-size:var(--fs-xs);">
                <li style="display:flex;gap:6px;align-items:center;color:var(--ok-fg);">${UI.icon('check', 'ui-icon-sm')}<span>Transportasi · MPV + sopir tersedia</span></li>
                <li style="display:flex;gap:6px;align-items:center;color:var(--ok-fg);">${UI.icon('check', 'ui-icon-sm')}<span>Wisata · kuota 4 destinasi cukup</span></li>
                <li style="display:flex;gap:6px;align-items:center;color:var(--ok-fg);">${UI.icon('check', 'ui-icon-sm')}<span>Hotel · ${isAutoHotelSwitch ? 'Hotel Sekar Malioboro (otomatis, sisa 5)' : `${UI.esc(selectedHotel.name)} tersedia`}</span></li>
              </ul>
            </div>

            <div style="padding-top:var(--space-3);border-top:1px solid var(--border);" aria-live="polite">
              <p class="field-note">Total 2 orang</p>
              <p class="summary-total">${UI.fmtRp(totalPrice)}</p>
              <p class="field-note">Sudah termasuk biaya layanan dan pajak. Harga tampil per tanggal.</p>
            </div>

            <button type="button" class="btn btn-primary btn-wide" data-action="book-package">
              <span>Pesan paket ini</span>
              ${UI.icon('arrow-right', 'ui-icon-sm')}
            </button>
            <p class="field-note">Belum ditahan. Stok baru ditahan 15 menit saat Anda menekan bayar.</p>
          </section>
        </aside>
      </div>
    `;
  }

  function renderHotelsOnly(state, data) {
    const f = state.hotelFilter;
    const areas = ['Semua', 'Malioboro', 'Taman Sari', 'Prambanan', 'Sleman'];
    const maxPrices = [
      { value: 'all', label: 'Semua' },
      { value: '350000', label: '≤ Rp350rb' },
      { value: '450000', label: '≤ Rp450rb' },
      { value: '800000', label: '≤ Rp800rb' }
    ];
    const facilitiesList = ['Sarapan', 'Kolam renang', 'Kursi roda'];

    let filtered = data.hotelsOnly.filter((h) => {
      if (f.area !== 'Semua' && h.area !== f.area) return false;
      if (f.maxPrice !== 'all' && h.pricePerNight > Number(f.maxPrice)) return false;
      if (f.facilities.length && !f.facilities.every((req) => h.facilities.includes(req))) return false;
      return true;
    });

    if (f.sort === 'cheapest') {
      filtered = [...filtered].sort((a, b) => a.pricePerNight - b.pricePerNight);
    } else if (f.sort === 'nearest') {
      filtered = [...filtered].sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (f.sort === 'stars') {
      filtered = [...filtered].sort((a, b) => b.stars - a.stars);
    }

    const sortLabels = {
      cheapest: 'Urutkan: harga termurah',
      nearest: 'Urutkan: terdekat',
      stars: 'Urutkan: bintang tertinggi'
    };

    const selectedHotel = data.hotelsOnly.find((h) => h.id === state.selectedHotelId);
    const comparedHotels = data.hotelsOnly.filter((h) => state.compareHotelIds.includes(h.id));

    return `
      <a href="#/susun" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Kembali ke awal</span></a>
      <div class="page-header">
        <h1>Pesan hotel saja</h1>
        <p class="page-subtitle">12–14 Des 2026 · 2 tamu · 1 kamar · 2 malam. Anda hanya memesan penginapan, tanpa kendaraan atau tiket. Itinerary tetap bisa Anda susun sendiri.</p>
      </div>

      <div class="grid-2">
        <div class="stack">
          <section class="card card-compact stack-sm" aria-label="Filter hotel">
            <div>
              <p class="field-label" style="margin-bottom:6px;">Area</p>
              <div class="chip-row">
                ${areas.map((a) => `
                  <button type="button" class="choice-chip ${f.area === a ? 'is-active' : ''}" data-action="hotel-filter-area" data-value="${a}" aria-pressed="${f.area === a}">
                    ${f.area === a ? UI.icon('check', 'ui-icon-sm') : ''}<span>${a}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div>
              <p class="field-label" style="margin-bottom:6px;">Harga per malam</p>
              <div class="chip-row">
                ${maxPrices.map((p) => `
                  <button type="button" class="choice-chip ${f.maxPrice === p.value ? 'is-active' : ''}" data-action="hotel-filter-price" data-value="${p.value}" aria-pressed="${f.maxPrice === p.value}">
                    ${f.maxPrice === p.value ? UI.icon('check', 'ui-icon-sm') : ''}<span>${p.label}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div>
              <p class="field-label" style="margin-bottom:6px;">Fasilitas dan aksesibilitas</p>
              <div class="chip-row">
                ${facilitiesList.map((fac) => {
                  const active = f.facilities.includes(fac);
                  return `
                    <button type="button" class="choice-chip ${active ? 'is-active' : ''}" data-action="hotel-filter-fac" data-value="${fac}" aria-pressed="${active}">
                      ${active ? UI.icon('check', 'ui-icon-sm') : ''}<span>${fac}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </section>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;" aria-live="polite">
            <p class="field-note"><strong>${filtered.length} hotel cocok</strong> · dicek ke Sistem Hotel ${data.meta.updatedAtLabel}</p>
            <button type="button" class="btn btn-neutral btn-sm" data-action="hotel-cycle-sort">
              ${UI.icon('sliders', 'ui-icon-sm')}
              <span>${sortLabels[f.sort]}</span>
            </button>
          </div>

          ${filtered.length === 0 ? `
            <div class="card stack-sm" style="text-align:center;">
              <p><strong>Tidak ada hotel yang cocok dengan filter ini.</strong></p>
              <p class="field-note">Coba ubah area, naikkan batas harga, atau hapus sebagian filter fasilitas.</p>
              <div><button type="button" class="btn btn-outline" data-action="hotel-reset-filter">Reset filter</button></div>
            </div>
          ` : `
            <div class="stack-sm">
              ${filtered.map((h) => {
                const isSelected = state.selectedHotelId === h.id;
                const isCompared = state.compareHotelIds.includes(h.id);
                const lowStock = h.roomsLeft <= 2;
                return `
                  <article class="card card-compact catalog-card ${isSelected ? 'card-soft-blue' : ''}">
                    <div class="stack-sm" style="flex:1;">
                      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                        ${UI.catLabel('hotel')}
                        <span class="field-note" style="font-weight:600;">Bintang ${h.stars} · ${UI.esc(h.area)}</span>
                        ${lowStock ? UI.statusBadge(`Sisa ${h.roomsLeft} kamar`, 'warn', 'alert') : `<span class="field-note">Sisa ${h.roomsLeft} kamar</span>`}
                      </div>
                      <h3>${UI.esc(h.name)}</h3>
                      <p class="field-note" style="color:var(--text);">${UI.esc(h.facilitiesText)}</p>
                      <p class="field-note">${UI.esc(h.distanceText)}</p>
                      <label style="display:inline-flex;align-items:center;gap:8px;min-height:44px;font-size:var(--fs-xs);font-weight:600;cursor:pointer;">
                        <input type="checkbox" ${isCompared ? 'checked' : ''} data-action="toggle-compare-hotel" data-hotel-id="${h.id}" style="width:18px;height:18px;accent-color:var(--primary);">
                        <span>Bandingkan (${state.compareHotelIds.length}/3)</span>
                      </label>
                    </div>
                    <div class="stack-sm" style="text-align:right;min-width:170px;">
                      <div>
                        <p class="package-price">${UI.fmtRp(h.pricePerNight)}</p>
                        <p class="field-note">per malam · total ${UI.fmtRp(h.pricePerNight * 2)}</p>
                      </div>
                      <button type="button" class="btn ${isSelected ? 'btn-neutral' : 'btn-primary'}" data-action="select-hotel-only" data-hotel-id="${h.id}">
                        ${isSelected ? 'Terpilih' : 'Pilih hotel ini'}
                      </button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `}

          ${comparedHotels.length > 0 ? `
            <div class="compare-bar" role="region" aria-label="Perbandingan hotel">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-3);">
                <strong>Bandingkan ${comparedHotels.length} hotel</strong>
                <div class="btn-group">
                  <button type="button" class="btn btn-primary btn-sm" data-action="open-compare-modal">Lihat tabel banding</button>
                  <button type="button" class="btn btn-neutral btn-sm" data-action="clear-compare">Bersihkan</button>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${comparedHotels.map((h) => UI.statusBadge(`${h.name} · ${UI.fmtRp(h.pricePerNight)}/mlm`, 'info')).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <aside class="sticky-col">
          <section class="card card-summary stack-sm" aria-live="polite">
            <h2>Pesanan Anda</h2>
            ${selectedHotel ? `
              <div class="stack-sm">
                ${UI.catLabel('hotel')}
                <h3>${UI.esc(selectedHotel.name)}</h3>
                <p class="field-note">12–14 Des 2026 · 1 kamar · 2 malam · 2 tamu</p>
                <div class="summary-rows">
                  <div class="summary-row"><span>${UI.fmtRp(selectedHotel.pricePerNight)} × 2 malam</span><strong>${UI.fmtRp(selectedHotel.pricePerNight * 2)}</strong></div>
                  <div class="summary-row"><span>Biaya layanan</span><strong>Rp0</strong></div>
                </div>
                <p class="summary-total">${UI.fmtRp(selectedHotel.pricePerNight * 2)}</p>
                <button type="button" class="btn btn-primary btn-wide" data-action="checkout-hotel-only">Lanjut ke pembayaran</button>
              </div>
            ` : `
              <p style="font-size:var(--fs-sm);">Pilih satu hotel di sebelah kiri. Harga akhir tampil di sini sebelum Anda membayar.</p>
            `}
            <p class="field-note">Pembayaran hanya untuk hotel. Anda bisa menambah kendaraan atau tiket nanti dari halaman pesanan.</p>
          </section>

          <div class="card-dashed stack-sm">
            <p><strong>Mau sekalian kendaraan?</strong> Cari kendaraan atau susun rencana lengkap.</p>
            <div class="btn-group">
              <a href="#/kendaraan" class="btn btn-outline btn-sm">Cari kendaraan</a>
              <a href="#/susun" class="btn btn-neutral btn-sm">Susun rencana lengkap</a>
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  function renderVehiclesOnly(state, data) {
    const f = state.vehicleFilter;
    const kinds = ['Semua', 'Motor', 'Mobil'];
    const modes = ['Semua', 'Lepas kunci', 'Dengan sopir'];
    const trans = ['Semua', 'Matic', 'Manual'];
    const handovers = ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda'];

    const filtered = data.vehiclesOnly.filter((v) => {
      if (f.kind !== 'Semua' && v.kind !== f.kind) return false;
      if (f.rentalMode !== 'Semua' && v.rentalMode !== f.rentalMode) return false;
      if (f.transmission !== 'Semua' && v.transmission !== f.transmission) return false;
      return true;
    });

    const selectedVehicle = data.vehiclesOnly.find((v) => v.id === state.selectedVehicleId);

    return `
      <a href="#/susun" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Kembali ke awal</span></a>
      <div class="page-header">
        <h1>Pesan kendaraan saja</h1>
        <p class="page-subtitle">Sewa 12–14 Des 2026 (3 hari). Anda hanya memesan kendaraan. Hotel dan tiket wisata Anda urus sendiri.</p>
      </div>

      <div class="grid-2">
        <div class="stack">
          <section class="card card-compact stack-sm" aria-label="Filter kendaraan">
            <div class="filter-grid">
              <div>
                <p class="field-label" style="margin-bottom:6px;">Jenis</p>
                <div class="chip-row">
                  ${kinds.map((k) => `
                    <button type="button" class="choice-chip ${f.kind === k ? 'is-active' : ''}" data-action="veh-filter" data-key="kind" data-value="${k}" aria-pressed="${f.kind === k}">
                      ${f.kind === k ? UI.icon('check', 'ui-icon-sm') : ''}<span>${k}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
              <div>
                <p class="field-label" style="margin-bottom:6px;">Cara sewa</p>
                <div class="chip-row">
                  ${modes.map((m) => `
                    <button type="button" class="choice-chip ${f.rentalMode === m ? 'is-active' : ''}" data-action="veh-filter" data-key="rentalMode" data-value="${m}" aria-pressed="${f.rentalMode === m}">
                      ${f.rentalMode === m ? UI.icon('check', 'ui-icon-sm') : ''}<span>${m}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
              <div>
                <p class="field-label" style="margin-bottom:6px;">Transmisi</p>
                <div class="chip-row">
                  ${trans.map((t) => `
                    <button type="button" class="choice-chip ${f.transmission === t ? 'is-active' : ''}" data-action="veh-filter" data-key="transmission" data-value="${t}" aria-pressed="${f.transmission === t}">
                      ${f.transmission === t ? UI.icon('check', 'ui-icon-sm') : ''}<span>${t}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
              <div>
                <label class="field-label" for="vehHandover" style="display:block;margin-bottom:6px;">Titik serah terima</label>
                <select id="vehHandover" class="field-select" data-action="veh-handover">
                  ${handovers.map((h) => `<option value="${h}" ${f.handover === h ? 'selected' : ''}>${h}</option>`).join('')}
                </select>
              </div>
            </div>
          </section>

          <p class="field-note" aria-live="polite"><strong>${filtered.length} kendaraan cocok</strong> · stok dicek ke Sistem Transportasi ${data.meta.updatedAtLabel}</p>

          ${filtered.length === 0 ? `
            <div class="card stack-sm" style="text-align:center;">
              <p><strong>Tidak ada kendaraan yang cocok dengan filter ini.</strong></p>
              <p class="field-note">Ubah kombinasi jenis, cara sewa, atau transmisi untuk melihat unit tersedia.</p>
              <div><button type="button" class="btn btn-outline" data-action="veh-reset-filter">Reset filter</button></div>
            </div>
          ` : `
            <div class="stack-sm">
              ${filtered.map((v) => {
                const isSelected = state.selectedVehicleId === v.id;
                const lowStock = v.unitsLeft <= 2;
                return `
                  <article class="card card-compact catalog-card ${isSelected ? 'card-soft-blue' : ''}">
                    <div class="stack-sm" style="flex:1;">
                      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                        ${UI.catLabel('transport')}
                        <span class="field-note" style="font-weight:600;">${UI.esc(v.kind)} · ${UI.esc(v.rentalMode)} · ${UI.esc(v.transmission)}</span>
                        ${lowStock ? UI.statusBadge(`Sisa ${v.unitsLeft} unit`, 'warn', 'alert') : `<span class="field-note">Sisa ${v.unitsLeft} unit</span>`}
                      </div>
                      <h3>${UI.esc(v.name)}</h3>
                      <p class="field-note" style="color:var(--text);">${UI.esc(v.capacityText)}</p>
                      <p class="field-note">${UI.esc(v.depositText)} · serah terima di ${UI.esc(f.handover)}</p>
                    </div>
                    <div class="stack-sm" style="text-align:right;min-width:170px;">
                      <div>
                        <p class="package-price">${UI.fmtRp(v.pricePerDay)}</p>
                        <p class="field-note">per hari · total 3 hari ${UI.fmtRp(v.pricePerDay * 3)}</p>
                      </div>
                      <button type="button" class="btn ${isSelected ? 'btn-neutral' : 'btn-primary'}" data-action="select-vehicle-only" data-vehicle-id="${v.id}">
                        ${isSelected ? 'Terpilih' : 'Pilih kendaraan ini'}
                      </button>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <aside class="sticky-col">
          <section class="card card-summary stack-sm" aria-live="polite">
            <h2>Pesanan Anda</h2>
            ${selectedVehicle ? `
              <div class="stack-sm">
                ${UI.catLabel('transport')}
                <h3>${UI.esc(selectedVehicle.name)}</h3>
                <p class="field-note">12–14 Des 2026 (3 hari) · serah terima di ${UI.esc(f.handover)}</p>
                <p class="field-note" style="color:var(--text);">${UI.esc(selectedVehicle.depositText)}</p>
                <div class="summary-rows">
                  <div class="summary-row"><span>${UI.fmtRp(selectedVehicle.pricePerDay)} × 3 hari</span><strong>${UI.fmtRp(selectedVehicle.pricePerDay * 3)}</strong></div>
                </div>
                <p class="summary-total">${UI.fmtRp(selectedVehicle.pricePerDay * 3)}</p>
                <button type="button" class="btn btn-primary btn-wide" data-action="checkout-vehicle-only">Lanjut ke pembayaran</button>
              </div>
            ` : `
              <p style="font-size:var(--fs-sm);">Pilih satu kendaraan di sebelah kiri. Ketentuan SIM dan deposit tampil di sini.</p>
            `}
            <p class="field-note">Lepas kunci: bawa SIM yang berlaku. Dengan sopir: BBM dan sopir sudah termasuk.</p>
          </section>

          <div class="card-dashed stack-sm">
            <p><strong>Perlu penginapan juga?</strong> Cari hotel atau susun rencana lengkap.</p>
            <div class="btn-group">
              <a href="#/hotel" class="btn btn-outline btn-sm">Cari hotel</a>
              <a href="#/susun" class="btn btn-neutral btn-sm">Susun rencana lengkap</a>
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  function renderHotelSystem(state, data) {
    const hs = data.hotelSystem;
    const checkedIds = state.hotelSystemAddOns;
    const allAddOns = [...hs.wisataAddOns, ...hs.transportAddOns];
    const selectedAddOns = allAddOns.filter((a) => checkedIds.includes(a.id));
    const total = hs.basePrice + selectedAddOns.reduce((sum, a) => sum + a.price, 0);

    const renderGroup = (title, subtitle, items, category) => `
      <div class="stack-sm" style="margin-top:var(--space-4);">
        <div>
          <h3>${UI.esc(title)}</h3>
          <p class="field-note">${UI.esc(subtitle)}</p>
        </div>
        ${items.map((item) => {
          const checked = checkedIds.includes(item.id);
          return `
            <label class="hotel-system-addon ${checked ? 'is-checked' : ''}">
              <div style="display:flex;align-items:flex-start;gap:12px;flex:1;">
                <input type="checkbox" ${checked ? 'checked' : ''} data-action="toggle-hs-addon" data-addon-id="${item.id}">
                <div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:4px;">
                    ${UI.catLabel(category)}
                    ${item.distance ? `<span class="field-note">${UI.esc(item.distance)}</span>` : ''}
                  </div>
                  <p style="font-weight:700;">${UI.esc(item.title)}</p>
                  <p class="field-note">Disediakan oleh ${UI.esc(item.provider)} · ${UI.esc(item.stockText)} · diperbarui ${data.meta.updatedAtLabel}</p>
                </div>
              </div>
              <div style="text-align:right;flex-shrink:0;">
                <p style="font-family:var(--font-display);font-weight:700;">${UI.fmtRp(item.price)}</p>
                <p class="field-note">${UI.esc(item.unitText)}</p>
              </div>
            </label>
          `;
        }).join('')}
      </div>
    `;

    return `
      <div style="margin-bottom:var(--space-5);">
        ${UI.banner('dashed', 'Catatan prototipe:', 'ini halaman <strong>Sistem Hotel</strong>, bukan Itinerary. Panel di bawah adalah add-on interoperabilitas: katalog satuan dari Sistem Wisata dan Transportasi, tanpa menyusun jadwal berantai (itu tugas Itinerary).')}
      </div>

      <div class="page-header">
        <h1>Selesaikan reservasi kamar</h1>
        <p class="page-subtitle">${UI.esc(hs.subtitle)}</p>
      </div>

      <div class="grid-2">
        <div class="stack">
          <section class="card stack-sm" aria-labelledby="hsGuestHeading">
            <h2 id="hsGuestHeading">Data tamu</h2>
            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" for="hsGuestName">Nama lengkap</label>
                <input id="hsGuestName" class="field-input" type="text" value="${UI.esc(state.user.name)}" data-guest-field="name">
              </div>
              <div class="field">
                <label class="field-label" for="hsGuestEmail">Email</label>
                <input id="hsGuestEmail" class="field-input" type="email" value="${UI.esc(state.user.email)}" data-guest-field="email">
              </div>
            </div>
          </section>

          <section class="card stack-sm" aria-labelledby="hsAddonHeading">
            <h2 id="hsAddonHeading">Lengkapi perjalanan Anda · opsional</h2>
            <p class="field-note">Diurutkan dari yang terdekat dengan hotel. Tidak ada yang tercentang. Harga sudah lengkap, tanpa biaya tambahan di tahap berikutnya.</p>

            ${renderGroup('Wisata', 'Tiket tempat terdekat, berlaku 12–14 Des', hs.wisataAddOns, 'wisata')}
            ${renderGroup('Transportasi', 'Sewa kendaraan, diantar ke lobi hotel 12 Des', hs.transportAddOns, 'transport')}

            <div style="padding-top:var(--space-3);">
              <button type="button" class="btn btn-outline" data-action="hs-skip-pay">Lewati, lanjut bayar kamar</button>
            </div>

            <div class="card-soft-cream">
              <p class="field-note" style="color:var(--text);">
                <strong>Data yang dikirim ke sistem lain:</strong> tanggal menginap dan area hotel (Malioboro) agar katalog bisa difilter. Nama Anda baru dibagikan ke penyedia setelah Anda memilih item. Voucher tiap penyedia terbit terpisah, dan penyedia itulah yang mengurus refund-nya.
              </p>
            </div>
          </section>
        </div>

        <aside class="sticky-col">
          <section class="card card-summary stack-sm" aria-live="polite">
            <h2>Ringkasan reservasi</h2>
            <div class="summary-rows">
              <div class="summary-row">
                <span>${UI.esc(hs.roomTitle)}</span>
                <strong>${UI.fmtRp(hs.basePrice)}</strong>
              </div>
              ${selectedAddOns.map((a) => `
                <div class="summary-row">
                  <span>${UI.esc(a.title)}</span>
                  <strong>${UI.fmtRp(a.price)}</strong>
                </div>
              `).join('')}
            </div>
            <div>
              <p class="field-note">Total</p>
              <p class="summary-total">${UI.fmtRp(total)}</p>
            </div>
            <button type="button" class="btn btn-hotel btn-wide" data-action="hs-proceed-pay">Lanjut ke pembayaran</button>
            <p class="field-note">Anda membayar sekali di Sistem Hotel. Penyedia lain menerbitkan vouchernya setelah pembayaran lunas.</p>
          </section>
        </aside>
      </div>
    `;
  }

  return {
    renderDay2Change,
    renderPackageDetail,
    renderHotelsOnly,
    renderVehiclesOnly,
    renderHotelSystem
  };
})();
