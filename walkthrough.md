# Security Summary

Audit keamanan menyeluruh telah dilakukan pada lapisan **backend** (`firestore.rules` & `security_spec.md`), **logika aplikasi & utilitas** (`src/context/StoreContext.tsx`, `src/utils/*`, `src/services/storageAdapter.ts`), serta **frontend UI** (`SettingsBackupPage.tsx`, `ReportsPage.tsx`, `LicenseGateScreen.tsx`, `LicenseAdminPage.tsx`, `TopHeader.tsx`, `ErrorBoundary.tsx`, `index.template.html`), disertai pemindaian dependensi (`bun audit`).

## Ringkasan Temuan & Perbaikan

| Lapisan | Temuan | Risiko | Status | Ringkasan Perbaikan |
| :--- | :--- | :--- | :--- | :--- |
| Backend (`firestore.rules`) | Pengguna dengan lisensi `revoked` atau tanpa lisensi aktif tetap dapat menjalankan query `list` pada 9 subkoleksi data usaha (`/users/{uid}/products`, `sales`, `customers`, `debtRecords`, `suppliers`, `purchases`, `finance`, `orders`, `stockHistory`) | Tinggi | Diperbaiki | Menambahkan `hasActiveLicenseAccess()` ke seluruh aturan `allow list` pada 9 subkoleksi data usaha dan men-deploy ulang `firestore.rules`. |
| Backend (`firestore.rules`) | Eskalasi paket (`plan` `'personal'` → `'pro'`) saat klaim lisensi atau whitelist di `/accessGrants/{userId}` | Tinggi | Diperbaiki | Memvalidasi `incoming().plan` harus sama persis dengan `plan` dokumen sumber di `/licenses/{licenseCode}` maupun `/emailWhitelist/{whitelistId}` pada `create` dan `update`. |
| Backend (`firestore.rules`) | Klaim `accessGrants` via whitelist tidak mewajibkan pengikatan atomik ke `emailWhitelist.claimedByUid` dan belum membatasi `affectedKeys()` pada `update` non-admin | Tinggi | Diperbaiki | Menambahkan validasi atomik `getAfter(.../emailWhitelist/...)` (`status == 'active'`, `claimedByUid == userId`), pengecekan `claimedByUid` sebelumnya, serta `affectedKeys().hasOnly(...)` pada cabang `update` non-admin. |
| Backend (`firestore.rules`) | Oracle enumerasi kode lisensi & email whitelist pada `allow get` saat `resource == null` | Sedang | Diperbaiki | Menghapus pengecualian `resource == null` pada `allow get` di `/licenses/{licenseId}` dan `/emailWhitelist/{whitelistId}` serta menyamakan pesan galat di `StoreContext.tsx`. |
| Backend (`firestore.rules`) & Frontend | Skema `avatarUrl` tidak dibatasi (`javascript:`, `data:text/html`) dan nilai numerik tidak dibatasi atas (`Infinity`/`NaN`) | Sedang | Diperbaiki | Menambahkan `isSafeAvatarUrl`, `isValidEmailFormat`, `isFiniteNonNeg`, `isFinitePositive`, dan `isFiniteProfit` di `firestore.rules`; menambahkan `sanitizeSafeUrl` dan `clampFiniteNumber` di client & UI (`TopHeader.tsx`, `LicenseGateScreen.tsx`, `StoreContext.tsx`). |
| Code (`spreadsheet.ts`, `formatters.ts`) | Potensi *Formula Injection* pada ekspor `.xlsx`/`.csv` serta kode dead-code `parseBackupSpreadsheet` yang memanggil parser `XLSX.read` (`xlsx@0.18.5`) | Tinggi | Diperbaiki | Menghapus `parseBackupSpreadsheet` dan `readSheetRows` yang tidak terpakai sehingga parser `XLSX.read` tidak pernah dipanggil atas berkas eksternal; menetralkan karakter awal rumus (`=`, `+`, `-`, `@`, tab, CR) melalui `sanitizeSpreadsheetCell` pada ekspor `.xlsx` & `.csv`. |
| Code (`StoreContext.tsx`, `storageAdapter.ts`, `SettingsBackupPage.tsx`, `ReportsPage.tsx`) | Impor & parsing JSON tanpa batas ukuran berkas, tanpa proteksi *prototype pollution*, tanpa batas jumlah dokumen, serta data lokal lama tidak dihapus setelah migrasi cloud | Tinggi | Diperbaiki | Menambahkan `safeJsonParse` (menghapus `__proto__`, `constructor`, `prototype`), batas file 5 MB (`MAX_BACKUP_FILE_BYTES`), batas dokumen per koleksi (`2.500`) dan total (`10.000`), serta pembersihan `localStorage` setelah migrasi/logout/hapus data. |
| Code (`licenseUtils.ts`) | Fallback PRNG non-kriptografis (`Math.random`) untuk pembuatan kode lisensi | Rendah | Diperbaiki | Mewajibkan `globalThis.crypto.getRandomValues` tanpa fallback `Math.random()`. |
| Frontend & Dependensi | Tautan eksternal, kebijakan referrer, batas panjang input (`maxLength`), serta advisories dependensi (`xlsx@0.18.5`, `@grpc/grpc-js` via `firebase`, `glob`/`minimatch` dev tooling) | Sedang | Dimonitor / Dimigasi | Menambahkan `<meta name="referrer" content="strict-origin-when-cross-origin" />`, `rel="noopener noreferrer"`, batas `maxLength` di formulir; risiko `xlsx.read` dihilangkan dengan menghapus parser `.xlsx` (hanya penulisan workbook yang dipakai dan sel disanitasi), sementara `xlsx@0.18.5` tidak memiliki rilis lebih baru di registry npm standar. |

## PoC Verification

Verifikasi dilakukan secara lokal dan non-destruktif terhadap rule dan helper keamanan setelah seluruh perbaikan diterapkan:

- **Validasi Firestore Security Rules**:
  - `npx eslint firestore.rules` — lulus tanpa error.
  - `deploy_firebase` — aturan keamanan baru berhasil di-deploy ke proyek `isentropic-signer-j9nlt` database `ai-studio-usahaku-08d99bb6-0018-4738-8148-b19b35bfdd24`.
- **Verifikasi Logika Keamanan Client & Utilitas**:
  - Dijalankan pengujian langsung via `npx tsx -e ...` atas `src/utils/security.ts` dan `src/utils/licenseUtils.ts`:
    - `safeJsonParse` menolak/membersihkan kunci `__proto__` dan `constructor` tanpa mencemari `Object.prototype`.
    - `sanitizeSafeUrl` menolak `javascript:alert(1)` dan `data:text/html,...` serta meloloskan URL `https://`.
    - `sanitizeSpreadsheetCell` menetralkan sel rumus (`=CMD|...`, ` +1+1`) dengan prefix `'`, sekaligus mempertahankan nilai numerik native (`-1500`).
    - `validateBackupDataset` menolak struktur backup yang tidak valid dan `clampFiniteNumber` menolak `Infinity`.
    - `generateLicenseCode('USK')` menghasilkan format `USK-XXXX-XXXX-XXXX` menggunakan `crypto.getRandomValues`.
  - Output: `ALL_SECURITY_CHECKS_PASSED`.
- **Verifikasi Build & Typecheck**:
  - `compile_applet` (`vite build`) — berhasil tanpa error.
  - `lint_applet` (`tsc --noEmit`) — berhasil tanpa error.
  - `npm run build:html` — berhasil menghasilkan bundle statis `index.html`, `app.css`, dan `app.js`.
