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

**Pemicu otomatis:** telah diverifikasi melalui endpoint Cloudflare Worker Builds berbasis script tag, bukan script name. Build produksi hanya terpicu oleh branch `cloudflare-deploy`; preview deploy memakai `--dry-run`; tidak ada deploy hook; periksa bukti rinci dan larangan merubah trigger di bagian penetapan terbaru di bawah.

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

## Penetapan rekonsiliasi dan keamanan setelah persetujuan integrasi · 1 Desember 2026

**Izin pengguna:** Pengelola JogjaTrip menyetujui integrasi kode Fase 1–10 sepanjang konsep federasi/otonomi penyedia, keselamatan sistem internal, dan tiga provider lain tidak diubah. Izin ini hanya untuk **source-only merge ke `main`**; bukan perintah migrasi D1 remote, perubahan Cloudflare production build config, aktivasi booking, atau rilis I6. Persetujuan pengguna akan dicatat pula di pembahasan PR #63; tidak mengklaim adanya review GitHub terpisah jika memang belum diberikan.

### Rekonsiliasi UI dan sembilan PR bertingkat
- Pemeriksaan Git history exact SHA PR #46–54 terhadap kandidat #63: **9/9 HEAD merupakan ancestor** (`behind_by=0` masing-masing). Perubahan sudah terangkai pada kandidat integrasi; **jangan merge ulang** secara terpisah.
- [PR UI alternatif #26](https://github.com/Sapexxx/jogjatrip-itinerary/pull/26) berbeda secara arsitektur: menukar shell dengan `#appHeader/#appMain`, menghapus `cloudflare-status.js` fail-closed pada implementasi lamanya, dan membawa palet/design token terpisah. Empat file bertabrakan: `cloudflare/web/index.html`, `cloudflare/web/tokens.css`, `cloudflare/web/cloudflare-status.js`, `cloudflare/tests/ui-status-v4.test.mjs`. Mengimpor patch PR #26 ke PR #63 akan menghilangkan pengaman atau menyulitkan konsistensi checkout, sehingga **tidak dilakukan**. UI Prompt 6 yang terintegrasi, termasuk Satu Layanan Opsi B, sudah menjalankan test regresi.
- Lighthouse mobile awal gagal karena CLS pada katalog; CSS layanan mobile kemudian diberi ruang awal tanpa mengubah status/provider maupun font desain. Hasil [CI UI 46510130563](https://github.com/Sapexxx/jogjatrip-itinerary/actions/runs/46510130563) enam route semuanya PASS (CLS Hotel 0.03971, Kendaraan 0.00616, semua lainnya <0.01; aksesibilitas dan best practices 100%). Tidak ada permintaan mutasi provider.
- PR #26 dan #46–54 dapat ditandai **superseded by #63** setelah #63 berhasil merge ke `main`, dengan komentar penyebab dan bukti ancestry. Tidak perlu membuat PR silang/provider.

### Cloudflare Workers Builds: pemeriksaan konfigurasi yang sebenarnya
Cloudflare API READ-ONLY (script `jogjatrip-itinerary`, tag `09dcaf9d045e4622acb3da05f2e4dc04`):
- `GET /accounts/{account_id}/builds/workers/{script_tag}` mengonfirmasi GitHub `Sapexxx/jogjatrip-itinerary` dengan **`git_repository.branch=cloudflare-deploy`**, bukan `main`.
- `auto_build_enabled=true`, namun satu-satunya trigger produksi `branch_includes=["cloudflare-deploy"]`, `deploy_command="npx wrangler deploy"`. **Push/merge ke `main` tidak memicu build production ini.**
- `previews_enabled=true`, tetapi preview `deploy_command="npx wrangler deploy --dry-run"`.
- `GET /builds/workers/jogjatrip-itinerary/deploy_hooks` memberi `[]`; kedua endpoint hooks dan triggers untuk staging Worker juga `[]`.
- Audit workflow GitHub yang hidup pada kandidat main tidak menemukan jalur `push: main` yang menjalankan Wrangler deploy / D1 migrate. **Syarat kode-saja terverifikasi pada konfigurasi yang diamati.** JANGAN ubah branch build dari `cloudflare-deploy` ke `main` tanpa persetujuan I6. Snapshot konfigurasi harus dicek ulang sesaat sebelum dan sesudah source merge.
- Tidak ada POST/PUT/PATCH/DELETE ke Cloudflare yang dibutuhkan, sehingga tiga sistem penyedia sama sekali tidak menerima perubahan atau permintaan transaksi dari pekerjaan ini.

### Keamanan D1, pengujian yang benar-benar dilakukan
- Production D1 (read-only): `jt_orders`, `jt_plans`, `jt_packages` dan tabel internal `_cf_KV`, **tanpa** `d1_migrations`. Staging D1 memiliki 13 migrasi dan 19 tabel; *jangan mereplikasi database antarlingkungan*.
- Skema tiga tabel legacy production telah dibandingkan dengan staging: sama. Preflight sekarang memulai SQLite memori dari **DDL legacy production**, dengan baris sentinel, lalu menjalankan seluruh 13 SQL migrasi termasuk `0001_init.sql` yang idempotent. Baris sentinel harus tetap utuh, FK check kosong, kolom hasil migrasi terverifikasi. Ini bukan migrasi production dan tidak menyentuh data real.
- Sebelum **Fase 11** produksi diizinkan: ambil backup/export D1 produksi dan verifikasi restore, cocokkan perubahan skema dan ledger migrasi, jalankan migrasi reviewed dengan izin owner secara terpisah, validasi regresi live dan rollback strategy; bahkan source sudah merged ke `main` bukan izin melakukan itu.
- **Dilarang** mengubah `cloudflare/wrangler.jsonc` ataupun `cloudflare/wrangler.phase3-staging.jsonc` dalam PR ini; semua 18 flag sumber tetap `false`, live production hanya memiliki 8 flag lama dan semuanya `false`.

### Catatan risiko residual dan keputusan
- CI siap mengintegrasikan source, selama PR #63 exact-head PASS, trigger Cloudflare masih hanya `cloudflare-deploy`, `main` tidak bergerak di tengah proses, dan tidak ada review penolakan.
- Source merge ke `main` **tidak** mengubah frontend produksi, Worker produksi, D1, maupun tiga repo provider. Tidak boleh menjalankan `wrangler deploy` atau migrasi production dalam pekerjaan ini.
- Real provider E2E 24/24 DEFERRED, tiga independence PENDING, monitor token tiga provider PENDING; release status `BLOCKED`. Semua itu adalah **gerbang Fase 11, bukan acceptance yang otomatis lulus karena source merge**.
