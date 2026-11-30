import React, { useEffect, useRef, useState } from 'react';
import { Building2, Cloud, Download, FileSpreadsheet, KeyRound, LogOut, Save, ShieldAlert, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatDateTimeID, toISODateLocal } from '../utils/formatters';
import { exportBackupSpreadsheet, parseBackupSpreadsheet } from '../utils/spreadsheet';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { PWAInstallButton } from '../components/ui/PWAInstallButton';

export const SettingsBackupPage: React.FC = () => {
  const { data, user, logout, updateProfile, importBackupData, clearAllData, notify, isAdmin, accessGrant, setActivePage } =
    useStore();

  const [namaUsaha, setNamaUsaha] = useState(data.profile.namaUsaha);
  const [taglineUsaha, setTaglineUsaha] = useState(data.profile.taglineUsaha);
  const [kategoriUsaha, setKategoriUsaha] = useState(data.profile.kategoriUsaha);
  const [alamat, setAlamat] = useState(data.profile.alamat);
  const [telepon, setTelepon] = useState(data.profile.telepon);
  const [namaPemilik, setNamaPemilik] = useState(data.profile.namaPemilik);
  const [emailPemilik, setEmailPemilik] = useState(data.profile.emailPemilik);
  const [batasStok, setBatasStok] = useState(String(data.profile.batasStokMenipisDefault));

  const [confirmClear, setConfirmClear] = useState(false);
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
  }, [data.profile]);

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
      mataUang: 'IDR',
      batasStokMenipisDefault: Math.max(1, Math.floor(Number(batasStok) || 5)),
    });
  };

  const handleExportSpreadsheet = () => {
    exportBackupSpreadsheet(`backup-usahaku-${toISODateLocal(new Date())}`, data);
    notify('success', 'File backup Spreadsheet (.xlsx) berhasil diunduh');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isSpreadsheet = /\.(xlsx|xls)$/i.test(file.name);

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
    if (isSpreadsheet) {
      reader.onload = () => {
        try {
          const buffer = reader.result as ArrayBuffer;
          const parsed = parseBackupSpreadsheet(buffer);
          const res = importBackupData(parsed);
          if (res.ok) syncProfileFields(parsed.profile);
        } catch {
          notify(
            'error',
            'Gagal membaca file Spreadsheet',
            'Pastikan file .xlsx berasal dari ekspor backup UsahaKu.'
          );
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      reader.onload = () => {
        const content = typeof reader.result === 'string' ? reader.result : '';
        const res = importBackupData(content);
        if (res.ok) {
          try {
            const loaded = JSON.parse(content);
            syncProfileFields(loaded?.profile);
          } catch {
            // noop
          }
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#182230]">Backup Data &amp; Pengaturan Usaha</h2>
        <p className="text-sm text-[#5D677B] mt-0.5">
          Atur identitas usaha, profil pemilik, preferensi mata uang Rupiah (IDR), serta cadangkan data ke file Spreadsheet (.xlsx).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Profil Usaha & Pemilik */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-5"
        >
          <div className="flex items-start gap-3 pb-4 border-b border-[#E6EBE8]">
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#182230]">Profil Usaha &amp; Pemilik</h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                Informasi ini ditampilkan pada header aplikasi dan ringkasan usaha Anda.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nama Usaha *
              </label>
              <input
                type="text"
                required
                value={namaUsaha}
                onChange={(e) => setNamaUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Tagline / Deskripsi Singkat Usaha
              </label>
              <input
                type="text"
                value={taglineUsaha}
                onChange={(e) => setTaglineUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Bidang / Kategori Usaha
              </label>
              <input
                type="text"
                value={kategoriUsaha}
                onChange={(e) => setKategoriUsaha(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nomor Telepon Usaha
              </label>
              <input
                type="text"
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Alamat Usaha
              </label>
              <input
                type="text"
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nama Pemilik / Pengguna *
              </label>
              <input
                type="text"
                required
                value={namaPemilik}
                onChange={(e) => setNamaPemilik(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Email Pemilik
              </label>
              <input
                type="email"
                value={emailPemilik}
                onChange={(e) => setEmailPemilik(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Mata Uang Utama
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
                Batas Default Stok Menipis
              </label>
              <input
                type="number"
                min={1}
                value={batasStok}
                onChange={(e) => setBatasStok(e.target.value)}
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
              <span>Simpan Pengaturan</span>
            </button>
          </div>
        </form>

        {/* Backup & Penyimpanan Cloud */}
        <div className="lg:col-span-5 space-y-6">
          {/* Akun Google & Sinkronisasi Cloud */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">Akun &amp; Sinkronisasi Cloud</h3>
            </div>

            <div className="flex items-center justify-between gap-3 py-2.5 border-b border-[#E6EBE8]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#182230] truncate">
                  {user?.displayName || data.profile.namaPemilik}
                </p>
                <p className="text-xs text-[#5D677B] truncate">
                  {user?.email || data.profile.emailPemilik}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#182230] bg-white hover:bg-[#F4F8F5] border border-[#DCE5DF] rounded-xl transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>

            <p className="text-xs text-[#5D677B] leading-relaxed">
              Seluruh pencatatan produk, penjualan, pelanggan, dan keuangan tersimpan otomatis di database cloud yang terhubung ke akun Google ini sehingga bisa diakses dari perangkat mana saja.
            </p>
          </div>

          {/* Status Lisensi & Aplikasi (PWA) */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">Lisensi &amp; Aplikasi Perangkat</h3>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#E6EBE8] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5D677B]">Status Akses</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#15803D] font-bold">
                  {isAdmin ? 'Pemilik / Admin Lynk.id' : 'Lisensi Resmi Aktif'}
                </span>
              </div>
              {!isAdmin && accessGrant && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5D677B]">Metode Aktivasi</span>
                  <span className="font-mono font-semibold text-[#182230]">
                    {accessGrant.grantedBy === 'license' && accessGrant.licenseCode
                      ? accessGrant.licenseCode
                      : 'Email Whitelist Resmi'}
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
                <span>Buka Panel Kelola Lisensi Lynk.id</span>
              </button>
            )}

            <PWAInstallButton variant="card" />
          </div>

          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">Backup &amp; Restore Spreadsheet</h3>
            </div>

            <p className="text-xs text-[#5D677B] leading-relaxed">
              Selain tersimpan di cloud, Anda juga dapat mengunduh salinan cadangan (backup) berformat Spreadsheet (.xlsx) secara berkala atau memulihkannya kapan saja.
            </p>

            <div className="text-xs text-[#5D677B] py-3 border-y border-[#E6EBE8] space-y-1.5">
              <p className="flex justify-between gap-2">
                <span>Terakhir diperbarui</span>
                <span className="font-mono text-[#182230] font-medium">
                  {formatDateTimeID(data.lastUpdated)}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span>Ringkasan data</span>
                <span className="font-mono text-[#182230] font-medium">
                  {data.products.length} produk · {data.sales.length} penjualan ·{' '}
                  {data.customers.length} pelanggan
                </span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExportSpreadsheet}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Ekspor Spreadsheet</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Impor Backup</span>
              </button>
            </div>
          </div>

          {/* Manajemen Data */}
          <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E6EBE8]">
              <span className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-[#182230]">Pengaturan Data</h3>
            </div>
            <p className="text-xs text-[#5D677B] leading-relaxed">
              Gunakan opsi di bawah ini jika Anda ingin memulai ulang pencatatan usaha dari awal.
            </p>
            <div>
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Kosongkan Semua Data Transaksi</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearAllData}
        title="Kosongkan Seluruh Data Usaha?"
        description="Semua produk, transaksi penjualan, pelanggan, pemasok, keuangan, dan pesanan akan dihapus permanen dari penyimpanan cloud akun Anda."
        confirmLabel="Ya, Kosongkan Semua Data"
        tone="danger"
      />
    </div>
  );
};
