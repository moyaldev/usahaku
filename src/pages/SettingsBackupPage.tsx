import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Building2, Camera, CheckCircle2, ChevronDown, Cloud, Download, Eye, EyeOff, FileJson, FileSpreadsheet, KeyRound, Lock, LogOut, Palette, Save, ShieldAlert, ShieldCheck, Trash2, Upload, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { formatDateTimeID, toISODateLocal } from '../utils/formatters';
import { exportBackupSpreadsheet, exportToJson } from '../utils/spreadsheet';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { Modal } from '../components/ui/Modal';
import { PWAInstallButton } from '../components/ui/PWAInstallButton';
import { ThemeLanguageControls } from '../components/ui/ThemeLanguageControls';
import { ProfileAvatar } from '../components/ui/ProfileAvatar';
import { ProfileAvatarPicker } from '../components/settings/ProfileAvatarPicker';
import { getCharacterOption, parseCharacterAvatar } from '../utils/avatarCharacters';
import { MAX_BACKUP_FILE_BYTES, safeJsonParse, sanitizeSafeUrl } from '../utils/security';

export const SettingsBackupPage: React.FC = () => {
  const { data, user, authStatus, logout, changePassword, updateProfile, importBackupData, clearAllData, notify, isAdmin, accessGrant, setActivePage } =
    useStore();
  const { t } = usePreferences();

  const [namaUsaha, setNamaUsaha] = useState(data.profile.namaUsaha);
  const [taglineUsaha, setTaglineUsaha] = useState(data.profile.taglineUsaha);
  const [kategoriUsaha, setKategoriUsaha] = useState(data.profile.kategoriUsaha);
  const [alamat, setAlamat] = useState(data.profile.alamat);
  const [telepon, setTelepon] = useState(data.profile.telepon);
  const [namaPemilik, setNamaPemilik] = useState(data.profile.namaPemilik);
  const [emailPemilik, setEmailPemilik] = useState(data.profile.emailPemilik);
  const [batasStok, setBatasStok] = useState(String(data.profile.batasStokMenipisDefault));
  const [avatarUrl, setAvatarUrl] = useState(data.profile.avatarUrl);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNamaUsaha(data.profile.namaUsaha);
    setTaglineUsaha(data.profile.taglineUsaha);
    setKategoriUsaha(data.profile.kategoriUsaha);
    setAlamat(data.profile.alamat);
    setTelepon(data.profile.telepon);
    setNamaPemilik(data.profile.namaPemilik);
    setEmailPemilik(data.profile.emailPemilik);
    setBatasStok(String(data.profile.batasStokMenipisDefault));
    setAvatarUrl(data.profile.avatarUrl);
  }, [data.profile]);

  const handleAvatarChange = (nextAvatarUrl: string) => {
    setAvatarUrl(nextAvatarUrl);
    updateProfile({
      ...data.profile,
      namaUsaha: namaUsaha.trim() || data.profile.namaUsaha,
      taglineUsaha: taglineUsaha.trim(),
      kategoriUsaha: kategoriUsaha.trim() || data.profile.kategoriUsaha,
      alamat: alamat.trim(),
      telepon: telepon.trim(),
      namaPemilik: namaPemilik.trim() || data.profile.namaPemilik,
      emailPemilik: emailPemilik.trim(),
      avatarUrl: nextAvatarUrl,
      mataUang: 'IDR',
      batasStokMenipisDefault: Math.max(1, Math.floor(Number(batasStok) || 5)),
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      ...data.profile,
      namaUsaha: namaUsaha.trim(),
      taglineUsaha: taglineUsaha.trim(),
      kategoriUsaha: kategoriUsaha.trim(),
      alamat: alamat.trim(),
      telepon: telepon.trim(),
      namaPemilik: namaPemilik.trim(),
      emailPemilik: emailPemilik.trim(),
      avatarUrl,
      mataUang: 'IDR',
      batasStokMenipisDefault: Math.max(1, Math.floor(Number(batasStok) || 5)),
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 8) {
      notify('error', t('Password baru minimal 8 karakter', 'New password must be at least 8 characters'));
      return;
    }
    if (newPw !== confirmNewPw) {
      notify('error', t('Konfirmasi password baru tidak cocok', 'New password confirmation does not match'));
      return;
    }
    setPwBusy(true);
    try {
      const res = await changePassword(currentPw, newPw);
      if (res.ok) {
        setCurrentPw('');
        setNewPw('');
        setConfirmNewPw('');
      }
    } finally {
      setPwBusy(false);
    }
  };

  const handleExportSpreadsheet = () => {
    exportBackupSpreadsheet(`backup-usahaku-${toISODateLocal(new Date())}`, data);
    notify(
      'success',
      t(
        'File backup Spreadsheet (.xlsx) berhasil diunduh',
        'Spreadsheet (.xlsx) export downloaded'
      )
    );
  };

  const handleExportJson = () => {
    exportToJson(`backup-usahaku-${toISODateLocal(new Date())}`, data);
    notify(
      'success',
      t(
        'File backup JSON (.json) berhasil diunduh',
        'JSON backup (.json) downloaded'
      )
    );
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isSpreadsheet = /\.(xlsx|xls)$/i.test(file.name);
    const isJson = /\.json$/i.test(file.name);

    if (isSpreadsheet) {
      notify(
        'error',
        t('File XLSX tidak dapat diimpor', 'XLSX file cannot be imported'),
        t(
          'File Spreadsheet (.xlsx) hanya untuk arsip & dibuka di Excel/Google Sheets. Gunakan file hasil Ekspor JSON (.json) untuk memulihkan atau memindahkan data ke akun lain.',
          'Spreadsheet (.xlsx) files are for archiving & viewing in Excel/Google Sheets only. Use a .json file from Export JSON to restore or migrate data.'
        )
      );
      e.target.value = '';
      return;
    }

    if (!isJson) {
      notify(
        'error',
        t('Format file tidak didukung', 'Unsupported file format'),
        t(
          'Hanya file backup berformat .json hasil Ekspor JSON yang dapat diimpor ke akun ini atau akun lain.',
          'Only .json backup files from Export JSON can be imported into this or another account.'
        )
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      notify(
        'error',
        t('Ukuran file terlalu besar', 'File size too large'),
        t(
          'Ukuran maksimal file backup JSON adalah 5 MB.',
          'Maximum JSON backup file size is 5 MB.'
        )
      );
      e.target.value = '';
      return;
    }

    const syncProfileFields = (profile?: typeof data.profile) => {
      if (!profile) return;
      setNamaUsaha(profile.namaUsaha || '');
      setTaglineUsaha(profile.taglineUsaha || '');
      setKategoriUsaha(profile.kategoriUsaha || '');
      setAlamat(profile.alamat || '');
      setTelepon(profile.telepon || '');
      setNamaPemilik(profile.namaPemilik || '');
      setEmailPemilik(profile.emailPemilik || '');
      setBatasStok(String(profile.batasStokMenipisDefault || 5));
    };

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = importBackupData(content);
      if (res.ok) {
        try {
          const loaded = safeJsonParse<{ profile?: typeof data.profile }>(content);
          syncProfileFields(loaded?.profile);
        } catch {
          // noop
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#182230]">
          {t('Backup Data & Pengaturan Usaha', 'Backup Data & Business Settings')}
        </h2>
        <p className="text-sm text-[#5D677B] mt-0.5">
          {t(
            'Atur tampilan tema, bahasa, identitas usaha, profil pemilik, serta cadangkan dan pulihkan data dalam format JSON maupun Spreadsheet (.xlsx).',
            'Customize theme, language, business profile, and back up or restore your data in JSON or Spreadsheet (.xlsx).'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Card Ringkas Foto Profil & Karakter */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                aria-label={t('Ubah foto profil', 'Change profile photo')}
                className="relative group rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 shrink-0"
              >
                <ProfileAvatar
                  avatarUrl={avatarUrl}
                  name={namaPemilik || namaUsaha || 'UK'}
                  size="lg"
                />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-lg bg-[#15803D] text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
                  <Camera className="w-3 h-3" />
                </span>
              </button>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#182230]">
                  {t('Foto Profil Akun', 'Account Profile Photo')}
                </h3>
                <p className="text-xs text-[#15803D] font-semibold mt-0.5 truncate">
                  {(() => {
                    const safe = sanitizeSafeUrl(avatarUrl, '');
                    const parsed = parseCharacterAvatar(safe);
                    if (parsed) {
                      const opt = getCharacterOption(parsed.charId);
                      return `${t('Karakter', 'Character')}: ${t(opt.labelId, opt.labelEn)}`;
                    }
                    if (safe.startsWith('data:image/')) {
                      return t('Foto Unggahan', 'Uploaded Photo');
                    }
                    if (/^https:\/\//i.test(safe)) {
                      return t('Foto dari Link URL', 'Photo from URL Link');
                    }
                    return t('Belum ada foto (Inisial nama)', 'No photo set (Initials)');
                  })()}
                </p>
                <p className="text-[11px] text-[#5D677B] mt-0.5 truncate">
                  {t(
                    'Unggah file/gambar, pakai link, atau pilih karakter non-manusia.',
                    'Upload file/image, use a link, or pick a non-human character.'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t('Atur Foto / Karakter', 'Set Photo / Character')}</span>
              </button>
              {sanitizeSafeUrl(avatarUrl, '') && (
                <button
                  type="button"
                  onClick={() => {
                    handleAvatarChange('');
                    notify('info', t('Foto profil dihapus', 'Profile photo removed'));
                  }}
                  title={t('Hapus foto profil', 'Remove profile photo')}
                  className="p-2 text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-xl transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Form Profil Usaha & Pemilik */}
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-5"
          >
            <div className="flex items-start gap-3 pb-4 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-base font-bold text-[#182230]">
                  {t('Profil Usaha & Pemilik', 'Business & Owner Profile')}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t(
                    'Informasi ini ditampilkan pada header aplikasi dan ringkasan usaha Anda.',
                    'This information appears in the app header and your business summary.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nama Usaha *', 'Business Name *')}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={namaUsaha}
                onChange={(e) => setNamaUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Tagline / Deskripsi Singkat Usaha', 'Business Tagline / Short Description')}
              </label>
              <input
                type="text"
                maxLength={200}
                value={taglineUsaha}
                onChange={(e) => setTaglineUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Bidang / Kategori Usaha', 'Business Category')}
              </label>
              <input
                type="text"
                maxLength={80}
                value={kategoriUsaha}
                onChange={(e) => setKategoriUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nomor Telepon Usaha', 'Business Phone')}
              </label>
              <input
                type="text"
                maxLength={40}
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Alamat Usaha', 'Business Address')}
              </label>
              <input
                type="text"
                maxLength={240}
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nama Pemilik / Pengguna *', 'Owner / User Name *')}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={namaPemilik}
                onChange={(e) => setNamaPemilik(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Email Pemilik', 'Owner Email')}
              </label>
              <input
                type="email"
                maxLength={120}
                value={emailPemilik}
                onChange={(e) => setEmailPemilik(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Mata Uang Utama', 'Primary Currency')}
              </label>
              <input
                type="text"
                readOnly
                value="Rupiah Indonesia (IDR)"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F4F8F5] text-[#5D677B] border border-[#E6EBE8] rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Batas Default Stok Menipis', 'Default Low-Stock Threshold')}
              </label>
              <input
                type="number"
                min={1}
                value={batasStok}
                onChange={(e) => setBatasStok(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
          </div>

            <div className="pt-4 border-t border-[#E6EBE8] flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                <Save className="w-4 h-4" />
                <span>{t('Simpan Pengaturan', 'Save Settings')}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Backup, Tampilan & Penyimpanan Cloud */}
        <div className="lg:col-span-5 space-y-6">
          {/* Tampilan & Bahasa */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <Palette className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Tampilan & Bahasa', 'Appearance & Language')}
              </h3>
            </div>
            <ThemeLanguageControls variant="card" />
          </div>

          {/* Akun Nomor Registrasi & Sinkronisasi Cloud */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Akun & Sinkronisasi Cloud', 'Account & Cloud Sync')}
              </h3>
            </div>

            <div className="flex items-center justify-between gap-3 py-2.5 border-b border-[#E6EBE8]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#182230] truncate">
                  {user?.displayName || data.profile.namaPemilik}
                </p>
                <p className="text-xs font-mono text-[#15803D] font-semibold truncate">
                  {t('ID Registrasi', 'Reg. ID')}: {user?.registrationId || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#182230] bg-white hover:bg-[#F4F8F5] border border-[#DCE5DF] rounded-xl transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('Keluar', 'Sign Out')}</span>
              </button>
            </div>

            <p className="text-xs text-[#5D677B] leading-relaxed">
              {t(
                'Seluruh pencatatan produk, penjualan, pelanggan, dan keuangan tersimpan otomatis di cloud yang terhubung ke ID Registrasi ini agar bisa dibuka dari perangkat mana saja.',
                'All products, sales, customers, and financial entries are automatically saved to the cloud under this Registration ID for multi-device access.'
              )}
            </p>
          </div>

          {/* Ubah Password */}
          {!(isAdmin && authStatus.envAdminPasscodeSet) && (
            <form
              onSubmit={(e) => void handleChangePassword(e)}
              className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-3.5"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E6EBE8]">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#182230]">
                    {t('Ubah Password Akun', 'Change Account Password')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPwFields((prev) => !prev)}
                  className="p-1.5 text-[#5D677B] hover:text-[#182230] rounded-lg"
                  title={showPwFields ? t('Sembunyikan', 'Hide') : t('Tampilkan', 'Show')}
                >
                  {showPwFields ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182230] mb-1">
                    {t('Password Saat Ini', 'Current Password')}
                  </label>
                  <input
                    type={showPwFields ? 'text' : 'password'}
                    required
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#182230] mb-1">
                      {t('Password Baru (Min. 8)', 'New Password (Min. 8)')}
                    </label>
                    <input
                      type={showPwFields ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#182230] mb-1">
                      {t('Konfirmasi Password Baru', 'Confirm New Password')}
                    </label>
                    <input
                      type={showPwFields ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      value={confirmNewPw}
                      onChange={(e) => setConfirmNewPw(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={pwBusy || !currentPw || newPw.length < 8 || confirmNewPw.length < 8}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0F3D2E] hover:bg-[#14532D] rounded-xl transition-colors disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{pwBusy ? t('Menyimpan...', 'Saving...') : t('Simpan Password Baru', 'Update Password')}</span>
              </button>

              <p className="text-[11px] text-[#5D677B] leading-relaxed">
                {t(
                  'Tip keamanan: Jika suatu saat lupa password, hubungi 081997525144 untuk melakukan Reset Password langsung pada ID Registrasi yang sama tanpa mengubah ID atau menghapus data usaha Anda. Tetap simpan Ekspor JSON berkala sebagai cadangan tambahan.',
                  'Security tip: If you ever forget your password, contact 081997525144 to reset your password on the exact same Registration ID without changing your ID or deleting your business data. Keep periodic JSON backups for extra peace of mind.'
                )}
              </p>
            </form>
          )}

          {/* Status Akses & Aplikasi (PWA) */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Status Registrasi & Aplikasi', 'Registration & Device App')}
              </h3>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#E6EBE8] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5D677B]">{t('Status Akses', 'Access Status')}</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#15803D] font-bold">
                  {isAdmin
                    ? t('Admin Utama', 'Main Admin')
                    : t('ID Registrasi Aktif', 'Registration Active')}
                </span>
              </div>
              {!isAdmin && accessGrant && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5D677B]">{t('ID Registrasi', 'Registration ID')}</span>
                  <span className="font-mono font-semibold text-[#182230]">
                    {accessGrant.registrationId}
                  </span>
                </div>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActivePage('lisensi')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] rounded-xl transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>{t('Buka Panel Nomor Registrasi', 'Open Registration IDs Panel')}</span>
              </button>
            )}

            <PWAInstallButton variant="card" />
          </div>

          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Backup & Restore (JSON & XLSX)', 'Backup & Restore (JSON & XLSX)')}
              </h3>
            </div>

            <p className="text-xs text-[#5D677B] leading-relaxed">
              {t(
                'Unduh cadangan data usaha Anda dalam format JSON (.json) atau Spreadsheet (.xlsx).',
                'Download a copy of your business data in JSON (.json) or Spreadsheet (.xlsx) format.'
              )}
            </p>

            <div className="rounded-xl border border-[#DCE5DF] bg-[#F8FBF9] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowGuide((prev) => !prev)}
                aria-expanded={showGuide}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#F1F8F4] transition-colors"
              >
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#182230]">
                  <BookOpen className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                  <span>{t('Panduan Ekspor & Impor (JSON vs XLSX)', 'Export & Import Guide (JSON vs XLSX)')}</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#5D677B] transition-transform duration-200 shrink-0 ${
                    showGuide ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>

              {showGuide && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#DCE5DF] space-y-2.5 text-xs bg-white">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <p className="text-[#182230] leading-relaxed">
                      <strong>{t('Ekspor JSON (.json):', 'Export JSON (.json):')}</strong>{' '}
                      {t(
                        'Cadangan lengkap yang dapat diimpor kembali di akun ini maupun dipindahkan ke ID Registrasi UsahaKu lainnya.',
                        'Full backup that can be re-imported into this account or migrated to another UsahaKu Registration ID.'
                      )}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <XCircle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                    <p className="text-[#5D677B] leading-relaxed">
                      <strong className="text-[#182230]">{t('Ekspor XLSX (.xlsx):', 'Export XLSX (.xlsx):')}</strong>{' '}
                      {t(
                        'Khusus untuk dibaca atau dicetak di Excel/Google Sheets dan tidak dapat diimpor ke aplikasi.',
                        'For reading or printing in Excel/Google Sheets only and cannot be imported back into the app.'
                      )}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#E6EBE8] text-[#5D677B] space-y-1">
                    <p className="font-semibold text-[#182230]">
                      {t('Cara Pindah Akun / Restore:', 'How to Migrate Account / Restore:')}
                    </p>
                    <p>
                      {t(
                        '1. Klik Ekspor JSON pada akun sumber untuk menyimpan file .json.',
                        '1. Click Export JSON on the source account to download the .json file.'
                      )}
                    </p>
                    <p>
                      {t(
                        '2. Login ke akun tujuan, lalu klik Impor JSON dan pilih file tersebut (data akun tujuan akan digantikan oleh isi backup).',
                        '2. Sign in to the target account, click Import JSON, and select that file (target account data will be replaced).'
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="text-xs text-[#5D677B] py-3 border-y border-[#E6EBE8] space-y-1.5">
              <p className="flex justify-between gap-2">
                <span>{t('Terakhir diperbarui', 'Last updated')}</span>
                <span className="font-mono text-[#182230] font-medium">
                  {formatDateTimeID(data.lastUpdated)}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span>{t('Ringkasan data', 'Data summary')}</span>
                <span className="font-mono text-[#182230] font-medium">
                  {data.products.length} {t('produk', 'products')} · {data.sales.length} {t('penjualan', 'sales')} ·{' '}
                  {data.customers.length} {t('pelanggan', 'customers')}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] border border-[#15803D]/20 rounded-xl transition-colors"
              >
                <FileJson className="w-4 h-4" />
                <span>{t('Ekspor JSON', 'Export JSON')}</span>
              </button>

              <button
                type="button"
                onClick={handleExportSpreadsheet}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t('Ekspor XLSX', 'Export XLSX')}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                <Upload className="w-4 h-4 text-[#15803D]" />
                <span>{t('Impor JSON', 'Import JSON')}</span>
              </button>
            </div>
          </div>

          {/* Manajemen Data */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Pengaturan Data', 'Data Management')}
              </h3>
            </div>
            <p className="text-xs text-[#5D677B] leading-relaxed">
              {t(
                'Gunakan opsi di bawah ini jika Anda ingin memulai ulang pencatatan usaha dari awal.',
                'Use the option below if you want to wipe your business records and start fresh.'
              )}
            </p>
            <div>
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('Kosongkan Semua Data Transaksi', 'Clear All Transaction Data')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <Modal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        title={t('Atur Foto Profil & Karakter', 'Set Profile Photo & Character')}
        maxWidthClass="max-w-lg"
      >
        <ProfileAvatarPicker
          currentAvatarUrl={avatarUrl}
          ownerName={namaPemilik || namaUsaha || 'UK'}
          onChangeAvatar={handleAvatarChange}
          onNotify={notify}
          onDone={() => setAvatarModalOpen(false)}
        />
      </Modal>

      <ConfirmModal
        isOpen={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearAllData}
        title={t('Kosongkan Seluruh Data Usaha?', 'Clear All Business Data?')}
        description={t(
          'Semua produk, transaksi penjualan, pelanggan, pemasok, keuangan, dan pesanan akan dihapus permanen dari penyimpanan cloud akun Anda.',
          'All products, sales, customers, suppliers, finance entries, and orders will be permanently deleted from your cloud account.'
        )}
        confirmLabel={t('Ya, Kosongkan Semua Data', 'Yes, Clear All Data')}
        cancelLabel={t('Batal', 'Cancel')}
        tone="danger"
      />
    </div>
  );
};
