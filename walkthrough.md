# Security Summary

Audit keamanan menyeluruh telah dilakukan pada seluruh lapisan aplikasi **UsahaKu** — meliputi server backend, konektor layanan cloud, aturan keamanan database, utilitas keamanan & ekspor data, manajemen sesi & autentikasi, serta antarmuka pengguna — guna memperkuat pertahanan web secara menyeluruh tanpa mengganggu kenyamanan pengguna maupun pratinjau aplikasi.

## Berkas yang Ditinjau

- **Server & Konektor Cloud**: `server.ts`, `server/firestoreRest.ts`
- **Aturan & Skema Database**: `firestore.rules`, `firebase-blueprint.json`, `security_spec.md`
- **Konteks & Utilitas Keamanan Client**: `src/context/StoreContext.tsx`, `src/utils/security.ts`, `src/utils/spreadsheet.ts`, `src/utils/licenseUtils.ts`, `src/utils/formatters.ts`, `src/services/storageAdapter.ts`
- **Antarmuka & Template**: `src/components/settings/ProfileAvatarPicker.tsx`, `src/components/ui/ProfileAvatar.tsx`, `src/components/layout/TopHeader.tsx`, `src/components/ui/ErrorBoundary.tsx`, `src/pages/SettingsBackupPage.tsx`, `index.template.html`, `scripts/build-standalone.mjs`, `package.json`, `vite.config.ts`

## Ringkasan Temuan & Perbaikan

| Lapisan | Temuan | Risiko | Status | Ringkasan Perbaikan |
| :--- | :--- | :--- | :--- | :--- |
| Server HTTP (`server.ts`) | Header keamanan browser belum lengkap (belum ada *Content-Security-Policy*, *Permissions-Policy*, *Cross-Origin-Opener-Policy*, *Cross-Origin-Resource-Policy*, *X-Permitted-Cross-Domain-Policies*) | Sedang | Diperbaiki | Menambahkan CSP ketat (memblokir `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, serta skrip sebaris di mode produksi), *Permissions-Policy* (mematikan kamera, mikrofon, lokasi, pembayaran, USB), COOP, CORP, dan tetap menjaga kompatibilitas pratinjau iframe. |
| Server API (`server.ts`) | Permintaan lintas asal (*cross-origin*) yang bersifat mengubah data pada `/api/*` belum ditolak secara eksplisit terhadap mismatch `Origin` dan `Sec-Fetch-Site` | Tinggi | Diperbaiki | Menambahkan middleware validasi `Origin` / `Host` / `X-Forwarded-Host` serta penolakan `Sec-Fetch-Site: cross-site` pada seluruh permintaan `POST`, `PUT`, `PATCH`, dan `DELETE` ke `/api/*` dengan status `403`, tanpa header wildcard CORS. |
| Server Rate Limiting & Memori (`server.ts`) | Aplikasi belum mengatur `trust proxy` di balik reverse proxy sehingga pembatasan percobaan gagal membaca IP asli pengguna, dan cache sesi/rate-limit belum memiliki batas kapasitas | Tinggi | Diperbaiki | Mengaktifkan `app.set('trust proxy', 1)` agar identifikasi IP per pengguna akurat serta membatasi ukuran maksimum peta sesi (`5.000`), pelacak gagal login (`10.000`), dan cache versi reset (`5.000`) dengan pembersihan berkala. |
| Server Input & Ukuran Payload (`server.ts`) | Batas body JSON `5 MB` berlaku global termasuk rute login/admin, parser body error bawaan berpotensi bocor, `/api/data/commit` dan `buildDatasetWrites` belum memvalidasi batas koleksi serta kunci polusi objek secara penuh di server | Tinggi | Diperbaiki | Membagi batas ukuran JSON per rute (`64 KB` untuk auth/admin, `512 KB` untuk commit transaksi, `5 MB` khusus impor/migrasi backup), menambahkan pembersihan rekursif kunci berbahaya (`__proto__`, `constructor`, `prototype`), membatasi jumlah item koleksi (`2.500` per koleksi / `10.000` total) dan array item (`50`), serta handler error JSON bersih (`400`/`413`/`500`) tanpa stack trace. |
| Manajemen Sesi (`server.ts`, `StoreContext.tsx`) | Token sesi tidak dirotasi saat pengguna mengganti password, dan status akses akun pada sesi aktif belum diverifikasi ulang secara berkala terhadap database | Tinggi | Diperbaiki | Mengganti token sesi dengan token baru yang ditandatangani serta mencabut seluruh sesi lain milik akun tersebut saat ganti password (`/api/auth/change-password`), dan menambahkan verifikasi berkala status `accessGrants` / `admins` setiap 2 menit pada sesi aktif. |
| Validasi URL Gambar Profil (`security.ts`, `server.ts`, `firestore.rules`, `ProfileAvatarPicker.tsx`) | Tautan foto profil eksternal masih mengizinkan skema `http://` non-terenkripsi dan belum memblokir kredensial URL maupun host jaringan lokal/internal | Sedang | Diperbaiki | Membatasi tautan eksternal foto profil khusus ke protokol `https://` publik saja; memblokir `http://`, `javascript:`, `data:text/html`, `data:image/svg+xml`, kredensial `user:pass@`, serta host `localhost`/IP privat/metadata di client, server, maupun aturan Firestore. |
| Konektor Cloud (`server/firestoreRest.ts`) | Panggilan jaringan ke layanan autentikasi dan penyimpanan cloud belum memiliki batas waktu (*timeout*) | Sedang | Diperbaiki | Menambahkan batas waktu `15 detik` menggunakan `AbortController` pada seluruh permintaan keluar dengan pesan galat ramah pengguna (`504`). |
| Ekspor Spreadsheet (`spreadsheet.ts`) | Sel panjang foto unggahan base64 di lembar profil berisiko melebihi batas karakter sel Excel (`32.767` karakter) | Rendah | Diperbaiki | Menyingkat nilai sel gambar di atas `30.000` karakter pada ekspor `.xlsx` menjadi penanda ringkas sementara backup `.json` tetap menyimpan data lengkap tanpa kehilangan gambar. |

## Pertahanan Terverifikasi

| Area Perlindungan | Mekanisme yang Diverifikasi | Hasil |
| :--- | :--- | :--- |
| Autentikasi & Proteksi Akun | Login/aktivasi ID Registrasi diproses seluruhnya di server dengan kata sandi terenkripsi (*scrypt*), pembatasan percobaan gagal, token sesi bertanda HMAC yang hanya disimpan di memori React (bukan `localStorage`), rotasi sesi saat ganti password, serta pencabutan sesi seketika saat akses dinonaktifkan atau direset | Terverifikasi |
| Isolasi Data Pengguna | Seluruh dokumen bisnis berada di `/users/{workspaceUid}/...` dengan validasi kepemilikan (`ownerId == userId`), pemisahan sesi admin vs pelanggan, serta aturan Firestore *default-deny* dan pemeriksaan `affectedKeys().hasOnly(...)` pada setiap pembaruan | Terverifikasi |
| Keamanan Frontend & Ekspor | Nol penggunaan `dangerouslySetInnerHTML`, `innerHTML`, `eval`, atau `new Function`; sanitasi formula spreadsheet (`=`, `+`, `-`, `@`, tab, CR) pada `.xlsx` dan `.csv`; nol kunci API atau detail proyek cloud di bundel JavaScript sisi klien | Terverifikasi |
| Keamanan Dependensi | Pemindaian `bun audit` dijalankan: paket `firebase`/`firebase-admin` tidak dimuat di runtime browser maupun server proxy, peralatan build (`eslint`, `vite-plugin-pwa`) hanya berjalan saat pengembangan, dan fungsi baca spreadsheet (`XLSX.read`) tidak pernah dipanggil atas berkas eksternal | Dimigasi & Terpantau |

## PoC Verification

Seluruh skenario pengujian dilakukan secara non-destruktif terhadap server aktif (`http://localhost:3000`), utilitas keamanan, aturan Firestore, serta hasil kompilasi produksi:

1. **Verifikasi Header Keamanan & Isolasi Iframe**:
   - **Skenario**: Mengirim `GET /` ke server lokal dan memeriksa header respons HTTP.
   - **Hasil**: Server mengembalikan `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, dan `Content-Security-Policy` dengan `object-src 'none'`, sekaligus tidak mengirim `X-Powered-By` maupun header pemblokir iframe agar pratinjau tetap berfungsi normal.
2. **Penolakan Permintaan Tanpa Autentikasi & Token Palsu**:
   - **Skenario**: Mengakses `GET /api/data`, `GET /api/session`, `POST /api/data/commit`, `POST /api/admin/registrations`, `POST /api/admin/registrations/REG-TEST-1234/reset`, serta mengirim header `Authorization: Bearer forgedsessionid.invalidsignature`.
   - **Hasil**: Seluruh permintaan ditolak dengan kode status `401`.
3. **Penolakan Permintaan Lintas Asal (Cross-Origin / CSRF)**:
   - **Skenario**: Mengirim `POST /api/auth/login` dengan header `Origin: https://evil.example` dan pengujian kedua dengan `Sec-Fetch-Site: cross-site`.
   - **Hasil**: Kedua permintaan ditolak oleh server dengan kode status `403` dan pesan JSON aman sebelum memproses autentikasi.
4. **Penanganan Payload Rusak & Ukuran Berlebih**:
   - **Skenario**: Mengirim JSON tidak valid (`{bad-json`) dan payload login berukuran > 64 KB ke `POST /api/auth/login`.
   - **Hasil**: Payload rusak mengembalikan `400` (`{"ok":false,"error":"Format JSON tidak valid."}`) dan payload berlebih mengembalikan `413` (`{"ok":false,"error":"Ukuran payload melebihi batas maksimal yang diizinkan."}`) tanpa membocorkan stack trace.
5. **Pengujian Unit Utilitas Keamanan Client & Server**:
   - **Skenario**: Menjalankan skrip uji otomatis terhadap `src/utils/security.ts` dan `src/utils/licenseUtils.ts`.
   - **Hasil (`ALL_SECURITY_UNIT_CHECKS_PASSED`)**:
     - `safeJsonParse` menghapus kunci `__proto__` dan `constructor` tanpa mencemari `Object.prototype`.
     - `sanitizeSafeUrl` menolak `javascript:alert(1)`, `data:text/html,...`, `data:image/svg+xml,...`, `http://...`, URL dengan kredensial `user:pass@`, serta alamat privat/loopback (`127.0.0.1`, `169.254.169.254`, `localhost`), sementara meloloskan `https://...`, `avatar:cat:emerald`, dan `data:image/png;base64,...`.
     - `sanitizeSpreadsheetCell` menetralkan sel formula berbahaya dengan prefiks `'` sambil menjaga angka negatif native.
     - `clampFiniteNumber` menolak `Infinity` dan `validateBackupDataset` menolak struktur data cacat.
6. **Validasi Aturan Firestore, Build Produksi & Deteksi Kebocoran Rahasia**:
   - `npx eslint firestore.rules` — lulus bersih (exit code `0`) dan aturan telah di-deploy ulang ke layanan cloud.
   - `compile_applet` dan `lint_applet` (`tsc --noEmit`) — lulus tanpa error.
   - `npm run build:html` — menghasilkan `index.html`, `app.css`, dan `app.js` bersih.
   - Pemindaian string sensitif di `dist/`, `src/`, `app.js`, dan `index.html` — `ZERO_CLIENT_LEAKS` (nol kunci API atau rahasia server di bundel klien).
