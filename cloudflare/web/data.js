window.ITINERARY_DATA = {
  meta: {
    brandName: 'Itinerary Jogja',
    updatedAtLabel: '14.02 WIB',
    defaultDatesLabel: '12–14 Des 2026',
    defaultDateRangeText: '12 – 14 Des 2026 (3 hari, 2 malam)',
    nights: 2,
    days: 3,
    arrivalText: 'Stasiun Tugu · tiba 12 Des, 08.00 WIB',
    arrivalShort: 'tiba di Stasiun Tugu 08.00 WIB',
    defaultParticipants: '2 dewasa, 0 anak',
    defaultBudget: 2000000,
    serviceFee: 40000,
    orderId: 'ORD-991',
    paidTime: '14.41 WIB',
    syncTime: '14.46 WIB',
    sampleUser: {
      name: 'Dewi Lestari',
      email: 'dewi@contoh.id',
      phone: '+62 812 0000 0000'
    }
  },

  providers: {
    hotel: { id: 'hotel', label: 'Hotel', systemName: 'Sistem Hotel', cancelPolicy: 'Gratis batal hingga H-3 sebelum check-in; lewat H-3 dikenakan 1 malam (contoh kebijakan).' },
    wisata: { id: 'wisata', label: 'Wisata', systemName: 'Sistem Wisata', cancelPolicy: 'Tiket dapat dijadwal ulang 1 kali hingga H-1 pukul 18.00 WIB; refund penuh bila lokasi tutup (contoh kebijakan).' },
    transport: { id: 'transport', label: 'Transportasi', systemName: 'Sistem Transportasi', cancelPolicy: 'Pembatalan gratis hingga 24 jam sebelum serah terima; setelah itu biaya admin Rp50.000 (contoh kebijakan).' }
  },

  interests: [
    'Sejarah & Budaya',
    'Alam & Pemandangan',
    'Kuliner',
    'Belanja',
    'Seni & Museum'
  ],

  vehicleModes: [
    { id: 'motor', label: 'Motor matic', itemTitle: 'Serah terima kendaraan, Yamaha NMAX 155 (matic)', detail: 'Diantar ke Stasiun Tugu · 3 hari', price: 270000, meta: 'Tersedia 5 unit · diperbarui 14.02 WIB', reason: 'Diantar langsung ke Stasiun Tugu pukul 08.00 WIB dan lincah untuk rute dalam kota maupun Prambanan.', vehicleName: 'Yamaha NMAX 155 · 3 hari' },
    { id: 'mobil', label: 'Mobil', detail: 'Daihatsu Agya (manual, lepas kunci) ke Stasiun Tugu · 3 hari', itemTitle: 'Serah terima kendaraan, Daihatsu Agya (lepas kunci)', price: 840000, meta: 'Tersedia 4 unit · deposit Rp500.000 · diperbarui 14.02 WIB', reason: 'Nyaman untuk perjalanan berdua dengan bagasi besar langsung dari Stasiun Tugu.', vehicleName: 'Daihatsu Agya · 3 hari' }
  ],

  dateOptions: [
    { id: '12-14', label: '12 – 14 Des 2026 (3 hari, 2 malam)', short: '12–14 Des 2026', days: 3, nights: 2 },
    { id: '19-21', label: '19 – 21 Des 2026 (3 hari, 2 malam)', short: '19–21 Des 2026', days: 3, nights: 2 },
    { id: '26-28', label: '26 – 28 Des 2026 (3 hari, 2 malam)', short: '26–28 Des 2026', days: 3, nights: 2 }
  ],

  planDays: [
    {
      dayNumber: 1,
      tabLabel: 'Hari 1 · Sab, 12 Des',
      dateLabel: 'Sabtu, 12 Des 2026',
      statusBanner: {
        tone: 'ok',
        title: 'Aman.',
        text: 'Jam buka, jam check-in, dan kuota cocok untuk jadwal ini. Keraton buka 09.00–14.00.'
      },
      items: [
        {
          id: 'd1-transport',
          category: 'transport',
          time: '08.00',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Serah terima kendaraan, Yamaha NMAX 155 (matic)',
          description: 'Diantar ke Stasiun Tugu · 3 hari (12–14 Des)',
          meta: 'Disediakan oleh Sistem Transportasi · tersedia 5 unit · diperbarui 14.02 WIB',
          reason: 'Tiba pas dengan kereta pukul 08.00 WIB di Stasiun Tugu tanpa perlu antre transportasi daring.',
          price: 270000,
          unitLabel: '3 hari',
          replaceable: false,
          travelNext: '2,1 km · ±10 menit (perkiraan)'
        },
        {
          id: 'd1-keraton',
          category: 'wisata',
          time: '09.00–11.30',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Keraton Yogyakarta',
          description: '2 tiket masuk · buka 09.00–14.00, busana sopan',
          meta: 'Disediakan oleh Sistem Wisata · Kuota 120 · diperbarui 14.02 WIB',
          reason: 'Sesuai minat Sejarah & Budaya, paling dekat dari Stasiun Tugu dan jam buka pas untuk pagi.',
          price: 30000,
          unitLabel: '2 tiket',
          replaceable: true,
          altGroup: 'keraton',
          travelNext: '1,2 km · ±8 menit (perkiraan)'
        },
        {
          id: 'd1-tamansari',
          category: 'wisata',
          time: '12.00–14.00',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Taman Sari Water Castle',
          description: '2 tiket masuk · area bersejarah dan pemandian',
          meta: 'Disediakan oleh Sistem Wisata · Kuota 85 · diperbarui 14.02 WIB',
          reason: 'Berjarak 1,2 km dari Keraton sehingga tidak membuang waktu di jalan.',
          price: 30000,
          unitLabel: '2 tiket',
          replaceable: true,
          altGroup: 'tamansari',
          travelNext: '2,5 km · ±12 menit (perkiraan)'
        },
        {
          id: 'd1-hotel',
          category: 'hotel',
          time: '14.30',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Check-in Harper Malioboro',
          description: '1 kamar standar · 2 malam (12–14 Des)',
          meta: 'Disediakan oleh Sistem Hotel · sisa 3 kamar · diperbarui 14.02 WIB',
          reason: 'Check-in mulai 14.00 pas setelah Taman Sari, dekat Malioboro dan ramah aksesibilitas.',
          price: 850000,
          unitLabel: '2 malam',
          replaceable: false,
          travelNext: null
        }
      ]
    },
    {
      dayNumber: 2,
      tabLabel: 'Hari 2 · Min, 13 Des',
      dateLabel: 'Minggu, 13 Des 2026',
      statusBanner: {
        tone: 'ok',
        title: 'Aman.',
        text: 'Rute timur searah (Prambanan → Tebing Breksi) menghemat ±40 menit perjalanan.'
      },
      items: [
        {
          id: 'd2-prambanan',
          category: 'wisata',
          time: '08.30–11.30',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Candi Prambanan',
          description: '2 tiket masuk wisatawan domestik · area candi utama',
          meta: 'Disediakan oleh Sistem Wisata · Kuota 140 · diperbarui 14.02 WIB',
          reason: 'Situs warisan utama sesuai minat Sejarah & Budaya, disarankan pagi agar lebih sejuk.',
          price: 100000,
          unitLabel: '2 tiket',
          replaceable: true,
          altGroup: 'prambanan',
          travelNext: '3,8 km · ±12 menit (perkiraan)'
        },
        {
          id: 'd2-breksi',
          category: 'wisata',
          time: '12.30–15.00',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Tebing Breksi',
          description: '2 tiket masuk · panorama tebing dan perbukitan',
          meta: 'Disediakan oleh Sistem Wisata · Kuota 200 · diperbarui 14.02 WIB',
          reason: 'Hanya 3,8 km dari Candi Prambanan dan memenuhi minat Alam & Pemandangan.',
          price: 20000,
          unitLabel: '2 tiket',
          replaceable: true,
          altGroup: 'breksi',
          travelNext: '16,5 km · ±35 menit (perkiraan)'
        },
        {
          id: 'd2-return-hotel',
          category: 'hotel',
          time: '16.30',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Kembali ke Harper Malioboro',
          description: 'Istirahat malam kedua di kamar yang sama',
          meta: 'Disediakan oleh Sistem Hotel · termasuk paket 2 malam · diperbarui 14.02 WIB',
          reason: 'Tiba sebelum malam agar masih punya waktu bebas di kawasan Malioboro.',
          price: 0,
          includedNote: 'Termasuk menginap',
          unitLabel: '',
          replaceable: false,
          travelNext: null
        }
      ]
    },
    {
      dayNumber: 3,
      tabLabel: 'Hari 3 · Sen, 14 Des',
      dateLabel: 'Senin, 14 Des 2026',
      statusBanner: {
        tone: 'ok',
        title: 'Aman.',
        text: 'Check-out dan serah terima motor dilakukan di titik yang sama (lobi hotel).'
      },
      items: [
        {
          id: 'd3-checkout',
          category: 'hotel',
          time: '11.00',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Check-out Harper Malioboro',
          description: 'Batas check-out standar 12.00 WIB · titip barang tersedia di resepsionis',
          meta: 'Disediakan oleh Sistem Hotel · diperbarui 14.02 WIB',
          reason: 'Waktu check-out diselaraskan dengan penjemputan kendaraan agar tidak menunggu lama.',
          price: 0,
          includedNote: 'Termasuk menginap',
          unitLabel: '',
          replaceable: false,
          travelNext: '0 km · di lobi hotel'
        },
        {
          id: 'd3-return-motor',
          category: 'transport',
          time: '11.00',
          badge: 'Dipesan di sini',
          badgeTone: 'ok-outline',
          title: 'Kembalikan motor (Yamaha NMAX 155)',
          description: 'Petugas Sistem Transportasi menjemput unit di lobi hotel',
          meta: 'Disediakan oleh Sistem Transportasi · diperbarui 14.02 WIB',
          reason: 'Anda tidak perlu datang ke garasi rental; cukup serahkan kunci di lobi hotel.',
          price: 0,
          includedNote: 'Termasuk sewa 3 hari',
          unitLabel: '',
          replaceable: false,
          travelNext: null
        }
      ]
    }
  ],

  wisataAlternatives: {
    keraton: [
      { title: 'Museum Sonobudoyo', description: '2 tiket masuk · koleksi budaya Jawa lengkap', distanceKm: 1.1, distanceMin: 6, quota: 60, price: 20000, reason: 'Paling dekat dari titik awal dan kaya artefak sejarah Jogja.' },
      { title: 'Benteng Vredeburg', description: '2 tiket masuk · museum diorama sejarah kemerdekaan', distanceKm: 1.3, distanceMin: 7, quota: 110, price: 20000, reason: 'Dekat Malioboro dan mudah dijangkau dengan motor.' },
      { title: 'Keraton Yogyakarta', description: '2 tiket masuk · buka 09.00–14.00, busana sopan', distanceKm: 2.1, distanceMin: 10, quota: 120, price: 30000, reason: 'Pilihan awal Anda; destinasi sejarah utama di pusat kota.' }
    ],
    tamansari: [
      { title: 'Alun-Alun Kidul & Pendopo', description: '2 tiket area heritage · wisata santai siang hari', distanceKm: 0.9, distanceMin: 5, quota: 150, price: 20000, reason: 'Hanya 0,9 km dari Keraton dan hemat biaya.' },
      { title: 'Taman Sari Water Castle', description: '2 tiket masuk · area bersejarah dan pemandian', distanceKm: 1.2, distanceMin: 8, quota: 85, price: 30000, reason: 'Pilihan awal Anda; arsitektur ikonik bersejarah.' },
      { title: 'Museum Kereta Keraton', description: '2 tiket masuk · koleksi kereta kencana kerajaan', distanceKm: 1.5, distanceMin: 8, quota: 70, price: 24000, reason: 'Masih satu kawasan dengan Keraton.' }
    ],
    prambanan: [
      { title: 'Candi Prambanan', description: '2 tiket masuk wisatawan domestik · area candi utama', distanceKm: 0.0, distanceMin: 0, quota: 140, price: 100000, reason: 'Pilihan awal Anda; kompleks candi Hindu terbesar.' },
      { title: 'Candi Sewu & Lumbung', description: '2 tiket masuk kawasan utara · suasana lebih tenang', distanceKm: 1.4, distanceMin: 5, quota: 95, price: 70000, reason: 'Dekat Prambanan dengan harga tiket lebih hemat.' },
      { title: 'Candi Plaosan', description: '2 tiket masuk · candi kembar dengan pemandangan sawah', distanceKm: 2.6, distanceMin: 9, quota: 120, price: 20000, reason: 'Alternatif tenang dan jauh lebih hemat.' }
    ],
    breksi: [
      { title: 'Tebing Breksi', description: '2 tiket masuk · panorama tebing dan perbukitan', distanceKm: 3.8, distanceMin: 12, quota: 200, price: 20000, reason: 'Pilihan awal Anda; paling dekat dan hemat.' },
      { title: 'Candi Ratu Boko', description: '2 tiket masuk · kompleks keraton bukit dengan pemandangan luas', distanceKm: 3.0, distanceMin: 10, quota: 90, price: 150000, reason: 'Paling dekat dari Candi Prambanan (±3 km).' },
      { title: 'Candi Ijo', description: '2 tiket masuk · candi tertinggi di perbukitan Sleman', distanceKm: 4.5, distanceMin: 14, quota: 80, price: 30000, reason: 'Pemandangan bukit tinggi yang searah dari Prambanan.' }
    ]
  },

  packages: [
    {
      id: 'heritage',
      title: 'Heritage & Merapi',
      durationMeta: '3 hr 2 mlm · 2 dewasa',
      statusText: 'Tersedia 12–14 Des',
      statusTone: 'ok',
      summary: 'H1 Candi Prambanan, Tebing Breksi · H2 Lava Tour Merapi, Museum Ullen Sentalu · H3 Check-out & kembalikan kendaraan.',
      components: [
        'Transportasi MPV + sopir (tetap)',
        'Hotel bintang 3 (dapat ditukar)',
        'Wisata 4 tiket (tetap)'
      ],
      price: 2890000,
      pricePrefix: '',
      availableOnDefault: true,
      buttonLabel: 'Lihat paket',
      buttonStyle: 'primary',
      route: '#/paket/heritage'
    },
    {
      id: 'keluarga',
      title: 'Keluarga Santai',
      durationMeta: '2 hr 1 mlm · 4 orang',
      statusText: 'Sisa 2 kamar',
      statusTone: 'warn',
      summary: 'H1 Keraton, Taman Sari · H2 Gembira Loka, check-out.',
      components: [
        'MPV lepas kunci (tetap)',
        'Hotel keluarga (dapat ditukar)'
      ],
      price: 2350000,
      pricePrefix: '',
      availableOnDefault: true,
      buttonLabel: 'Lihat paket',
      buttonStyle: 'outline',
      route: '#/paket/heritage?preset=keluarga'
    },
    {
      id: 'gunungkidul',
      title: 'Pantai Gunungkidul',
      durationMeta: '2 hr 1 mlm · 2 dewasa',
      statusText: 'Penuh 12–14 Des',
      statusTone: 'muted',
      summary: 'H1 Pantai Indrayanti, Goa Pindul · H2 HeHa Sky View, check-out.',
      components: [
        'Transportasi MPV + sopir (tetap)',
        'Penginapan pantai (dapat ditukar)'
      ],
      unavailableBanner: 'Kendaraan penuh pada tanggal ini. Tanggal terdekat yang tersedia: <strong>19–21 Des</strong>.',
      price: 1980000,
      pricePrefix: 'Mulai dari, untuk 2 orang',
      availableOnDefault: false,
      buttonLabel: 'Pilih 19–21 Des',
      buttonStyle: 'outline',
      altDateRange: '19–21 Des'
    }
  ],

  heritageDetail: {
    title: 'Heritage & Merapi',
    subtitle: '3 hari 2 malam · 2 dewasa · Yogyakarta',
    chips: [
      'Transportasi · MPV + sopir · tetap',
      'Wisata · 4 destinasi · tetap',
      'Hotel bintang 3 · dapat ditukar'
    ],
    hotelSwapOptions: [
      { id: 'harper', name: 'Harper Malioboro Yogyakarta', stars: 3, distance: '0 km dari Malioboro', note: 'Default paket · sisa 3 kamar', diff: 0 },
      { id: 'sekar', name: 'Hotel Sekar Malioboro', stars: 3, distance: '0,4 km dari Malioboro', note: 'Kolam atap · sisa 5 kamar', diff: 30000 },
      { id: 'griya', name: 'Griya Kota Malioboro', stars: 2, distance: '0,9 km dari Malioboro', note: 'Tanpa lift · hemat Rp110.000', diff: -110000 }
    ],
    days: [
      {
        dayNumber: 1,
        tabLabel: 'Hari 1 · Sab, 12 Des',
        items: [
          { time: '08.00', category: 'transport', badge: 'Tetap', badgeTone: 'neutral', title: 'Jemput di Stasiun Tugu', desc: 'Toyota Avanza + sopir, BBM termasuk; sopir menghubungi lewat WhatsApp 15 menit sebelumnya.', meta: 'Disediakan oleh Sistem Transportasi · diperbarui 14.02 WIB' },
          { time: '09.30', category: 'wisata', badge: 'Tetap', badgeTone: 'neutral', title: 'Candi Prambanan', desc: '2 tiket masuk; ±40 menit dari stasiun (perkiraan).', meta: 'Disediakan oleh Sistem Wisata · kuota cukup · diperbarui 14.02 WIB' },
          { time: '12.30', category: 'wisata', badge: 'Tetap', badgeTone: 'neutral', title: 'Tebing Breksi', desc: '2 tiket; 3,8 km dari Prambanan, searah.', meta: 'Disediakan oleh Sistem Wisata · kuota cukup · diperbarui 14.02 WIB' },
          { time: '15.00', category: 'hotel', badge: 'Dapat ditukar', badgeTone: 'navy-outline', title: 'Check-in Harper Malioboro', desc: '1 kamar standar, 2 malam, 0 km dari Malioboro, bintang 3, check-in mulai 14.00.', meta: 'Disediakan oleh Sistem Hotel · sisa 3 kamar · diperbarui 14.02 WIB', canSwapHotel: true }
        ]
      },
      {
        dayNumber: 2,
        tabLabel: 'Hari 2 · Min, 13 Des',
        items: [
          { time: '07.30', category: 'wisata', badge: 'Tetap', badgeTone: 'neutral', title: 'Lava Tour Merapi', desc: '2 tiket jeep rute pendek kawasan Kaliadem; berangkat pagi bersama sopir MPV ke titik kumpul.', meta: 'Disediakan oleh Sistem Wisata · kuota cukup · diperbarui 14.02 WIB' },
          { time: '12.00', category: 'wisata', badge: 'Tetap', badgeTone: 'neutral', title: 'Museum Ullen Sentalu', desc: '2 tiket masuk tur berpemandu; 4,5 km dari titik kumpul Merapi (±15 menit).', meta: 'Disediakan oleh Sistem Wisata · kuota cukup · diperbarui 14.02 WIB' },
          { time: '16.00', category: 'hotel', badge: 'Tetap', badgeTone: 'neutral', title: 'Kembali ke hotel', desc: 'Istirahat malam kedua di kamar yang sama.', meta: 'Disediakan oleh Sistem Hotel · diperbarui 14.02 WIB' }
        ]
      },
      {
        dayNumber: 3,
        tabLabel: 'Hari 3 · Sen, 14 Des',
        items: [
          { time: '11.00', category: 'hotel', badge: 'Tetap', badgeTone: 'neutral', title: 'Check-out hotel', desc: 'Check-out sebelum 12.00 WIB, bagasi langsung masuk ke bagasi MPV.', meta: 'Disediakan oleh Sistem Hotel · diperbarui 14.02 WIB' },
          { time: '11.30', category: 'transport', badge: 'Tetap', badgeTone: 'neutral', title: 'Pengantaran ke Stasiun Tugu & selesai', desc: 'Sopir mengantar ke Stasiun Tugu atau Bandara YIA sesuai jadwal kepulangan.', meta: 'Disediakan oleh Sistem Transportasi · diperbarui 14.02 WIB' }
        ]
      }
    ],
    included: [
      'Mobil MPV + sopir + BBM, 3 hari',
      '2 malam hotel bintang 3, kamar standar 2 tamu',
      'Tiket masuk 4 destinasi',
      'Penjemputan dan pengantaran stasiun/bandara'
    ],
    excluded: [
      'Makan dan minuman',
      'Tip sopir',
      'Pengeluaran pribadi',
      'Tiket destinasi di luar paket'
    ],
    policy: 'Gratis sampai 10 hari sebelum berangkat, setelahnya 1 malam hotel ditahan. Tiket wisata dapat dijadwal ulang satu kali. Kebijakan lengkap per penyedia tampil sebelum Anda membayar. (contoh kebijakan)',
    calendarDec2026: [
      // Dec 1, 2026 is Tuesday (index 1 in Mon-Sun grid)
      { day: 1, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 2, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 3, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 4, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 5, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 6, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 7, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 8, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 9, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 10, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 11, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 12, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 13, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 14, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 15, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 16, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 17, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 18, price: 2890000, shortPrice: '2,89jt', state: 'ok' },
      { day: 19, price: 2890000, shortPrice: '2,89jt', state: 'warn', warnNote: 'Harper Malioboro penuh pada 19–20 Des; hotel diganti otomatis ke Hotel Sekar Malioboro (bintang 3 setara, 0,4 km dari Malioboro).' },
      { day: 20, price: 2890000, shortPrice: '2,89jt', state: 'warn', warnNote: 'Harper Malioboro penuh pada 19–20 Des; hotel diganti otomatis ke Hotel Sekar Malioboro (bintang 3 setara, 0,4 km dari Malioboro).' },
      { day: 21, price: 2650000, shortPrice: '2,65jt', state: 'ok' },
      { day: 22, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 23, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 24, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 25, price: null, shortPrice: 'Penuh', state: 'full' },
      { day: 26, price: null, shortPrice: 'Penuh', state: 'full' },
      { day: 27, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 28, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 29, price: 3490000, shortPrice: '3,49jt', state: 'ok' },
      { day: 30, price: null, shortPrice: '–', state: 'unavailable' },
      { day: 31, price: null, shortPrice: '–', state: 'unavailable' }
    ]
  },

  hotelsOnly: [
    {
      id: 'pondok-seturan',
      name: 'Pondok Seturan',
      stars: 2,
      area: 'Sleman',
      facilities: ['Sarapan'],
      facilitiesText: 'Wi-Fi cepat, sarapan sederhana, parkir motor & mobil',
      distanceText: '4,8 km dari pusat kota',
      distanceKm: 4.8,
      roomsLeft: 8,
      pricePerNight: 275000
    },
    {
      id: 'wisma-taman-sari',
      name: 'Wisma Taman Sari',
      stars: 2,
      area: 'Taman Sari',
      facilities: ['Sarapan'],
      facilitiesText: 'Sarapan, teras taman, akses jalan kaki ke Taman Sari',
      distanceText: '0,3 km dari Taman Sari',
      distanceKm: 0.3,
      roomsLeft: 6,
      pricePerNight: 320000
    },
    {
      id: 'griya-kota-malioboro',
      name: 'Griya Kota Malioboro',
      stars: 2,
      area: 'Malioboro',
      facilities: ['Sarapan'],
      facilitiesText: 'Sarapan, AC, tanpa lift (tangga lantai 2)',
      distanceText: '0,9 km dari Malioboro',
      distanceKm: 0.9,
      roomsLeft: 2,
      pricePerNight: 395000
    },
    {
      id: 'harper-malioboro',
      name: 'Harper Malioboro Yogyakarta',
      stars: 3,
      area: 'Malioboro',
      facilities: ['Sarapan', 'Kolam renang', 'Kursi roda'],
      facilitiesText: 'Sarapan, kolam renang, akses kursi roda & lift',
      distanceText: '0,1 km dari Malioboro',
      distanceKm: 0.1,
      roomsLeft: 3,
      pricePerNight: 425000
    },
    {
      id: 'sekar-malioboro',
      name: 'Hotel Sekar Malioboro',
      stars: 3,
      area: 'Malioboro',
      facilities: ['Sarapan', 'Kolam renang'],
      facilitiesText: 'Sarapan, kolam atap, resepsionis 24 jam',
      distanceText: '0,4 km dari Malioboro',
      distanceKm: 0.4,
      roomsLeft: 5,
      pricePerNight: 440000
    },
    {
      id: 'langgeng-prambanan',
      name: 'Langgeng Resort Prambanan',
      stars: 4,
      area: 'Prambanan',
      facilities: ['Sarapan', 'Kolam renang', 'Kursi roda'],
      facilitiesText: 'Sarapan, kolam renang taman, akses kursi roda',
      distanceText: '1,2 km dari Prambanan',
      distanceKm: 1.2,
      roomsLeft: 1,
      pricePerNight: 780000
    }
  ],

  vehiclesOnly: [
    {
      id: 'honda-beat',
      name: 'Honda Beat',
      kind: 'Motor',
      rentalMode: 'Lepas kunci',
      transmission: 'Matic',
      capacityText: '1 orang + 1 boncengan · helm 2 · bagasi kecil',
      deposit: 0,
      depositText: 'Tanpa deposit',
      unitsLeft: 7,
      pricePerDay: 70000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    },
    {
      id: 'yamaha-nmax',
      name: 'Yamaha NMAX 155',
      kind: 'Motor',
      rentalMode: 'Lepas kunci',
      transmission: 'Matic',
      capacityText: '1 orang + 1 boncengan · helm 2 · bagasi jok luas',
      deposit: 0,
      depositText: 'Tanpa deposit',
      unitsLeft: 3,
      pricePerDay: 90000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    },
    {
      id: 'daihatsu-agya',
      name: 'Daihatsu Agya',
      kind: 'Mobil',
      rentalMode: 'Lepas kunci',
      transmission: 'Manual',
      capacityText: '4 penumpang · 2 koper sedang · AC',
      deposit: 500000,
      depositText: 'Deposit Rp500.000',
      unitsLeft: 4,
      pricePerDay: 280000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    },
    {
      id: 'toyota-avanza-matic',
      name: 'Toyota Avanza',
      kind: 'Mobil',
      rentalMode: 'Lepas kunci',
      transmission: 'Matic',
      capacityText: '6 penumpang · 3 koper · AC ganda',
      deposit: 1000000,
      depositText: 'Deposit Rp1.000.000',
      unitsLeft: 2,
      pricePerDay: 380000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    },
    {
      id: 'toyota-avanza-sopir',
      name: 'Toyota Avanza + sopir',
      kind: 'Mobil',
      rentalMode: 'Dengan sopir',
      transmission: 'Matic',
      capacityText: '6 penumpang · 10 jam/hari · BBM termasuk',
      deposit: 0,
      depositText: 'Tanpa deposit (dengan sopir)',
      unitsLeft: 3,
      pricePerDay: 620000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    },
    {
      id: 'toyota-hiace-sopir',
      name: 'Toyota Hiace + sopir',
      kind: 'Mobil',
      rentalMode: 'Dengan sopir',
      transmission: 'Manual',
      capacityText: '12 penumpang · bagasi besar · 10 jam/hari',
      deposit: 0,
      depositText: 'Tanpa deposit (dengan sopir)',
      unitsLeft: 1,
      pricePerDay: 1100000,
      handoverPoints: ['Stasiun Tugu', 'Bandara YIA', 'Hotel Anda']
    }
  ],

  paymentMethods: [
    { id: 'qris', title: 'QRIS', desc: 'Semua e-wallet dan m-banking. Berlaku 15 menit.' },
    { id: 'ewallet', title: 'E-wallet', desc: 'GoPay, ShopeePay, DANA, OVO. Anda dibuka ke aplikasi e-wallet, lalu kembali ke sini.' },
    { id: 'va', title: 'Virtual Account bank', desc: 'BCA, Mandiri, BNI, BRI. Batas bayar sesuai bank.' },
    { id: 'card', title: 'Kartu kredit atau debit', desc: 'Visa, Mastercard, JCB.' }
  ],

  orderSimulation: {
    replacementRooms: [
      {
        id: 'sekar',
        name: 'Hotel Sekar Malioboro',
        distance: '0,4 km',
        roomDesc: 'kamar standar 2 tamu',
        price: 880000,
        diffLabel: 'Tambah Rp30.000',
        diffTone: 'warn',
        voucherTitle: 'Hotel Sekar Malioboro · kamar pengganti'
      },
      {
        id: 'griya',
        name: 'Griya Kota Malioboro',
        distance: '0,9 km',
        roomDesc: 'kamar standar 2 tamu',
        price: 790000,
        diffLabel: 'Hemat Rp60.000',
        diffTone: 'ok',
        voucherTitle: 'Griya Kota Malioboro · kamar pengganti'
      }
    ],
    initialTimeline: [
      { time: '14.41', text: 'Pembayaran QRIS Rp1.340.000 diterima' },
      { time: '14.41', text: 'Sistem Wisata menerbitkan 4 tiket' },
      { time: '14.42', text: 'Sistem Transportasi mengonfirmasi motor' },
      { time: '14.42', text: 'Sistem Hotel: kamar Harper Malioboro penuh. Dicoba ulang 2 kali' },
      { time: '14.43', text: 'Menunggu keputusan Anda. Kamar pengganti ditahan 30 menit.' }
    ]
  },

  vouchers: {
    hotelCode: 'HTL-48213',
    transportCode: 'TRX-77310',
    wisataTickets: [
      {
        id: 'keraton',
        title: 'Keraton Yogyakarta',
        dateText: '12 Des',
        qtyText: '2 tiket',
        code: 'WSA-1201',
        note: 'Berlaku 12 Des. Busana sopan. Jam operasional dapat berbeda per unit, jadi cek papan jadwal di loket. Tunjukkan QR di gerbang.'
      },
      {
        id: 'tamansari',
        title: 'Taman Sari Water Castle',
        dateText: '12 Des',
        qtyText: '2 tiket',
        code: 'WSA-1202',
        note: 'Berlaku 12 Des. Area lorong bawah tanah memiliki anak tangga sempit. Tunjukkan QR di loket masuk.'
      },
      {
        id: 'prambanan',
        title: 'Candi Prambanan',
        dateText: '13 Des',
        qtyText: '2 tiket',
        code: 'WSA-1301',
        note: 'Berlaku 13 Des. Masuk melalui gerbang wisata domestik mulai pukul 06.30 WIB. Tunjukkan QR di gerbang.'
      },
      {
        id: 'breksi',
        title: 'Tebing Breksi',
        dateText: '13 Des',
        qtyText: '2 tiket',
        code: 'WSA-1302',
        note: 'Berlaku 13 Des. Area terbuka di perbukitan, disarankan membawa pelindung matahari. Tunjukkan QR di pos masuk.'
      }
    ]
  },

  day2Change: {
    alternatives: [
      { id: 'ratu-boko', name: 'Candi Ratu Boko', distance: '±3 km dari Prambanan, ±10 menit', quota: 90, diffText: 'Tambah Rp130.000 (setelah refund Breksi)', price: 150000 },
      { id: 'candi-ijo', name: 'Candi Ijo', distance: '±4,5 km dari Prambanan, ±14 menit', quota: 80, diffText: 'Tambah Rp10.000 (setelah refund Breksi)', price: 30000 },
      { id: 'candi-banyunibo', name: 'Candi Banyunibo', distance: '±2,4 km dari Prambanan, ±8 menit', quota: 120, diffText: 'Hemat Rp0 (setara refund Breksi)', price: 20000 }
    ],
    timeline: [
      { time: '17.40', text: 'Sistem Wisata: Tebing Breksi tutup sementara 13 Des.' },
      { time: '17.41', text: 'Itinerary mencari pengganti dalam radius 5 km.' },
      { time: '17.42', text: 'Usulan dikirim ke Anda. Kami tidak mengirim kabar larut malam.' }
    ]
  },

  hotelSystem: {
    hotelName: 'Harper Malioboro',
    roomTitle: 'Kamar Deluxe · 2 malam',
    basePrice: 850000,
    subtitle: 'Kamar Deluxe · 12–14 Des 2026 · 2 malam · 2 tamu',
    wisataAddOns: [
      { id: 'hs-sonobudoyo', title: 'Museum Sonobudoyo', distance: '1,1 km', stockText: 'sisa 60', price: 20000, unitText: 'Rp10.000 × 2 tiket', provider: 'Sistem Wisata' },
      { id: 'hs-keraton', title: 'Keraton Yogyakarta', distance: '1,5 km', stockText: 'sisa 120', price: 30000, unitText: 'Rp15.000 × 2 tiket', provider: 'Sistem Wisata' },
      { id: 'hs-tamansari', title: 'Taman Sari Water Castle', distance: '2,4 km', stockText: 'sisa 85', price: 30000, unitText: 'Rp15.000 × 2 tiket', provider: 'Sistem Wisata' },
      { id: 'hs-gembiraloka', title: 'Gembira Loka Zoo', distance: '4,8 km', stockText: 'sisa 300', price: 120000, unitText: 'Rp60.000 × 2', provider: 'Sistem Wisata' }
    ],
    transportAddOns: [
      { id: 'hs-beat', title: 'Honda Beat / Scoopy (matic)', stockText: 'sisa 8', price: 210000, unitText: 'Rp70.000 × 3 hari', provider: 'Sistem Transportasi' },
      { id: 'hs-nmax', title: 'Yamaha NMAX 155 (matic)', stockText: 'sisa 5', price: 270000, unitText: 'Rp90.000 × 3 hari', provider: 'Sistem Transportasi' },
      { id: 'hs-avanza', title: 'Toyota Avanza / Xenia (MPV, lepas kunci)', stockText: 'sisa 3', price: 900000, unitText: 'Rp300.000 × 3 hari', provider: 'Sistem Transportasi' }
    ]
  }
};
