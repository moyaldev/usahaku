import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  KeyRound,
  MailPlus,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { LicensePlan, LicenseStatus } from '../types/business';
import { formatDateTimeID, toISODateLocal } from '../utils/formatters';
import { exportLicensesSpreadsheet } from '../utils/spreadsheet';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { SearchableSelect } from '../components/ui/SearchableSelect';

export const LicenseAdminPage: React.FC = () => {
  const {
    adminLicenses,
    adminWhitelist,
    createLicenseCodes,
    updateLicenseStatus,
    deleteLicenseCode,
    addWhitelistedEmail,
    toggleWhitelistStatus,
    deleteWhitelistedEmail,
    notify,
  } = useStore();

  // Generator state
  const [genCount, setGenCount] = useState('5');
  const [genPlan, setGenPlan] = useState<LicensePlan>('pro');
  const [genLabel, setGenLabel] = useState('Stok Lynk.id');
  const [genBusy, setGenBusy] = useState(false);
  const [latestCodes, setLatestCodes] = useState<string[]>([]);

  // Whitelist form state
  const [wlEmail, setWlEmail] = useState('');
  const [wlName, setWlName] = useState('');
  const [wlPlan, setWlPlan] = useState<LicensePlan>('pro');
  const [wlBusy, setWlBusy] = useState(false);

  // Filters & copy state
  const [searchLic, setSearchLic] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LicenseStatus>('all');
  const [searchWl, setSearchWl] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmDeleteLic, setConfirmDeleteLic] = useState<string | null>(null);
  const [confirmDeleteWl, setConfirmDeleteWl] = useState<{ id: string; email: string } | null>(null);

  const stats = useMemo(() => {
    const available = adminLicenses.filter((l) => l.status === 'available').length;
    const active = adminLicenses.filter((l) => l.status === 'active').length;
    const revoked = adminLicenses.filter((l) => l.status === 'revoked').length;
    const wlActive = adminWhitelist.filter((w) => w.status === 'active').length;
    return {
      total: adminLicenses.length,
      available,
      active,
      revoked,
      wlActive,
    };
  }, [adminLicenses, adminWhitelist]);

  const filteredLicenses = useMemo(() => {
    const q = searchLic.trim().toLowerCase();
    return adminLicenses.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.code.toLowerCase().includes(q) ||
        l.buyerLabel.toLowerCase().includes(q) ||
        l.claimedByUid.toLowerCase().includes(q)
      );
    });
  }, [adminLicenses, searchLic, statusFilter]);

  const filteredWhitelist = useMemo(() => {
    const q = searchWl.trim().toLowerCase();
    return adminWhitelist.filter((w) => {
      if (!q) return true;
      return (
        w.email.toLowerCase().includes(q) ||
        w.buyerName.toLowerCase().includes(q) ||
        w.claimedByUid.toLowerCase().includes(q)
      );
    });
  }, [adminWhitelist, searchWl]);

  const handleCopyText = async (text: string, label = 'Disalin ke clipboard') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(text);
      notify('info', label);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      notify('error', 'Gagal menyalin ke clipboard');
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenBusy(true);
    try {
      const count = Math.min(50, Math.max(1, Number(genCount) || 1));
      const res = await createLicenseCodes(count, genPlan, genLabel);
      if (res.ok && res.codes) {
        setLatestCodes(res.codes);
      }
    } finally {
      setGenBusy(false);
    }
  };

  const handleAddWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    setWlBusy(true);
    try {
      const res = await addWhitelistedEmail(wlEmail, wlName, wlPlan);
      if (res.ok) {
        setWlEmail('');
        setWlName('');
      }
    } finally {
      setWlBusy(false);
    }
  };

  const handleExportLicenses = () => {
    exportLicensesSpreadsheet(`lisensi-usahaku-lynkid-${toISODateLocal(new Date())}`, adminLicenses);
    notify('success', 'Daftar lisensi berhasil diekspor ke Spreadsheet (.xlsx)');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E8F8F0] text-[#15803D] text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Panel Penjual Lynk.id</span>
          </span>
          <h2 className="text-xl font-bold text-[#182230] mt-1.5">
            Kelola Kode Lisensi &amp; Whitelist Pembeli
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            Buat kode unik 1 akun = 1 lisensi untuk produk digital di Lynk.id, atau daftarkan email Google pembeli secara langsung.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportLicenses}
          disabled={adminLicenses.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors disabled:opacity-50 shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Ekspor Lisensi (.xlsx)</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">Total Kode Lisensi</p>
          <p className="text-2xl font-bold font-mono text-[#182230] mt-1">{stats.total}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">Siap Jual (Tersedia)</p>
          <p className="text-2xl font-bold font-mono text-[#15803D] mt-1">{stats.available}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">Aktif Terklaim</p>
          <p className="text-2xl font-bold font-mono text-[#0F3D2E] mt-1">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">Email Whitelist Aktif</p>
          <p className="text-2xl font-bold font-mono text-[#15803D] mt-1">{stats.wlActive}</p>
        </div>
      </div>

      {/* Generators Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Generate Batch License Keys */}
        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4"
        >
          <div className="flex items-start gap-3 pb-3 border-b border-[#E6EBE8]">
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#182230]">Buat Kode Lisensi Lynk.id</h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                Buat 1 atau beberapa kode acak untuk stok voucher/kode di halaman produk Lynk.id.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Jumlah Kode (1 - 50)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Paket Lisensi
              </label>
              <SearchableSelect
                value={genPlan}
                onChange={(val) => setGenPlan(val === 'personal' ? 'personal' : 'pro')}
                options={[
                  { value: 'pro', label: 'Paket Pro (Penuh)' },
                  { value: 'personal', label: 'Paket Personal' },
                ]}
                placeholder="Pilih paket"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Label Batch / Catatan Pembeli
              </label>
              <input
                type="text"
                value={genLabel}
                onChange={(e) => setGenLabel(e.target.value)}
                placeholder="Misal: Batch Promo Lynk.id Mei"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={genBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{genBusy ? 'Membuat Kode...' : 'Generate Kode Lisensi'}</span>
          </button>

          {latestCodes.length > 0 && (
            <div className="p-4 rounded-xl bg-[#F8FBF9] border border-[#DCE5DF] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#15803D]">
                  Kode Baru Dibuat ({latestCodes.length})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(latestCodes.join('\n'), `${latestCodes.length} kode disalin`)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] rounded-lg transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  <span>Salin Semua</span>
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-xs text-[#182230]">
                {latestCodes.map((c) => (
                  <div key={c} className="flex items-center justify-between py-0.5">
                    <span>{c}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(c, `Kode ${c} disalin`)}
                      className="text-[11px] text-[#5D677B] hover:text-[#15803D]"
                    >
                      Salin
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Card 2: Direct Email Whitelist */}
        <form
          onSubmit={(e) => void handleAddWhitelist(e)}
          className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4"
        >
          <div className="flex items-start gap-3 pb-3 border-b border-[#E6EBE8]">
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <MailPlus className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#182230]">Whitelist Email Pembeli</h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                Jika pembeli menulis email Gmail saat checkout Lynk.id, tambahkan di sini agar otomatis terbuka saat login Google.
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Email Google Pembeli *
              </label>
              <input
                type="email"
                required
                value={wlEmail}
                onChange={(e) => setWlEmail(e.target.value)}
                placeholder="pembeli@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  Nama Pembeli / No Order
                </label>
                <input
                  type="text"
                  value={wlName}
                  onChange={(e) => setWlName(e.target.value)}
                  placeholder="Misal: Ibu Sari (#LYNK-102)"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  Paket Akses
                </label>
                <SearchableSelect
                  value={wlPlan}
                  onChange={(val) => setWlPlan(val === 'personal' ? 'personal' : 'pro')}
                  options={[
                    { value: 'pro', label: 'Paket Pro (Penuh)' },
                    { value: 'personal', label: 'Paket Personal' },
                  ]}
                  placeholder="Pilih paket"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={wlBusy || !wlEmail.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D2E] hover:bg-[#14532D] rounded-xl shadow-[0_4px_12px_rgba(15,61,46,0.18)] transition-colors disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            <span>{wlBusy ? 'Menyimpan...' : 'Daftarkan Email Pembeli'}</span>
          </button>

          <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#E6EBE8] text-xs text-[#5D677B] leading-relaxed">
            Tip jualan di Lynk.id: Anda bisa mencantumkan link aplikasi ini beserta <strong>panduan aktivasi</strong> di file PDF produk digital Anda, lalu kirimkan kode lisensi unik atau daftarkan email pembelinya.
          </div>
        </form>
      </div>

      {/* Table 1: Daftar Kode Lisensi */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#182230]">Daftar Kode Lisensi</h3>
            <p className="text-xs text-[#5D677B]">
              Pantau kode yang masih tersedia, sudah diklaim pembeli, atau cabut akses bila diperlukan.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchLic}
                onChange={(e) => setSearchLic(e.target.value)}
                placeholder="Cari kode atau label..."
                className="w-full sm:w-52 pl-9 pr-3 py-2 text-xs border border-[#DCE5DF] rounded-xl bg-[#F8FBF9] focus:outline-none focus:bg-white focus:border-[#15803D]"
              />
            </div>
            <div className="w-full sm:w-44">
              <SearchableSelect
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'all' | LicenseStatus)}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'available', label: 'Tersedia' },
                  { value: 'active', label: 'Aktif Terklaim' },
                  { value: 'revoked', label: 'Dicabut' },
                ]}
                placeholder="Filter status"
              />
            </div>
          </div>
        </div>

        {filteredLicenses.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5D677B] border border-dashed border-[#DCE5DF] rounded-xl">
            Belum ada kode lisensi yang sesuai filter saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] text-[11px] font-bold text-[#5D677B] uppercase tracking-wider">
                  <th className="py-2.5 pr-4">Kode Lisensi</th>
                  <th className="py-2.5 px-3">Label / Batch</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Akun Pengklaim</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EBE8] text-xs">
                {filteredLicenses.map((lic) => (
                  <tr key={lic.code} className="hover:bg-[#F8FBF9]">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#182230]">{lic.code}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(lic.code, `Kode ${lic.code} disalin`)}
                          title="Salin kode"
                          className="p-1 text-[#5D677B] hover:text-[#15803D] rounded-md hover:bg-[#E8F8F0]"
                        >
                          {copiedCode === lic.code ? (
                            <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <span className="text-[10px] text-[#5D677B]">
                        Paket {lic.plan === 'pro' ? 'Pro' : 'Personal'} · {formatDateTimeID(lic.createdAt)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#182230]">{lic.buyerLabel || '-'}</td>
                    <td className="py-3 px-3">
                      {lic.status === 'available' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#15803D] font-semibold">
                          Tersedia
                        </span>
                      )}
                      {lic.status === 'active' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0F3D2E] text-white font-semibold">
                          Aktif
                        </span>
                      )}
                      {lic.status === 'revoked' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] font-semibold">
                          Dicabut
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#5D677B]">
                      {lic.claimedByUid ? (
                        <div>
                          <span className="text-[#182230] font-medium">
                            UID: {lic.claimedByUid.slice(0, 12)}...
                          </span>
                          <span className="block text-[10px]">
                            Diklaim {formatDateTimeID(lic.claimedAt)}
                          </span>
                        </div>
                      ) : (
                        'Belum diklaim'
                      )}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {lic.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void updateLicenseStatus(lic.code, 'revoked')}
                            title="Cabut akses lisensi ini"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#B45309] bg-[#FEF5E7] hover:bg-[#FDE68A]/50 transition-colors"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Cabut</span>
                          </button>
                        )}
                        {lic.status === 'revoked' && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateLicenseStatus(
                                lic.code,
                                lic.claimedByUid ? 'active' : 'available'
                              )
                            }
                            title="Aktifkan kembali"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Pulihkan</span>
                          </button>
                        )}
                        {lic.status !== 'available' && (
                          <button
                            type="button"
                            onClick={() => void updateLicenseStatus(lic.code, 'available')}
                            title="Reset kode agar bisa dipakai akun baru"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#5D677B] bg-[#F2F4FA] hover:bg-[#E8EBF2] transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLic(lic.code)}
                          title="Hapus kode lisensi"
                          className="p-1.5 text-[#5D677B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Table 2: Daftar Email Whitelist */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#182230]">Daftar Email Whitelist</h3>
            <p className="text-xs text-[#5D677B]">
              Pembeli di daftar ini otomatis mendapatkan akses saat login dengan akun Google mereka.
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchWl}
              onChange={(e) => setSearchWl(e.target.value)}
              placeholder="Cari email atau nama pembeli..."
              className="w-full sm:w-64 pl-9 pr-3 py-2 text-xs border border-[#DCE5DF] rounded-xl bg-[#F8FBF9] focus:outline-none focus:bg-white focus:border-[#15803D]"
            />
          </div>
        </div>

        {filteredWhitelist.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5D677B] border border-dashed border-[#DCE5DF] rounded-xl">
            Belum ada email pembeli yang ditambahkan ke whitelist.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] text-[11px] font-bold text-[#5D677B] uppercase tracking-wider">
                  <th className="py-2.5 pr-4">Email Pembeli</th>
                  <th className="py-2.5 px-3">Nama / Order</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Status Klaim</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EBE8] text-xs">
                {filteredWhitelist.map((wl) => (
                  <tr key={wl.id} className="hover:bg-[#F8FBF9]">
                    <td className="py-3 pr-4">
                      <span className="font-semibold text-[#182230]">{wl.email}</span>
                      <span className="block text-[10px] text-[#5D677B]">
                        Paket {wl.plan === 'pro' ? 'Pro' : 'Personal'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#182230]">{wl.buyerName || '-'}</td>
                    <td className="py-3 px-3">
                      {wl.status === 'active' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#15803D] font-semibold">
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] font-semibold">
                          Dicabut
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#5D677B]">
                      {wl.claimedByUid ? 'Sudah Login & Aktif' : 'Menunggu Login Pertama'}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {wl.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => void toggleWhitelistStatus(wl.id, 'revoked')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#B45309] bg-[#FEF5E7] hover:bg-[#FDE68A]/50 transition-colors"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Cabut</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void toggleWhitelistStatus(wl.id, 'active')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Aktifkan</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteWl({ id: wl.id, email: wl.email })}
                          title="Hapus email dari whitelist"
                          className="p-1.5 text-[#5D677B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(confirmDeleteLic)}
        onClose={() => setConfirmDeleteLic(null)}
        onConfirm={() => {
          if (confirmDeleteLic) void deleteLicenseCode(confirmDeleteLic);
        }}
        title={`Hapus Kode Lisensi ${confirmDeleteLic || ''}?`}
        description="Jika kode ini sudah diklaim pembeli, akses akun pembeli tersebut akan otomatis dicabut."
        confirmLabel="Ya, Hapus Lisensi"
        tone="danger"
      />

      <ConfirmModal
        isOpen={Boolean(confirmDeleteWl)}
        onClose={() => setConfirmDeleteWl(null)}
        onConfirm={() => {
          if (confirmDeleteWl) void deleteWhitelistedEmail(confirmDeleteWl.id);
        }}
        title={`Hapus ${confirmDeleteWl?.email || ''} dari Whitelist?`}
        description="Akses akun pembeli terkait akan otomatis dicabut bila sebelumnya aktif lewat whitelist."
        confirmLabel="Ya, Hapus Email"
        tone="danger"
      />
    </div>
  );
};
