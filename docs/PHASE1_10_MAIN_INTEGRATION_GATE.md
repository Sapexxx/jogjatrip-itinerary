# PR integrasi Fase 1–10 ke main: pemeriksaan sebelum merge (NO DEPLOY)

**Dibuat:** 1 Desember 2026 WIB. **Status awal: DRAFT / INTEGRATION APPROVAL PENDING / PRODUCTION NO-GO.**

## Sumber integrasi dan larangan
- `main` baseline `9eec756dcf37198b97f97b4f526f52a25b88e32e`, kandidat internal `feat/contract-03-rollout` `ce83cf4895e99774bac53ccbe0629233ca955eb4`: *71 commits ahead, 0 behind* pada pemeriksaan awal.
- PR #43 Contract 0.3 sudah merged. Paket stacked PR #46–54 masih OPEN; riwayat konten kandidat sudah dirangkum pada branch rollout. PR #26 UI hybrid juga masih OPEN sehingga harus direview apakah ada overlap aset dan integrasi yang perlu dipertahankan.
- PR ini **hanya untuk mengintegrasikan source**. Tidak menambahkan fitur eksternal, tidak mengubah feature flags, tidak menjalankan migrasi D1 produksi, dan tidak mengerjakan rilis ke Worker produksi. Meskipun kode nantinya dapat berada di `main`, aktivasi riil tetap harus lulus Fase 11/I6.
- Pembuatan PR tidak menandakan persetujuan otomatis. **Jangan merge sampai review dan approval PM + pemilik codebase benar-benar tercatat** dan seluruh gerbang di bawah lulus.

## CI dan UI/UX
Workflow `Phase 1–10 main integration pre-merge (NO DEPLOY)` hanya berjalan pada PR `integration/phase1-10-main-gated-20261201` menuju `main` dan memiliki `permissions.contents=read`, **tanpa Cloudflare secret, tanpa deploy**:
1. Go: `go vet ./...`, `go test -count=1 ./...`.
2. Worker: `npm ci`, `npm test`, `npm run typecheck`, Wrangler `--dry-run` untuk konfigurasi prod dan staging.
3. UI/UX: audit kontras + token, screenshot lokal desktop/mobile termasuk lebar 390 px, keyboard/ARIA, tiga itinerary browser dengan fixture dan permintaan mutasi yang ditolak.
4. D1 offline: 13 berkas migrasi dieksekusi **hanya dalam SQLite memori** setelah snapshot legacy sintetis; tes integritas foreign key dan pelestarian row; tidak ada `DROP TABLE`/`DELETE FROM`/`TRUNCATE TABLE`. Periksa 18 flags `false` di production/preview/staging dan manifest I6 masih `BLOCKED`.
5. Audit workflow mencari `push: main` yang memuat perintah Wrangler deploy nyata (dry-run dikecualikan). Ini tidak menjamin nihil hook eksternal.

**Catatan produksi D1 krusial:** inspeksi langsung Cloudflare sebelum PR menunjukkan production D1 `7fa5e947-232d-4cb1-b856-4b194fe16a5b` hanya berisi `_cf_KV`, `jt_orders`, `jt_plans`, `jt_packages`, **tidak memiliki `d1_migrations`**, sedangkan staging D1 `80b97a6c-12d6-4906-940f-09af6b9aa9a8` mencatat 13 migrasi dan 19 tabel. Prod dan staging harus tetap terpisah. Uji SQLite lokal tidak menggantikan **rencana migrasi D1 produksi**, backup, skema awal/sesudah, rollback, serta persetujuan pemilik. **Tidak ada izin menjalankan migrasi** dari dokumen ini.

**Pemicu otomatis:** GitHub Actions PR `main` mencakup CI lama, pemeriksaan katalog, dan audit UI; beberapa workflow staging memiliki syarat PR/head spesifik. Skrip preflight memblokir workflow push-main dengan perintah deployment langsung. Namun, Cloudflare Workers Builds/Git integration/hooks dari luar repo tidak dapat dipastikan dari API pada akun ini (Builds endpoints menjawab 404). Pemilik Cloudflare **wajib membuktikan** bahwa merge ke `main` tidak memicu deployment otomatis, dan mendokumentasikan cara menonaktifkan atau melindungi hook. Jangan menyamakan tidak ditemukan workflow dengan tidak ada auto-deploy.

## Gerbang keputusan integrasi kode
- [ ] Exact-head PR `main` meluluskan **semua** CI standar dan empat job preflight baru tanpa pengecualian.
- [ ] Tidak ada perubahan configuration flags; flag 18/18 OFF di tiap environment. Tidak ada perubahan produksi maupun D1.
- [ ] UI/UX tidak regresi termasuk Satu Layanan Opsi B dan Checkout Prompt 6; screenshot artefak tersedia.
- [ ] 13 migrasi lulus offline. Pemilik D1 memeriksa risiko schema production saat menjalankan kode baru yang memerlukan tabel baru; jika tidak kompatibel, siapkan penyesuaian terpisah sebelum merge.
- [ ] Tidak ada hook GitHub/Cloudflare yang deploy otomatis pada `main` atau owner secara eksplisit menonaktifkan dan memverifikasi hook tersebut.
- [ ] PR stacked #46–54 dan UI #26 sudah direkonsiliasi; tidak melakukan double merge/overwrite.
- [ ] Review dan **approval eksplisit** PM serta pemilik repository terhadap commit PR final (bukan asumsi dari keberhasilan fixture).
- [ ] Kebijakan deploy tetap NO-GO sampai 24 real provider E2E, 3 independence, live event lag, token provider, persetujuan I6 dan Fase 11 terpenuhi.

## Bukti yang tetap *bukan* acceptance
[Simulasi Fase 10 PR #62](https://github.com/Sapexxx/jogjatrip-itinerary/pull/62): 24/24 `SIMULATED_PASS`, `0/24` E2E provider riil, 3 independence PENDING. [Fase 9 PR #61](https://github.com/Sapexxx/jogjatrip-itinerary/pull/61) selesai internal; empat-provider live monitor PENDING sampai endpoint log/token ketiga provider tersedia. Release manifest di `cloudflare/docs/contract03-release-evidence.json` **BLOCKED**, `developmentDecision=ACCEPTANCE_DEFERRED_NOT_PASS`; PM dan owner approval null.

**Aturan akhir:** PR ini boleh direview dan direvisi. Jangan ubah ke ready-to-merge atau merge `main` sampai semua kotak terverifikasi; jangan jalankan deploy produksi dari PR ini. Semua feature flags harus tetap OFF.
