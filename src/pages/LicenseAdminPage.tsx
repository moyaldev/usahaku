import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { LicensePlan, RegistrationStatus } from '../types/business';
import { formatDateTimeID, toISODateLocal } from '../utils/formatters';
import { normalizeRegistrationId } from '../utils/licenseUtils';
import { exportRegistrationsSpreadsheet } from '../utils/spreadsheet';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { SearchableSelect } from '../components/ui/SearchableSelect';

export const LicenseAdminPage: React.FC = () => {
  const {
    adminRegistrations,
    refreshRegistrations,
    createRegistrations,
    updateRegistrationStatus,
    resetRegistrationPassword,
    deleteRegistration,
    notify,
  } = useStore();
  const { t } = usePreferences();

  // Batch generator state
  const [genCount, setGenCount] = useState('5');
  const [genPlan, setGenPlan] = useState<LicensePlan>('pro');
  const [genLabel, setGenLabel] = useState('Pelanggan UsahaKu');
  const [genBusy, setGenBusy] = useState(false);
  const [latestIds, setLatestIds] = useState<string[]>([]);

  // Custom Registration ID form state
  const [customId, setCustomId] = useState('');
  const [customName, setCustomName] = useState('');
  const [customPlan, setCustomPlan] = useState<LicensePlan>('pro');
  const [customBusy, setCustomBusy] = useState(false);

  // Filters & actions
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [refreshBusy, setRefreshBusy] = useState(false);

  const stats = useMemo(() => {
    const pending = adminRegistrations.filter((r) => r.status === 'pending').length;
    const active = adminRegistrations.filter((r) => r.status === 'active').length;
    const revoked = adminRegistrations.filter((r) => r.status === 'revoked').length;
    return {
      total: adminRegistrations.length,
      pending,
      active,
      revoked,
    };
  }, [adminRegistrations]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return adminRegistrations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.registrationId.toLowerCase().includes(q) ||
        r.buyerLabel.toLowerCase().includes(q) ||
        r.claimedByUid.toLowerCase().includes(q)
      );
    });
  }, [adminRegistrations, searchQuery, statusFilter]);

  const handleCopyText = async (
    text: string,
    label = t('Disalin ke clipboard', 'Copied to clipboard')
  ) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(text);
      notify('info', label);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('error', t('Gagal menyalin ke clipboard', 'Failed to copy to clipboard'));
    }
  };

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenBusy(true);
    try {
      const count = Math.min(50, Math.max(1, Number(genCount) || 1));
      const res = await createRegistrations({
        count,
        plan: genPlan,
        buyerLabel: genLabel,
      });
      if (res.ok && res.registrationIds) {
        setLatestIds(res.registrationIds);
      }
    } finally {
      setGenBusy(false);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRegistrationId(customId);
    if (normalized.length < 4) {
      notify(
        'error',
        t(
          'ID Registrasi minimal 4 karakter (huruf, angka, atau tanda hubung)',
          'Registration ID must be at least 4 characters (letters, numbers, or dashes)'
        )
      );
      return;
    }

    setCustomBusy(true);
    try {
      const res = await createRegistrations({
        customRegistrationId: normalized,
        plan: customPlan,
        buyerLabel: customName.trim() || 'Pelanggan UsahaKu',
      });
      if (res.ok) {
        setLatestIds(res.registrationIds || [normalized]);
        setCustomId('');
        setCustomName('');
      }
    } finally {
      setCustomBusy(false);
    }
  };

  const handleRefreshList = async () => {
    setRefreshBusy(true);
    try {
      const res = await refreshRegistrations();
      if (res.ok) {
        notify('info', t('Daftar nomor registrasi disinkronkan', 'Registration list synced'));
      }
    } finally {
      setRefreshBusy(false);
    }
  };

  const handleToggleRegStatus = async (
    registrationId: string,
    nextStatus: Extract<RegistrationStatus, 'active' | 'revoked'>
  ) => {
    setBusyRegId(registrationId);
    try {
      await updateRegistrationStatus(registrationId, nextStatus);
    } finally {
      setBusyRegId(null);
    }
  };

  const handleResetRegPassword = async (registrationId: string) => {
    setBusyRegId(registrationId);
    try {
      await resetRegistrationPassword(registrationId);
    } finally {
      setBusyRegId(null);
    }
  };

  const handleDeleteReg = async (registrationId: string) => {
    setBusyRegId(registrationId);
    try {
      await deleteRegistration(registrationId);
    } finally {
      setBusyRegId(null);
    }
  };

  const handleExportRegistrations = () => {
    exportRegistrationsSpreadsheet(
      `nomor-registrasi-usahaku-${toISODateLocal(new Date())}`,
      adminRegistrations
    );
    notify(
      'success',
      t(
        'Daftar nomor registrasi berhasil diekspor ke Spreadsheet (.xlsx)',
        'Registration IDs exported to Spreadsheet (.xlsx)'
      )
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E8F8F0] text-[#15803D] text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('Panel Admin UsahaKu', 'UsahaKu Admin Panel')}</span>
          </span>
          <h2 className="text-xl font-bold text-[#182230] mt-1.5">
            {t('Kelola Nomor Registrasi Pengguna', 'Manage User Registration IDs')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Terbitkan ID Registrasi untuk pelanggan. Pelanggan menggunakan ID Registrasi tersebut untuk membuat password sendiri dan masuk ke akun mereka.',
              'Issue Registration IDs to customers. Customers use their ID to create their own password and sign in.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportRegistrations}
          disabled={adminRegistrations.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors disabled:opacity-50 shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>{t('Ekspor Daftar (.xlsx)', 'Export List (.xlsx)')}</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">
            {t('Total Nomor Registrasi', 'Total Registration IDs')}
          </p>
          <p className="text-2xl font-bold font-mono text-[#182230] mt-1">{stats.total}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">
            {t('Menunggu Buat Password', 'Pending Password Setup')}
          </p>
          <p className="text-2xl font-bold font-mono text-[#15803D] mt-1">{stats.pending}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">
            {t('Akun Aktif', 'Active Accounts')}
          </p>
          <p className="text-2xl font-bold font-mono text-[#0F3D2E] mt-1">{stats.active}</p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <p className="text-xs font-medium text-[#5D677B]">
            {t('Dinonaktifkan', 'Revoked')}
          </p>
          <p className="text-2xl font-bold font-mono text-[#DC2626] mt-1">{stats.revoked}</p>
        </div>
      </div>

      {/* Generators Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Generate Batch Random Registration IDs */}
        <form
          onSubmit={(e) => void handleGenerateBatch(e)}
          className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4"
        >
          <div className="flex items-start gap-3 pb-3 border-b border-[#E6EBE8]">
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Buat Nomor Registrasi Acak (Batch)', 'Generate Random Registration IDs')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t(
                  'Buat 1 atau beberapa ID Registrasi unik otomatis untuk diberikan ke pelanggan.',
                  'Generate 1 or more unique Registration IDs automatically for your customers.'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Jumlah Nomor (1 - 50)', 'Number of IDs (1 - 50)')}
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={genCount}
                onChange={(e) => setGenCount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Paket Akses', 'Access Plan')}
              </label>
              <SearchableSelect
                value={genPlan}
                onChange={(val) => setGenPlan(val === 'personal' ? 'personal' : 'pro')}
                options={[
                  { value: 'pro', label: t('Paket Pro (Penuh)', 'Pro Plan (Full)') },
                  { value: 'personal', label: t('Paket Personal', 'Personal Plan') },
                ]}
                placeholder={t('Pilih paket', 'Select plan')}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Label Batch / Keterangan', 'Batch Label / Note')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={genLabel}
                onChange={(e) => setGenLabel(e.target.value)}
                placeholder={t('Misal: Pelanggan Batch Mei', 'E.g.: May Batch Customers')}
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
            <span>
              {genBusy
                ? t('Membuat Nomor Registrasi...', 'Generating IDs...')
                : t('Generate Nomor Registrasi', 'Generate Registration IDs')}
            </span>
          </button>

          {latestIds.length > 0 && (
            <div className="p-4 rounded-xl bg-[#F8FBF9] border border-[#DCE5DF] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#15803D]">
                  {t('Nomor Registrasi Baru', 'Newly Created Registration IDs')} ({latestIds.length})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(
                      latestIds.join('\n'),
                      t(`${latestIds.length} nomor disalin`, `${latestIds.length} IDs copied`)
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] rounded-lg transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  <span>{t('Salin Semua', 'Copy All')}</span>
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-xs text-[#182230]">
                {latestIds.map((id) => (
                  <div key={id} className="flex items-center justify-between py-0.5">
                    <span>{id}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(id, t(`ID ${id} disalin`, `ID ${id} copied`))
                      }
                      className="text-[11px] text-[#5D677B] hover:text-[#15803D]"
                    >
                      {t('Salin', 'Copy')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Card 2: Create Custom Registration ID */}
        <form
          onSubmit={(e) => void handleCreateCustom(e)}
          className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4"
        >
          <div className="flex items-start gap-3 pb-3 border-b border-[#E6EBE8]">
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#182230]">
                {t('Buat Nomor Registrasi Kustom', 'Create Custom Registration ID')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t(
                  'Tentukan ID Registrasi khusus untuk pelanggan tertentu beserta nama/catatan order.',
                  'Set a specific Registration ID for a buyer along with their name or order note.'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('ID Registrasi Kustom *', 'Custom Registration ID *')}
              </label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={64}
                value={customId}
                onChange={(e) => setCustomId(normalizeRegistrationId(e.target.value))}
                placeholder="TOKO-MAJU-01"
                className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Nama Pelanggan / No Order', 'Customer Name / Order No.')}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={t('Misal: Ibu Sari (#ORD-102)', 'E.g.: Sari (#ORD-102)')}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Paket Akses', 'Access Plan')}
                </label>
                <SearchableSelect
                  value={customPlan}
                  onChange={(val) => setCustomPlan(val === 'personal' ? 'personal' : 'pro')}
                  options={[
                    { value: 'pro', label: t('Paket Pro (Penuh)', 'Pro Plan (Full)') },
                    { value: 'personal', label: t('Paket Personal', 'Personal Plan') },
                  ]}
                  placeholder={t('Pilih paket', 'Select plan')}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={customBusy || customId.trim().length < 4}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D2E] hover:bg-[#14532D] rounded-xl shadow-[0_4px_12px_rgba(15,61,46,0.18)] transition-colors disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>
              {customBusy
                ? t('Menyimpan...', 'Saving...')
                : t('Simpan Nomor Registrasi', 'Save Registration ID')}
            </span>
          </button>

          <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#E6EBE8] text-xs text-[#5D677B] leading-relaxed">
            {t(
              'Alur pelanggan: Kirim ID Registrasi ke pelanggan -> pelanggan buka tab "Buat Password" di halaman login -> masukkan ID Registrasi dan password pilihannya.',
              'Customer flow: Send the Registration ID -> customer opens the "New Password" tab on the login page -> enters the ID and chooses their own password.'
            )}
          </div>
        </form>
      </div>

      {/* Table: Daftar Nomor Registrasi */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#182230]">
              {t('Daftar Nomor Registrasi', 'Registration IDs List')}
            </h3>
            <p className="text-xs text-[#5D677B]">
              {t(
                'Pantau nomor registrasi yang belum diaktifkan, sudah aktif memiliki password, atau nonaktifkan akses kapan saja.',
                'Monitor pending IDs, activated customer accounts, or disable access anytime.'
              )}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <button
              type="button"
              onClick={() => void handleRefreshList()}
              disabled={refreshBusy}
              title={t('Muat ulang daftar dari database cloud', 'Refresh list from cloud database')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] rounded-xl transition-colors disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshBusy ? 'animate-spin' : ''}`} />
              <span>{t('Sinkronkan', 'Sync')}</span>
            </button>
            <div className="relative">
              <Search className="w-4 h-4 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('Cari ID atau nama pelanggan...', 'Search ID or customer name...')}
                className="w-full sm:w-56 pl-9 pr-3 py-2 text-xs border border-[#DCE5DF] rounded-xl bg-[#F8FBF9] focus:outline-none focus:bg-white focus:border-[#15803D]"
              />
            </div>
            <div className="w-full sm:w-48">
              <SearchableSelect
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as 'all' | RegistrationStatus)}
                options={[
                  { value: 'all', label: t('Semua Status', 'All Statuses') },
                  { value: 'pending', label: t('Menunggu Password', 'Pending Setup') },
                  { value: 'active', label: t('Aktif', 'Active') },
                  { value: 'revoked', label: t('Dinonaktifkan', 'Revoked') },
                ]}
                placeholder={t('Filter status', 'Filter status')}
              />
            </div>
          </div>
        </div>

        {filteredRegistrations.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#5D677B] border border-dashed border-[#DCE5DF] rounded-xl">
            {t(
              'Belum ada nomor registrasi yang sesuai filter saat ini.',
              'No registration IDs match the current filter.'
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] text-[11px] font-bold text-[#5D677B] uppercase tracking-wider">
                  <th className="py-2.5 pr-4">{t('ID Registrasi', 'Registration ID')}</th>
                  <th className="py-2.5 px-3">{t('Pelanggan / Label', 'Customer / Label')}</th>
                  <th className="py-2.5 px-3">{t('Status', 'Status')}</th>
                  <th className="py-2.5 px-3">{t('Aktivasi Akun', 'Account Activation')}</th>
                  <th className="py-2.5 pl-3 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EBE8] text-xs">
                {filteredRegistrations.map((reg) => (
                  <tr key={reg.registrationId} className="hover:bg-[#F8FBF9]">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#182230]">
                          {reg.registrationId}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(
                              reg.registrationId,
                              t(`ID ${reg.registrationId} disalin`, `ID ${reg.registrationId} copied`)
                            )
                          }
                          title={t('Salin ID Registrasi', 'Copy Registration ID')}
                          className="p-1 text-[#5D677B] hover:text-[#15803D] rounded-md hover:bg-[#E8F8F0]"
                        >
                          {copiedId === reg.registrationId ? (
                            <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <span className="text-[10px] text-[#5D677B]">
                        {t('Paket', 'Plan')} {reg.plan === 'pro' ? 'Pro' : 'Personal'} ·{' '}
                        {formatDateTimeID(reg.createdAt)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#182230]">{reg.buyerLabel || '-'}</td>
                    <td className="py-3 px-3">
                      {reg.status === 'pending' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E8F8F0] text-[#15803D] font-semibold">
                          {t('Menunggu Password', 'Pending Setup')}
                        </span>
                      )}
                      {reg.status === 'active' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0F3D2E] text-white font-semibold">
                          {t('Aktif', 'Active')}
                        </span>
                      )}
                      {reg.status === 'revoked' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#DC2626] font-semibold">
                          {t('Dinonaktifkan', 'Revoked')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#5D677B]">
                      {reg.passwordSet && reg.claimedByUid ? (
                        <div>
                          <span className="text-[#182230] font-semibold">
                            {t('Password sudah dibuat', 'Password configured')}
                          </span>
                          <span className="block text-[10px]">
                            {t('Diaktifkan', 'Activated')} {formatDateTimeID(reg.claimedAt)}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <span>
                            {Boolean(reg.workspaceUid) || (reg.resetVersion ?? 0) > 0
                              ? t(
                                  'Menunggu password baru (data usaha lama aman)',
                                  'Waiting for new password (business data preserved)'
                                )
                              : t('Belum membuat password', 'Waiting for password setup')}
                          </span>
                          {(Boolean(reg.workspaceUid) || (reg.resetVersion ?? 0) > 0) && (
                            <span className="block text-[10px] font-semibold text-[#15803D] mt-0.5">
                              {t(
                                'Data usaha lama tetap aman & otomatis terhubung',
                                'Existing business data stays safe & linked'
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {reg.status !== 'pending' && (
                          <button
                            type="button"
                            disabled={busyRegId === reg.registrationId}
                            onClick={() => setConfirmResetId(reg.registrationId)}
                            title={t(
                              'Reset password pelanggan jika lupa dengan tetap memakai ID yang sama',
                              'Reset forgotten customer password while keeping the exact same Registration ID'
                            )}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] transition-colors disabled:opacity-50"
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>{t('Reset Password', 'Reset Password')}</span>
                          </button>
                        )}
                        {reg.status !== 'revoked' ? (
                          <button
                            type="button"
                            disabled={busyRegId === reg.registrationId}
                            onClick={() =>
                              void handleToggleRegStatus(reg.registrationId, 'revoked')
                            }
                            title={t('Nonaktifkan akses ID ini', 'Revoke access for this ID')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#B45309] bg-[#FEF5E7] hover:bg-[#FDE68A]/50 transition-colors disabled:opacity-50"
                          >
                            <Ban className="w-3 h-3" />
                            <span>{t('Nonaktifkan', 'Revoke')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyRegId === reg.registrationId}
                            onClick={() =>
                              void handleToggleRegStatus(reg.registrationId, 'active')
                            }
                            title={t('Aktifkan kembali ID ini', 'Restore this ID')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{t('Aktifkan', 'Restore')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyRegId === reg.registrationId}
                          onClick={() => setConfirmDeleteId(reg.registrationId)}
                          title={t('Hapus nomor registrasi', 'Delete registration ID')}
                          className="p-1.5 text-[#5D677B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors disabled:opacity-50"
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
        isOpen={Boolean(confirmResetId)}
        onClose={() => setConfirmResetId(null)}
        onConfirm={() => {
          const targetId = confirmResetId;
          setConfirmResetId(null);
          if (targetId) {
            void handleResetRegPassword(targetId);
          }
        }}
        title={t(
          `Reset Password untuk ${confirmResetId || ''}?`,
          `Reset Password for ${confirmResetId || ''}?`
        )}
        description={t(
          `Password lama akan dinonaktifkan tanpa membuat ID baru. Pelanggan tetap menggunakan ID Registrasi yang sama (${confirmResetId || ''}) di tab "Buat Password" untuk menentukan password baru. Seluruh data usaha lama (produk, penjualan, pelanggan, utang, keuangan, dan pesanan) TETAP AMAN dan otomatis terhubung.`,
          `The old password will be deactivated without creating a new ID. The customer keeps using the exact same Registration ID (${confirmResetId || ''}) in the "New Password" tab to set a new password. All existing business data (products, sales, customers, debts, finances, and orders) stays completely safe and automatically linked.`
        )}
        confirmLabel={t('Ya, Reset Password', 'Yes, Reset Password')}
        tone="warning"
      />

      <ConfirmModal
        isOpen={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          const targetId = confirmDeleteId;
          setConfirmDeleteId(null);
          if (targetId) {
            void handleDeleteReg(targetId);
          }
        }}
        title={t(
          `Hapus ID Registrasi ${confirmDeleteId || ''}?`,
          `Delete Registration ID ${confirmDeleteId || ''}?`
        )}
        description={t(
          'ID Registrasi beserta hak akses terkait akan dihapus permanen dari database, dan jika sedang aktif dipakai pelanggan maka aksesnya langsung dihentikan.',
          'This Registration ID and any linked access grant will be permanently deleted from the database, and active customer access will stop immediately.'
        )}
        confirmLabel={t('Ya, Hapus ID', 'Yes, Delete ID')}
        tone="danger"
      />
    </div>
  );
};
