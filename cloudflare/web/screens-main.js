window.JTScreensMain = (function () {
  const UI = window.JTUI;

  function renderHome(state, data) {
    const interestsHtml = data.interests.map((label) => {
      const active = state.form.interests.includes(label);
      return `
        <button type="button" class="choice-chip ${active ? 'is-active' : ''}" data-action="toggle-interest" data-value="${UI.esc(label)}" aria-pressed="${active}">
          ${active ? UI.icon('check', 'ui-icon-sm') : ''}
          <span>${UI.esc(label)}</span>
        </button>
      `;
    }).join('');

    const orderItems = [
      { key: 'hotel', label: 'Hotel' },
      { key: 'transport', label: 'Kendaraan' },
      { key: 'wisata', label: 'Tiket wisata' }
    ];
    const orderChipsHtml = orderItems.map((it) => {
      const active = state.form.included[it.key];
      return `
        <button type="button" class="choice-chip ${active ? 'is-active' : ''}" data-action="toggle-include" data-key="${it.key}" aria-pressed="${active}">
          ${active ? UI.icon('check', 'ui-icon-sm') : ''}
          <span>${it.label}</span>
        </button>
      `;
    }).join('');

    const allIncluded = orderItems.every((it) => state.form.included[it.key]);
    const includedNote = allIncluded
      ? 'Semua dipesan lewat kami dan dibayar sekali.'
      : 'Komponen yang tidak dicentang tetap ada di rencana sebagai pengingat tanpa harga.';

    const vehicleChipsHtml = data.vehicleModes.map((v) => {
      const active = state.form.vehicleMode === v.id;
      return `
        <button type="button" class="choice-chip ${active ? 'is-active' : ''}" data-action="select-vehicle-mode" data-value="${v.id}" aria-pressed="${active}">
          ${active ? UI.icon('check', 'ui-icon-sm') : ''}
          <span>${UI.esc(v.label)}</span>
        </button>
      `;
    }).join('');

    const dateOptionsHtml = data.dateOptions.map((d) =>
      `<option value="${d.id}" ${state.form.dateId === d.id ? 'selected' : ''}>${UI.esc(d.label)}</option>`
    ).join('');

    const packagesHtml = data.packages.map((pkg) => {
      const isGunungkidul = pkg.id === 'gunungkidul';
      const switchedToAlt = isGunungkidul && state.gunungkidulAltSelected;
      const badgeTone = switchedToAlt ? 'ok' : pkg.statusTone;
      const badgeText = switchedToAlt ? 'Tersedia 19–21 Des' : pkg.statusText;
      const badgeIcon = badgeTone === 'ok' ? 'check' : badgeTone === 'warn' ? 'alert' : '';

      return `
        <article class="card package-card">
          <div class="stack-sm">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
              <div>
                <h3>${UI.esc(pkg.title)}</h3>
                <p class="field-note">${UI.esc(pkg.durationMeta)}</p>
              </div>
              ${UI.statusBadge(badgeText, badgeTone === 'muted' ? 'neutral' : badgeTone, badgeIcon)}
            </div>
            <p style="font-size:var(--fs-sm);">${UI.esc(pkg.summary)}</p>
            <ul class="package-components">
              ${pkg.components.map((c) => `<li>${UI.icon('check', 'ui-icon-sm')} <span style="vertical-align:top;">${UI.esc(c)}</span></li>`).join('').replace(/<svg /g, '<svg style="display:inline-block;vertical-align:middle;margin-right:4px;" ')}
            </ul>
            ${pkg.unavailableBanner && !switchedToAlt ? UI.banner('warn', '', pkg.unavailableBanner) : ''}
            ${switchedToAlt ? UI.banner('ok', 'Tanggal dipilih.', 'Ketersediaan 19–21 Des dicek ke tiga sistem (diperbarui 14.02 WIB).') : ''}
          </div>
          <div class="stack-sm" style="border-top:1px solid var(--border);padding-top:var(--space-4);">
            <div>
              ${pkg.pricePrefix ? `<p class="field-note">${UI.esc(pkg.pricePrefix)}</p>` : ''}
              <p class="package-price">${UI.fmtRp(pkg.price)}</p>
            </div>
            ${isGunungkidul && !switchedToAlt ? `
              <button type="button" class="btn btn-outline btn-wide" data-action="select-alt-package-date">${UI.esc(pkg.buttonLabel)}</button>
            ` : isGunungkidul && switchedToAlt ? `
              <button type="button" class="btn btn-primary btn-wide" data-action="book-gunungkidul-alt">Pesan paket 19–21 Des</button>
            ` : `
              <a href="${UI.esc(pkg.route)}" class="btn ${pkg.buttonStyle === 'primary' ? 'btn-primary' : 'btn-outline'} btn-wide" data-action="open-package" data-package-id="${pkg.id}">
                ${UI.esc(pkg.buttonLabel)}
              </a>
            `}
          </div>
        </article>
      `;
    }).join('');

    return `
      <section class="grid-hero" aria-label="Pengenalan dan formulir susun rencana">
        <div>
          <h1 style="margin-bottom:var(--space-4);">Susun liburan Jogja tanpa pindah-pindah aplikasi</h1>
          <p style="color:var(--text-muted);font-size:1.03125rem;">
            Hotel, tiket wisata, dan sewa kendaraan dicek langsung ke penyedianya. Anda menjawab enam pertanyaan, memeriksa rencananya, lalu membayar sekali.
          </p>

          <ol class="steps-list">
            <li class="step-row">
              <span class="step-circle" aria-hidden="true">1</span>
              <div>
                <p class="step-title">Tulis preferensi</p>
                <p class="step-desc">Tanggal, peserta, minat, kendaraan, anggaran.</p>
              </div>
            </li>
            <li class="step-row">
              <span class="step-circle" aria-hidden="true">2</span>
              <div>
                <p class="step-title">Periksa dan ubah rencananya</p>
                <p class="step-desc">Jadwal, jarak, kuota, dan harga lengkap. Setiap tempat bisa diganti.</p>
              </div>
            </li>
            <li class="step-row">
              <span class="step-circle" aria-hidden="true">3</span>
              <div>
                <p class="step-title">Bayar sekali, terima semua tiket</p>
                <p class="step-desc">Voucher hotel, tiket wisata, dan kendaraan terkumpul di satu halaman.</p>
              </div>
            </li>
          </ol>

          <div class="provider-legend">
            ${UI.catLabel('hotel')}
            ${UI.catLabel('wisata')}
            ${UI.catLabel('transport')}
            <span class="field-note">Setiap item menyebut penyedianya.</span>
          </div>
        </div>

        <div class="card card-summary">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:var(--space-4);flex-wrap:wrap;">
            <h2>Susun sendiri</h2>
            <a href="#paketSiapPakai" data-action="scroll-packages" style="font-size:var(--fs-sm);font-weight:600;">Lebih suka paket jadi?</a>
          </div>

          <form id="homePlanForm" class="stack" novalidate>
            <div class="field">
              <label class="field-label" for="inputDateRange">1. Tanggal perjalanan</label>
              <select id="inputDateRange" class="field-select" data-field="dateId">${dateOptionsHtml}</select>
            </div>

            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" for="inputParticipants">2. Jumlah peserta</label>
                <input id="inputParticipants" class="field-input" type="text" value="${UI.esc(state.form.participants)}" data-field="participants">
              </div>
              <div class="field">
                <label class="field-label" for="inputBudget">Anggaran total (Rp)</label>
                <input id="inputBudget" class="field-input" type="number" min="500000" step="50000" value="${state.form.budget}" data-field="budget">
              </div>
            </div>
            <p class="field-note" style="margin-top:-10px;">Anggaran hanya menghitung yang dipesan lewat kami: hotel, kendaraan, tiket wisata, dan biaya layanan.</p>

            <div class="card-soft-blue stack-sm">
              <p class="field-label">3. Yang ingin dipesan lewat kami</p>
              <div class="chip-row">${orderChipsHtml}</div>
              <p class="field-note">${includedNote}</p>
            </div>

            <div class="field">
              <span class="field-label">4. Minat (boleh lebih dari satu)</span>
              <div class="chip-row">${interestsHtml}</div>
            </div>

            <div class="field">
              <span class="field-label">5. Kendaraan</span>
              <div class="chip-row">${vehicleChipsHtml}</div>
            </div>

            <div class="field">
              <label class="field-label" for="inputArrival">6. Titik kedatangan</label>
              <input id="inputArrival" class="field-input" type="text" value="${UI.esc(state.form.arrival)}" data-field="arrival">
            </div>

            <div class="stack-sm">
              <button type="submit" class="btn btn-primary btn-wide">
                <span>Susun rencana saya</span>
                ${UI.icon('arrow-right', 'ui-icon-sm')}
              </button>
              <p class="field-note" style="text-align:center;">Tanpa login. Anda baru diminta masuk saat menyimpan atau membayar.</p>
            </div>
          </form>

          <div class="divider-text">Atau cukup pesan satu hal saja</div>
          <div class="form-grid-2">
            <a href="#/hotel" class="btn btn-outline">${UI.icon('building', 'ui-icon-sm')}<span>Hotel saja</span></a>
            <a href="#/kendaraan" class="btn btn-outline">${UI.icon('car', 'ui-icon-sm')}<span>Kendaraan saja</span></a>
          </div>
          <p class="field-note" style="margin-top:var(--space-3);text-align:center;">
            Ingin melihat add-on dari situs hotel? <a href="#/hotel-system">Buka halaman Sistem Hotel</a>
          </p>
        </div>
      </section>

      <section id="paketSiapPakai" class="packages-section" aria-labelledby="packagesHeading">
        <div>
          <h2 id="packagesHeading">Paket siap pakai</h2>
          <p class="page-subtitle">Pilih paket, tanggal, dan jumlah orang. Stok dan harga dicek langsung ke Hotel, Wisata, dan Transportasi. Komponen yang penuh diganti yang setara, dengan persetujuan Anda.</p>
        </div>
        <div class="packages-grid">${packagesHtml}</div>
      </section>
    `;
  }

  function renderPlan(state, data, calc) {
    const activeDay = state.planDays.find((d) => d.dayNumber === state.activePlanDay) || state.planDays[0];
    const dateOpt = data.dateOptions.find((d) => d.id === state.form.dateId) || data.dateOptions[0];
    const vMode = data.vehicleModes.find((v) => v.id === state.form.vehicleMode) || data.vehicleModes[0];
    const interestsText = state.form.interests.length ? state.form.interests.join(', ') : 'Bebas';

    const includeChips = [
      { key: 'hotel', label: 'Hotel' },
      { key: 'transport', label: 'Kendaraan' },
      { key: 'wisata', label: 'Tiket wisata' }
    ].map((c) => {
      const active = state.form.included[c.key];
      return `
        <button type="button" class="choice-chip ${active ? 'is-active' : ''}" data-action="toggle-include" data-key="${c.key}" aria-pressed="${active}">
          ${active ? UI.icon('check', 'ui-icon-sm') : ''}
          <span>${c.label}</span>
        </button>
      `;
    }).join('');

    const dayTabsHtml = state.planDays.map((d) => {
      const selected = d.dayNumber === activeDay.dayNumber;
      return `
        <button type="button" role="tab" id="plan-tab-${d.dayNumber}" aria-controls="plan-panel-${d.dayNumber}" aria-selected="${selected}" class="day-tab" data-action="select-plan-day" data-day="${d.dayNumber}">
          ${UI.esc(d.tabLabel)}
        </button>
      `;
    }).join('');

    const itemsHtml = activeDay.items.map((item, idx) => {
      const isOrdered = state.form.included[item.category];
      const badgeHtml = isOrdered
        ? UI.statusBadge(item.badge, item.badgeTone, 'check')
        : UI.statusBadge('Tidak dipesan', 'neutral', 'minus');

      const priceColHtml = isOrdered
        ? (item.price > 0
          ? `<div class="item-price-col"><p class="item-price">${UI.fmtRp(item.price)}</p><p class="item-unit">${UI.esc(item.unitLabel)}</p></div>`
          : `<div class="item-price-col"><p class="item-unit">${UI.esc(item.includedNote || 'Termasuk')}</p></div>`)
        : `<div class="item-price-col"><p class="item-unit">Pengingat saja</p></div>`;

      const dividerHtml = item.travelNext
        ? `<div class="travel-divider"><span class="travel-line" aria-hidden="true"></span><span>${UI.esc(item.travelNext)}</span></div>`
        : '';

      return `
        <article class="itinerary-item ${isOrdered ? '' : 'is-reminder'}">
          <div class="itinerary-item-head">
            <div class="itinerary-item-left">
              <span class="item-num" aria-hidden="true">${idx + 1}</span>
              <div style="min-width:0;flex:1;">
                <div class="item-meta-row">
                  <span class="item-time">${UI.esc(item.time)}</span>
                  ${UI.catLabel(item.category)}
                  ${badgeHtml}
                </div>
                <h3 class="item-title">${UI.esc(item.title)}</h3>
                <p class="item-desc">${UI.esc(item.description)}</p>
                <p class="item-provider-meta">${isOrdered ? UI.esc(item.meta) : 'Ditandai sebagai pengingat · stok dan harga tidak ditahan'}</p>
                <p class="item-reason"><strong>Kenapa dipilih:</strong> ${UI.esc(item.reason)}</p>
                ${item.replaceable && isOrdered ? `
                  <div class="item-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-action="open-replace-wisata" data-item-id="${UI.esc(item.id)}" data-alt-group="${UI.esc(item.altGroup)}">
                      Ganti pilihan
                    </button>
                  </div>
                ` : ''}
                ${!isOrdered ? `
                  <div class="item-actions">
                    <button type="button" class="btn btn-neutral btn-sm" data-action="toggle-include" data-key="${item.category}">
                      Tambahkan ke pesanan
                    </button>
                  </div>
                ` : ''}
              </div>
            </div>
            ${priceColHtml}
          </div>
        </article>
        ${dividerHtml}
      `;
    }).join('');

    const budget = Math.max(1, Number(state.form.budget) || 2000000);
    const pct = Math.min(100, Math.round((calc.total / budget) * 100));
    const diff = budget - calc.total;
    const isOver = diff < 0;

    return `
      <a href="#/susun" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Ubah preferensi</span></a>
      <div class="page-header">
        <h1>Rencana ${UI.esc(dateOpt.short)}</h1>
        <p class="page-subtitle">${UI.esc(state.form.participants.split(',')[0])} · ${UI.esc(vMode.label.toLowerCase())} · ${UI.esc(interestsText)} · ${UI.esc(data.meta.arrivalShort)}</p>
      </div>

      <div class="grid-2">
        <div class="stack">
          <div class="card card-compact stack-sm">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 style="font-size:1rem;">Yang ingin dipesan lewat kami</h2>
              <div class="chip-row">${includeChips}</div>
            </div>
            <p class="field-note">Yang tidak dipesan tetap ada di rencana sebagai pengingat, tanpa harga dan tanpa menahan stok. Anda bisa menambahkannya kapan saja, per item atau dari sini.</p>
          </div>

          <div class="day-tabs" role="tablist" aria-label="Pilih hari itinerary">
            ${dayTabsHtml}
          </div>

          <div id="plan-panel-${activeDay.dayNumber}" role="tabpanel" aria-labelledby="plan-tab-${activeDay.dayNumber}" class="stack">
            ${UI.banner(activeDay.statusBanner.tone, activeDay.statusBanner.title, UI.esc(activeDay.statusBanner.text))}
            <div class="stack-sm">${itemsHtml}</div>
          </div>
        </div>

        <aside class="sticky-col" aria-label="Ringkasan harga dan rute">
          <div class="card card-summary" aria-live="polite">
            <p class="field-note" style="font-weight:600;">Total terkunci</p>
            <p class="summary-total">${UI.fmtRp(calc.total)}</p>
            <div class="budget-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Pemakaian anggaran">
              <div class="budget-fill ${isOver ? 'is-over' : ''}" style="width:${pct}%"></div>
            </div>
            <p class="field-note">
              Anggaran ${UI.fmtRp(budget)} ·
              ${isOver
                ? `<strong style="color:var(--warn-fg);">Lewat ${UI.fmtRp(Math.abs(diff))}</strong>`
                : `<strong style="color:var(--ok-fg);">Sisa ${UI.fmtRp(diff)}</strong>`}
            </p>
            ${isOver ? `
              <div style="margin-top:var(--space-3);">
                ${UI.banner('warn', 'Melebihi anggaran.', 'Saran hemat: pilih Motor matic atau ganti hotel ke Griya Kota Malioboro untuk menghemat biaya.')}
              </div>
            ` : ''}

            <div class="summary-rows">
              <div class="summary-row">
                <span>Hotel (2 malam)</span>
                <strong>${state.form.included.hotel ? UI.fmtRp(calc.hotel) : 'Tidak dipesan'}</strong>
              </div>
              <div class="summary-row">
                <span>Transportasi (3 hari)</span>
                <strong>${state.form.included.transport ? UI.fmtRp(calc.transport) : 'Tidak dipesan'}</strong>
              </div>
              <div class="summary-row">
                <span>Tiket wisata (${calc.wisataCount} tempat)</span>
                <strong>${state.form.included.wisata ? UI.fmtRp(calc.wisata) : 'Tidak dipesan'}</strong>
              </div>
              <div class="summary-row">
                <span>Biaya layanan</span>
                <strong>${calc.hasAnyItem ? UI.fmtRp(calc.serviceFee) : UI.fmtRp(0)}</strong>
              </div>
            </div>

            <button type="button" class="btn btn-primary btn-wide" data-action="go-checkout-plan" ${!calc.hasAnyItem ? 'disabled' : ''}>
              <span>Pesan &amp; bayar semua sekaligus</span>
              ${UI.icon('arrow-right', 'ui-icon-sm')}
            </button>
            <p class="field-note" style="margin-top:var(--space-3);">
              Harga dan stok dicek ${data.meta.updatedAtLabel}. Stok baru ditahan 15 menit saat Anda menekan bayar, bukan sebelumnya.
            </p>
          </div>

          <div class="card card-compact">
            <h3 style="margin-bottom:var(--space-3);">Rute Hari 1</h3>
            <div class="map-illustration" role="img" aria-label="Ilustrasi rute Hari 1: 1 Stasiun Tugu ke 2 Keraton Yogyakarta, 3 Taman Sari, 4 Harper Malioboro">
              <svg class="map-svg" viewBox="0 0 360 210" aria-hidden="true">
                <path class="map-route-line" d="M 62 48 L 154 102 L 136 164 L 284 72" />
                <circle class="map-pin-circle" cx="62" cy="48" r="13" />
                <text class="map-pin-text" x="62" y="52" text-anchor="middle">1</text>
                <text class="map-pin-label" x="80" y="46">Stasiun Tugu</text>

                <circle class="map-pin-circle" cx="154" cy="102" r="13" />
                <text class="map-pin-text" x="154" y="106" text-anchor="middle">2</text>
                <text class="map-pin-label" x="172" y="104">Keraton</text>

                <circle class="map-pin-circle" cx="136" cy="164" r="13" />
                <text class="map-pin-text" x="136" y="168" text-anchor="middle">3</text>
                <text class="map-pin-label" x="154" y="168">Taman Sari</text>

                <circle class="map-pin-circle" cx="284" cy="72" r="13" />
                <text class="map-pin-text" x="284" y="76" text-anchor="middle">4</text>
                <text class="map-pin-label" x="234" y="52">Harper Malioboro</text>
              </svg>
            </div>
            <p class="field-note">
              Ilustrasi. Versi final memakai peta sungguhan dengan filter per hari. Peta tidak pernah menjadi satu-satunya cara melihat jarak: daftar di kiri memuat km dan menit tiap perjalanan.
            </p>
          </div>
        </aside>
      </div>
    `;
  }

  function renderCheckout(state, data, checkoutData) {
    const { backHash, backLabel, providers, total, serviceFee } = checkoutData;
    const providerNames = providers.map((p) => p.systemName);
    const providerListText = providerNames.length > 1
      ? providerNames.slice(0, -1).join(', ') + ', dan ' + providerNames[providerNames.length - 1]
      : (providerNames[0] || 'penyedia terkait');

    const accordionsHtml = providers.map((grp) => `
      <details class="provider-accordion" open>
        <summary>
          <span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${UI.catLabel(grp.category)}
            <span>${UI.esc(grp.systemName)}</span>
          </span>
          <strong>${UI.fmtRp(grp.subtotal)}</strong>
        </summary>
        <div class="provider-accordion-body">
          ${grp.items.map((it) => `
            <div class="summary-row">
              <div>
                <p style="font-weight:600;">${UI.esc(it.name)}</p>
                <p class="field-note">${UI.esc(it.dateText)}</p>
              </div>
              <strong>${UI.fmtRp(it.price)}</strong>
            </div>
          `).join('')}
          <p class="field-note" style="padding-top:6px;border-top:1px solid var(--border);">${UI.esc(grp.policy)}</p>
        </div>
      </details>
    `).join('');

    const methodsHtml = data.paymentMethods.map((m) => {
      const selected = state.checkout.paymentMethod === m.id;
      return `
        <label class="radio-card ${selected ? 'is-selected' : ''}">
          <input type="radio" name="payMethod" value="${m.id}" ${selected ? 'checked' : ''} data-action="select-payment">
          <div>
            <p style="font-weight:700;font-size:var(--fs-sm);">${UI.esc(m.title)}</p>
            <p class="field-note">${UI.esc(m.desc)}</p>
          </div>
        </label>
      `;
    }).join('');

    const holdBannerHtml = state.checkout.holdActive
      ? UI.banner('info', 'Stok ditahan sementara.', `Berlaku selama <strong aria-live="polite">${UI.fmtTimer(state.checkout.holdSecondsLeft)}</strong> selama proses pembayaran.`)
      : UI.banner('dashed', 'Stok belum ditahan.', 'Stok baru ditahan 15 menit saat Anda menekan tombol bayar, bukan sebelumnya.');

    const errs = state.checkout.errors || {};

    return `
      <a href="${backHash}" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>${UI.esc(backLabel)}</span></a>
      <div class="page-header">
        <h1>Tinjau dan bayar</h1>
        <nav class="stepper" aria-label="Tahapan pembayaran">
          <span class="stepper-item is-active">1 Tinjau pesanan</span>
          <span aria-hidden="true">·</span>
          <span class="stepper-item">2 Bayar sekali</span>
          <span aria-hidden="true">·</span>
          <span class="stepper-item">3 Terima semua voucher</span>
        </nav>
      </div>

      <div style="margin-bottom:var(--space-5);">${holdBannerHtml}</div>

      <div class="grid-2">
        <div class="stack">
          <section class="card stack-sm" aria-labelledby="guestHeading">
            <h2 id="guestHeading">Data tamu</h2>
            <p class="field-note">Terisi dari profil Anda, tidak perlu mengetik ulang. Nama harus sama dengan KTP atau paspor yang dibawa ke loket.</p>
            <div class="field">
              <label class="field-label" for="guestName">Nama lengkap</label>
              <input id="guestName" class="field-input ${errs.name ? 'has-error' : ''}" type="text" value="${UI.esc(state.user.name)}" data-guest-field="name" autocomplete="name">
              ${errs.name ? `<p class="field-error" role="alert">${UI.esc(errs.name)}</p>` : ''}
            </div>
            <div class="form-grid-2">
              <div class="field">
                <label class="field-label" for="guestEmail">Email</label>
                <input id="guestEmail" class="field-input ${errs.email ? 'has-error' : ''}" type="email" value="${UI.esc(state.user.email)}" data-guest-field="email" autocomplete="email">
                ${errs.email ? `<p class="field-error" role="alert">${UI.esc(errs.email)}</p>` : ''}
              </div>
              <div class="field">
                <label class="field-label" for="guestPhone">WhatsApp untuk kabar perubahan</label>
                <input id="guestPhone" class="field-input ${errs.phone ? 'has-error' : ''}" type="tel" value="${UI.esc(state.user.phone)}" data-guest-field="phone" autocomplete="tel">
                ${errs.phone ? `<p class="field-error" role="alert">${UI.esc(errs.phone)}</p>` : ''}
              </div>
            </div>
          </section>

          <section class="card stack-sm" aria-labelledby="providerHeading">
            <h2 id="providerHeading">Rincian per penyedia</h2>
            ${accordionsHtml}
            ${serviceFee > 0 ? `
              <div class="summary-row" style="padding:var(--space-2) var(--space-1);">
                <span>Biaya layanan platform Itinerary Jogja</span>
                <strong>${UI.fmtRp(serviceFee)}</strong>
              </div>
            ` : ''}
          </section>

          <section class="card stack-sm" aria-labelledby="payMethodHeading">
            <h2 id="payMethodHeading">Metode pembayaran</h2>
            <div class="stack-sm">${methodsHtml}</div>
          </section>

          <section class="card stack-sm" aria-labelledby="consentHeading">
            <h2 id="consentHeading">Persetujuan</h2>
            <label class="check-row">
              <input type="checkbox" id="consentRequired" ${state.checkout.consentRequired ? 'checked' : ''} data-action="toggle-consent-req">
              <span style="font-size:var(--fs-sm);">
                <strong>Wajib:</strong> kirim nama dan tanggal pesanan saya ke <strong>${UI.esc(providerListText)}</strong> agar voucher terbit. Tanpa ini pesanan tidak bisa diproses.
              </span>
            </label>
            ${errs.consent ? `<p class="field-error" role="alert">${UI.esc(errs.consent)}</p>` : ''}
            <label class="check-row">
              <input type="checkbox" id="consentPromo" ${state.checkout.consentPromo ? 'checked' : ''} data-action="toggle-consent-promo">
              <span style="font-size:var(--fs-sm);">
                <strong>Opsional:</strong> kirimi saya kabar paket dan promo. Bisa dicabut kapan saja di Privasi &amp; Izin.
              </span>
            </label>
          </section>
        </div>

        <aside class="sticky-col">
          <div class="card card-summary stack-sm" aria-live="polite">
            <p class="summary-total">${UI.fmtRp(total)}</p>
            <p style="font-weight:700;font-size:var(--fs-sm);">Total, pajak sudah termasuk</p>
            <p class="field-note">
              Anda membayar sekali. Setelah lunas, tiap penyedia menerbitkan vouchernya sendiri. Jika satu komponen gagal, Anda ditawari pengganti sebelum apa pun dibatalkan.
            </p>
            <button type="button" id="payNowBtn" class="btn btn-primary btn-wide" data-action="submit-payment" ${!state.checkout.consentRequired || state.checkout.processing ? 'disabled' : ''}>
              ${state.checkout.processing ? 'Memproses…' : `Bayar sekarang · ${UI.fmtRp(total)}`}
            </button>
            ${!state.checkout.consentRequired
              ? `<p class="field-note" style="color:var(--warn-fg);">Centang persetujuan wajib di sebelah kiri untuk mengaktifkan tombol bayar.</p>`
              : `<p class="field-note">Setelah menekan bayar, stok ditahan 15 menit.</p>`}
          </div>

          ${UI.helpCard(data.meta.orderId, 'Tinjau dan bayar')}
        </aside>
      </div>
    `;
  }

  function renderOrderStatus(state, data) {
    const order = state.order;
    const isPending = order.hotelIssueState === 'pending';
    const isReplaced = order.hotelIssueState === 'replaced';
    const isRefunded = order.hotelIssueState === 'refunded';

    const selectedRoom = data.orderSimulation.replacementRooms.find((r) => r.id === order.selectedReplacementId) || data.orderSimulation.replacementRooms[0];

    const topBanner = isPending
      ? UI.banner('warn', 'Perlu tindakan Anda.', 'Harper Malioboro baru saja penuh untuk 12–14 Des. Tiket wisata dan sewa motor Anda sudah terkonfirmasi dan tetap aman. Pilih kamar pengganti atau minta refund kamar.')
      : isReplaced
        ? UI.banner('ok', 'Kamar pengganti terkonfirmasi.', `${UI.esc(selectedRoom.name)} telah dikonfirmasi untuk 12–14 Des. Semua voucher siap dibuka.`)
        : UI.banner('info', 'Kamar hotel dibatalkan (refund diproses).', 'Dana kamar Rp850.000 dikembalikan ke QRIS asal. Tiket wisata dan sewa motor Anda tetap aktif dan aman.');

    const hotelCardClass = isPending ? 'card card-compact card-warn' : 'card card-compact';
    const hotelBadge = isPending
      ? UI.statusBadge('Perlu tindakan', 'warn', 'alert')
      : isReplaced
        ? UI.statusBadge('Terkonfirmasi', 'ok', 'check')
        : UI.statusBadge('Refund diproses', 'neutral', 'info');

    const hotelDesc = isPending
      ? 'Harper Malioboro Yogyakarta · Kamar penuh saat dikonfirmasi. Dana Rp850.000 belum diteruskan ke hotel.'
      : isReplaced
        ? `${selectedRoom.name} · 1 kamar standar · 12–14 Des 2026 (${UI.fmtRp(selectedRoom.price)}).`
        : 'Harper Malioboro dibatalkan · Refund Rp850.000 ke QRIS asal (perkiraan hingga 7 hari, contoh kebijakan).';

    const replacementCardHtml = isPending ? `
      <section class="card card-warn stack-sm" aria-labelledby="replaceHeading">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
          <h2 id="replaceHeading">Pilih kamar pengganti</h2>
          <span class="status-badge badge-warn" aria-live="polite">${UI.icon('clock', 'ui-icon-sm')}<span>Ditahan ${UI.fmtTimer(order.holdSecondsLeft)}</span></span>
        </div>
        <p style="font-size:var(--fs-sm);color:var(--text-muted);">
          Setara dan masih dekat Malioboro. Check-in tetap mulai 14.00. Kamar pengganti ditahan 30 menit untuk Anda.
        </p>

        <div class="stack-sm">
          ${data.orderSimulation.replacementRooms.map((r) => {
            const checked = order.selectedReplacementId === r.id;
            return `
              <label class="radio-card ${checked ? 'is-selected' : ''}">
                <input type="radio" name="replacementRoom" value="${r.id}" ${checked ? 'checked' : ''} data-action="select-replacement-room">
                <div style="flex:1;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                  <div>
                    <p style="font-weight:700;">${UI.esc(r.name)}</p>
                    <p class="field-note">${UI.esc(r.distance)} · ${UI.esc(r.roomDesc)}</p>
                  </div>
                  <div style="text-align:right;">
                    <p style="font-family:var(--font-display);font-weight:700;">${UI.fmtRp(r.price)}</p>
                    ${UI.statusBadge(r.diffLabel, r.diffTone)}
                  </div>
                </div>
              </label>
            `;
          }).join('')}
        </div>

        <div class="btn-group">
          <button type="button" class="btn btn-primary" data-action="confirm-replacement-room">Pakai kamar pengganti</button>
          <button type="button" class="btn btn-outline" data-action="cancel-hotel-refund">Batalkan kamar, refund Rp850.000</button>
        </div>

        <p class="field-note">
          Membatalkan kamar tidak membatalkan tiket wisata dan sewa motor. Refund kembali ke QRIS asal, perkiraan hingga 7 hari (contoh kebijakan).
        </p>
      </section>
    ` : `
      <div class="btn-group">
        <a href="#/voucher" class="btn btn-primary">Lihat bukti pesanan &amp; voucher</a>
      </div>
    `;

    return `
      <a href="#/susun" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Kembali ke beranda</span></a>
      <div class="page-header">
        <p class="page-eyebrow">Pesanan ${UI.esc(data.meta.orderId)} · ${UI.esc(data.meta.defaultDatesLabel)}</p>
        <h1>Pembayaran diterima</h1>
        <p class="page-subtitle">${UI.fmtRp(order.paidAmount)} via ${UI.esc(order.paidMethodLabel)} · ${data.meta.paidTime}</p>
      </div>

      <div style="margin-bottom:var(--space-5);">${topBanner}</div>

      <div class="grid-2">
        <div class="stack">
          <section class="stack-sm" aria-label="Status tiap penyedia">
            <h2>Status tiap penyedia</h2>

            <div class="card card-compact">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                <div class="stack-sm" style="gap:4px;">
                  ${UI.catLabel('wisata')}
                  <h3>Sistem Wisata · 4 tiket masuk</h3>
                  <p class="field-note">Keraton, Taman Sari, Prambanan, Tebing Breksi</p>
                </div>
                ${UI.statusBadge('Terkonfirmasi', 'ok', 'check')}
              </div>
            </div>

            <div class="card card-compact">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                <div class="stack-sm" style="gap:4px;">
                  ${UI.catLabel('transport')}
                  <h3>Sistem Transportasi · Yamaha NMAX 155</h3>
                  <p class="field-note">Diantar ke Stasiun Tugu 12 Des, 08.00</p>
                </div>
                ${UI.statusBadge('Terkonfirmasi', 'ok', 'check')}
              </div>
            </div>

            <div class="${hotelCardClass}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
                <div class="stack-sm" style="gap:4px;flex:1;">
                  ${UI.catLabel('hotel')}
                  <h3>Sistem Hotel</h3>
                  <p style="font-size:var(--fs-sm);">${UI.esc(hotelDesc)}</p>
                </div>
                ${hotelBadge}
              </div>
            </div>
          </section>

          ${replacementCardHtml}

          <div>
            <button type="button" class="btn btn-dashed" data-action="reset-order-sim">
              ${UI.icon('refresh', 'ui-icon-sm')}
              <span>Ulangi simulasi (khusus prototipe)</span>
            </button>
          </div>
        </div>

        <aside class="sticky-col">
          <section class="card card-compact stack-sm" aria-labelledby="timelineHeading">
            <h2 id="timelineHeading">Riwayat pesanan</h2>
            <ol class="timeline" aria-live="polite">
              ${order.timeline.map((ev) => `
                <li class="timeline-entry">
                  <p class="timeline-time">${UI.esc(ev.time)}</p>
                  <p>${UI.esc(ev.text)}</p>
                </li>
              `).join('')}
            </ol>
          </section>

          ${UI.helpCard(data.meta.orderId, isPending ? 'Kamar Harper Malioboro penuh' : 'Status pesanan')}
        </aside>
      </div>
    `;
  }

  function renderVouchers(state, data) {
    const order = state.order;
    const isRefunded = order.hotelIssueState === 'refunded';
    const roomObj = data.orderSimulation.replacementRooms.find((r) => r.id === order.selectedReplacementId) || data.orderSimulation.replacementRooms[0];
    const totalIssued = isRefunded ? 5 : 6;
    const activeTicket = data.vouchers.wisataTickets.find((t) => t.id === state.voucherSelectedWisata) || data.vouchers.wisataTickets[0];

    return `
      <a href="#/pesanan" class="back-link">${UI.icon('arrow-left', 'ui-icon-sm')}<span>Kembali ke pesanan</span></a>
      <div class="page-header" style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;">
        <div>
          <p class="page-eyebrow">Pesanan ${UI.esc(data.meta.orderId)} · ${UI.esc(data.meta.defaultDatesLabel)} · 2 dewasa</p>
          <h1>Bukti pesanan</h1>
          <div class="chip-row" style="margin-top:var(--space-3);">
            ${UI.statusBadge(`${totalIssued} dari ${totalIssued} voucher terbit`, 'ok', 'check')}
            ${UI.statusBadge(`Tersimpan offline · sinkron ${data.meta.syncTime}`, 'info')}
          </div>
        </div>
        <div class="btn-group">
          <button type="button" class="btn btn-primary" data-action="wallet-add">
            ${UI.icon('wallet', 'ui-icon-sm')}
            <span>Tambah ke Google Wallet</span>
          </button>
          <button type="button" class="btn btn-outline" data-action="share-vouchers">
            ${UI.icon('share', 'ui-icon-sm')}
            <span>Bagikan ke teman seperjalanan</span>
          </button>
        </div>
      </div>

      <div class="stack">
        <div class="voucher-grid">
          <article class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:var(--space-3);">
              ${UI.catLabel('hotel')}
              ${isRefunded ? UI.statusBadge('Dibatalkan · Refund', 'neutral', 'info') : UI.statusBadge('Terbit', 'ok', 'check')}
            </div>
            ${isRefunded ? `
              <h3>Voucher kamar dibatalkan</h3>
              <p class="field-note" style="margin-top:var(--space-2);">Kamar Harper Malioboro telah dibatalkan dan refund Rp850.000 diproses ke QRIS asal.</p>
            ` : `
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space-4);">
                <div class="stack-sm">
                  <div>
                    <p class="field-note">Voucher kamar</p>
                    <h3>${UI.esc(roomObj.voucherTitle)}</h3>
                    <p style="font-family:var(--font-display);font-weight:700;margin-top:4px;">Kode: ${data.vouchers.hotelCode}</p>
                  </div>
                  <p style="font-size:var(--fs-sm);">12–14 Des · check-in mulai 14.00 · 2 tamu. Tunjukkan QR di resepsionis dan bawa KTP atau paspor sesuai nama pemesan.</p>
                  <p class="field-note">Diterbitkan oleh Sistem Hotel · QR contoh</p>
                </div>
                ${UI.sampleQrSvg(data.vouchers.hotelCode)}
              </div>
            `}
          </article>

          <article class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:var(--space-3);">
              ${UI.catLabel('transport')}
              ${UI.statusBadge('Terbit', 'ok', 'check')}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space-4);">
              <div class="stack-sm">
                <div>
                  <p class="field-note">Voucher sewa motor</p>
                  <h3>Yamaha NMAX 155 · 3 hari</h3>
                  <p style="font-family:var(--font-display);font-weight:700;margin-top:4px;">Kode: ${data.vouchers.transportCode}</p>
                </div>
                <p style="font-size:var(--fs-sm);">Diantar ke Stasiun Tugu, 12 Des pukul 08.00. Petugas mengabari lewat WhatsApp 15 menit sebelumnya. Pengembalian di lobi hotel, 14 Des pukul 11.00.</p>
                <p class="field-note">Diterbitkan oleh Sistem Transportasi · QR contoh</p>
              </div>
              ${UI.sampleQrSvg(data.vouchers.transportCode)}
            </div>
          </article>
        </div>

        <article class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            ${UI.catLabel('wisata')}
            ${UI.statusBadge('4 tiket terbit', 'ok', 'check')}
          </div>
          <div class="voucher-wisata-wrap">
            <div class="stack-sm" role="listbox" aria-label="Pilih tiket wisata untuk melihat QR">
              ${data.vouchers.wisataTickets.map((t) => {
                const active = t.id === activeTicket.id;
                return `
                  <button type="button" role="option" aria-selected="${active}" class="ticket-selector-btn ${active ? 'is-active' : ''}" data-action="select-wisata-voucher" data-ticket-id="${t.id}">
                    <span>${UI.esc(t.title)} · ${UI.esc(t.dateText)} · ${UI.esc(t.qtyText)}</span>
                    <span class="field-note" style="font-weight:700;">${UI.esc(t.code)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--space-4);" aria-live="polite">
              <div class="stack-sm">
                <div>
                  <h3>${UI.esc(activeTicket.title)}</h3>
                  <p style="font-family:var(--font-display);font-weight:700;margin-top:4px;">Kode: ${UI.esc(activeTicket.code)}</p>
                </div>
                <p class="field-note" style="color:var(--text);">${UI.esc(activeTicket.note)}</p>
                <p class="field-note">Diterbitkan oleh Sistem Wisata · QR contoh</p>
              </div>
              ${UI.sampleQrSvg(activeTicket.code)}
            </div>
          </div>
        </article>

        <div class="grid-2-equal">
          <div class="card card-compact">
            <p><strong>Tanpa sinyal pun tetap terbuka.</strong> QR dan kode tersimpan di perangkat ini. Petugas tiap penyedia memindai QR langsung. Pembelian baru dan perubahan stok tetap butuh internet.</p>
          </div>
          <div class="card card-compact" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <p><strong>Kabar perubahan jadwal</strong> muncul di sini dan lewat notifikasi. Lihat contohnya.</p>
            <a href="#/perubahan" class="btn btn-outline">Simulasikan kabar H-1</a>
          </div>
        </div>
      </div>
    `;
  }

  return {
    renderHome,
    renderPlan,
    renderCheckout,
    renderOrderStatus,
    renderVouchers
  };
})();
