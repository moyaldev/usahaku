import React, { useMemo, useState } from 'react';
import { CreditCard, Edit2, Eye, Plus, Search, Trash2, Users } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Customer, DebtRecord } from '../types/business';
import { formatDateTimeID, formatIDR, toISODateLocal } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { usePreferences } from '../context/PreferencesContext';

export const CustomersPage: React.FC = () => {
  const {
    data,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    recordDebtTransaction,
    updateDebtRecord,
    deleteDebtRecord,
  } = useStore();
  const { t } = usePreferences();

  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'semua' | 'punya_utang'>('semua');

  // Form Pelanggan
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [nama, setNama] = useState('');
  const [kontak, setKontak] = useState('');
  const [alamat, setAlamat] = useState('');
  const [catatan, setCatatan] = useState('');

  // Detail & Riwayat Pelanggan
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);

  // Modal Utang / Pembayaran Utang
  const [debtTarget, setDebtTarget] = useState<Customer | null>(null);
  const [debtType, setDebtType] = useState<'bayar_utang' | 'tambah_utang'>('bayar_utang');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtMethod, setDebtMethod] = useState('Tunai');
  const [debtNote, setDebtNote] = useState('');

  // Hapus Pelanggan
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  // Edit / Hapus Riwayat Utang
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [editDebtAmount, setEditDebtAmount] = useState('');
  const [editDebtMethod, setEditDebtMethod] = useState('Tunai');
  const [editDebtDate, setEditDebtDate] = useState('');
  const [editDebtNote, setEditDebtNote] = useState('');
  const [deleteDebtTarget, setDeleteDebtTarget] = useState<DebtRecord | null>(null);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.customers.filter((c) => {
      if (filterMode === 'punya_utang' && c.totalUtang <= 0) return false;
      if (!q) return true;
      return (
        c.nama.toLowerCase().includes(q) ||
        c.kontak.toLowerCase().includes(q) ||
        c.catatan.toLowerCase().includes(q)
      );
    });
  }, [data.customers, filterMode, search]);

  const totalPiutang = useMemo(
    () => data.customers.reduce((sum, c) => sum + c.totalUtang, 0),
    [data.customers]
  );

  const openAdd = () => {
    setEditingCustomer(null);
    setNama('');
    setKontak('');
    setAlamat('');
    setCatatan('');
    setIsFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setNama(c.nama);
    setKontak(c.kontak);
    setAlamat(c.alamat);
    setCatatan(c.catatan);
    setIsFormOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      nama: nama.trim(),
      kontak: kontak.trim(),
      alamat: alamat.trim(),
      catatan: catatan.trim(),
    };
    const res = editingCustomer
      ? updateCustomer(editingCustomer.id, payload)
      : addCustomer(payload);
    if (res.ok) setIsFormOpen(false);
  };

  const openDebtModal = (c: Customer, defaultType: 'bayar_utang' | 'tambah_utang') => {
    setDebtTarget(c);
    setDebtType(defaultType);
    setDebtAmount(defaultType === 'bayar_utang' && c.totalUtang > 0 ? String(c.totalUtang) : '');
    setDebtMethod('Tunai');
    setDebtNote('');
  };

  const handleSubmitDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtTarget) return;
    const res = recordDebtTransaction(
      debtTarget.id,
      debtType,
      Number(debtAmount) || 0,
      debtMethod,
      debtNote
    );
    if (res.ok) setDebtTarget(null);
  };

  const activeDetailCustomer = useMemo(() => {
    if (!detailCustomer) return null;
    return data.customers.find((c) => c.id === detailCustomer.id) || detailCustomer;
  }, [data.customers, detailCustomer]);

  const detailSales = useMemo(() => {
    if (!activeDetailCustomer) return [];
    return data.sales.filter((s) => s.customerId === activeDetailCustomer.id);
  }, [activeDetailCustomer, data.sales]);

  const detailDebts = useMemo(() => {
    if (!activeDetailCustomer) return [];
    return data.debtRecords.filter((d) => d.customerId === activeDetailCustomer.id);
  }, [activeDetailCustomer, data.debtRecords]);

  const openEditDebt = (d: DebtRecord) => {
    setEditingDebt(d);
    setEditDebtAmount(String(d.jumlah));
    setEditDebtMethod(d.metode || 'Tunai');
    setEditDebtDate(d.tanggal ? d.tanggal.slice(0, 10) : toISODateLocal(new Date()));
    setEditDebtNote(d.catatan || '');
  };

  const handleSaveEditDebt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt) return;
    const suffix = editingDebt.tanggal?.slice(10) || `T${new Date().toTimeString().slice(0, 8)}`;
    const res = updateDebtRecord(editingDebt.id, {
      jumlah: Number(editDebtAmount) || 0,
      metode: editDebtMethod,
      catatan: editDebtNote,
      tanggal: `${editDebtDate}${suffix.startsWith('T') ? suffix : `T${new Date().toTimeString().slice(0, 8)}`}`,
    });
    if (res.ok) setEditingDebt(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Pelanggan & Catatan Utang', 'Customers & Debt Ledger')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Kelola data pelanggan, riwayat belanja, dan pencatatan kasbon/piutang usaha.',
              'Manage customer records, purchase history, and receivables/credit tracking.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Tambah Pelanggan', 'Add Customer')}</span>
        </button>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Total Pelanggan Terdaftar', 'Total Registered Customers')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {data.customers.length}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Pelanggan Memiliki Utang', 'Customers with Active Debt')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#FEF5E7] text-[#D97706] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {data.customers.filter((c) => c.totalUtang > 0).length}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Total Piutang Belum Lunas', 'Total Unpaid Receivables')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#FEF5E7] text-[#D97706] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 tracking-tight mt-2.5">
            {formatIDR(totalPiutang)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5D677B]/75 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Cari nama, kontak, atau catatan pelanggan...',
              'Search customer name, contact, or notes...'
            )}
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start md:self-auto">
          <button
            type="button"
            onClick={() => setFilterMode('semua')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterMode === 'semua'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            {t('Semua Pelanggan', 'All Customers')}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('punya_utang')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterMode === 'punya_utang'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            {t('Ada Utang Aktif', 'With Active Debt')}
          </button>
        </div>
      </div>

      {/* Table */}
      {filteredCustomers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('Belum ada data pelanggan', 'No customers yet')}
          description={t(
            'Simpan data pelanggan tetap atau reseller Anda untuk memantau total belanja dan catatan kasbon.',
            'Save regular customer or reseller details to monitor total purchases and receivables.'
          )}
          actionLabel={t('Tambah Pelanggan', 'Add Customer')}
          onAction={openAdd}
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">{t('Pelanggan', 'Customer')}</th>
                  <th className="py-3 px-4">{t('Kontak', 'Contact')}</th>
                  <th className="py-3 px-4 text-right">{t('Transaksi', 'Transactions')}</th>
                  <th className="py-3 px-4 text-right">{t('Total Pembelian', 'Total Purchases')}</th>
                  <th className="py-3 px-4 text-right">{t('Sisa Utang', 'Remaining Debt')}</th>
                  <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F8FC] transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#182230]">{c.nama}</p>
                      {c.catatan && (
                        <p className="text-xs text-[#5D677B] truncate max-w-xs">{c.catatan}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#5D677B] font-mono text-xs whitespace-nowrap">
                      {c.kontak || '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#182230]">
                      {c.jumlahTransaksi}x
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#182230] whitespace-nowrap">
                      {formatIDR(c.totalPembelian)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          c.totalUtang > 0 ? 'text-amber-700' : 'text-[#16A36A]'
                        }`}
                      >
                        {c.totalUtang > 0 ? formatIDR(c.totalUtang) : t('Lunas', 'Paid Off')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            openDebtModal(c, c.totalUtang > 0 ? 'bayar_utang' : 'tambah_utang')
                          }
                          title={t('Catat utang atau pembayaran utang', 'Record debt or repayment')}
                          aria-label={`${t('Kelola utang', 'Manage debt')} ${c.nama}`}
                          className="p-2 text-[#5D677B] hover:text-[#15803D] hover:bg-[#E8F8F0] rounded-lg transition-colors"
                        >
                          <CreditCard className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDetailCustomer(c)}
                          aria-label={`Detail ${c.nama}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          aria-label={`Edit ${c.nama}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          aria-label={`${t('Hapus', 'Delete')} ${c.nama}`}
                          className="p-2 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Pelanggan */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={
          editingCustomer
            ? t('Edit Pelanggan', 'Edit Customer')
            : t('Tambah Pelanggan Baru', 'Add New Customer')
        }
        subtitle={t(
          'Simpan kontak pelanggan agar riwayat belanja dan kasbon lebih mudah dipantau.',
          'Save customer contact details to easily track purchase history and receivables.'
        )}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              {t('Nama Pelanggan *', 'Customer Name *')}
            </label>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder={t('Contoh: Ibu Ratna Dewi / Toko Maju', 'e.g. Sarah / Maju Store')}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              {t('Nomor Telepon / WhatsApp', 'Phone / WhatsApp Number')}
            </label>
            <input
              type="text"
              value={kontak}
              onChange={(e) => setKontak(e.target.value)}
              placeholder="0812-xxxx-xxxx"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              {t('Alamat', 'Address')}
            </label>
            <input
              type="text"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder={t('Alamat pengiriman atau domisili', 'Shipping or home address')}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              {t('Catatan Pelanggan', 'Customer Notes')}
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder={t(
                'Preferensi produk, jadwal order, atau ketentuan tempo',
                'Product preferences, order schedule, or payment terms'
              )}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>
          <div className="pt-4 border-t border-[#E6EBE8] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
            >
              {t('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
            >
              {t('Simpan Pelanggan', 'Save Customer')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Utang / Pembayaran */}
      <Modal
        isOpen={Boolean(debtTarget)}
        onClose={() => setDebtTarget(null)}
        title={`${t('Utang & Pembayaran', 'Debt & Repayment')} · ${debtTarget?.nama || ''}`}
        subtitle={t(
          'Catat pelunasan cicilan atau tambahan utang pelanggan.',
          'Record installment repayment or additional customer credit.'
        )}
        maxWidthClass="max-w-md"
      >
        {debtTarget && (
          <form onSubmit={handleSubmitDebt} className="space-y-4">
            <div className="py-2.5 border-b border-[#E6EBE8] flex items-center justify-between text-sm">
              <span className="text-[#5D677B]">{t('Sisa Utang Saat Ini', 'Current Debt Balance')}</span>
              <span className="font-mono font-bold text-[#B45309]">
                {formatIDR(debtTarget.totalUtang)}
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setDebtType('bayar_utang');
                  setDebtAmount(String(debtTarget.totalUtang || ''));
                }}
                disabled={debtTarget.totalUtang <= 0}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all disabled:opacity-40 ${
                  debtType === 'bayar_utang'
                    ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                    : 'text-[#5D677B] hover:text-[#182230]'
                }`}
              >
                {t('Catat Pembayaran', 'Record Payment')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDebtType('tambah_utang');
                  setDebtAmount('');
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                  debtType === 'tambah_utang'
                    ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                    : 'text-[#5D677B] hover:text-[#182230]'
                }`}
              >
                {t('Tambah Catatan Utang', 'Add Debt Entry')}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nominal (IDR) *', 'Amount (IDR) *')}
              </label>
              <input
                type="number"
                min={1}
                max={debtType === 'bayar_utang' ? debtTarget.totalUtang : undefined}
                required
                value={debtAmount}
                onChange={(e) => setDebtAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Metode Pembayaran', 'Payment Method')}
              </label>
              <SearchableSelect
                ariaLabel={t('Metode Pembayaran Utang', 'Debt Payment Method')}
                value={debtMethod}
                onChange={setDebtMethod}
                searchPlaceholder={t('Cari metode pembayaran...', 'Search payment method...')}
                options={[
                  { value: 'Tunai', label: 'Tunai' },
                  { value: 'QRIS', label: 'QRIS' },
                  { value: 'Transfer Bank', label: 'Transfer Bank' },
                  { value: 'E-Wallet', label: 'E-Wallet' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Catatan', 'Notes')}
              </label>
              <input
                type="text"
                value={debtNote}
                onChange={(e) => setDebtNote(e.target.value)}
                placeholder={t(
                  'Contoh: Cicilan tahap 1 atau pelunasan via transfer',
                  'e.g. Installment 1 or bank transfer settlement'
                )}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setDebtTarget(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                {t('Batal', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                {t('Simpan', 'Save')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Detail Pelanggan */}
      <Modal
        isOpen={Boolean(activeDetailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={activeDetailCustomer?.nama || ''}
        subtitle={`${activeDetailCustomer?.kontak || '-'} · ${
          activeDetailCustomer?.alamat || t('Alamat belum diisi', 'Address not specified')
        }`}
        maxWidthClass="max-w-2xl"
      >
        {activeDetailCustomer && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#E8EBF2] text-sm">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Total Pembelian', 'Total Purchases')}</p>
                <p className="font-mono font-bold text-[#182230] mt-0.5">
                  {formatIDR(activeDetailCustomer.totalPembelian)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Jumlah Transaksi', 'Transactions')}</p>
                <p className="font-mono font-bold text-[#182230] mt-0.5">
                  {activeDetailCustomer.jumlahTransaksi}x
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Sisa Utang', 'Remaining Debt')}</p>
                <p className="font-mono font-bold text-amber-700 mt-0.5">
                  {formatIDR(activeDetailCustomer.totalUtang)}
                </p>
              </div>
            </div>

            <CollapsibleCard
              title={t('Riwayat Transaksi Belanja', 'Purchase History')}
              countLabel={`${detailSales.length} ${t('transaksi', 'orders')}`}
              defaultOpen={detailSales.length > 0}
            >
              {detailSales.length === 0 ? (
                <p className="py-3 text-xs text-[#5D677B]">
                  {t('Belum ada transaksi tercatat.', 'No transactions recorded yet.')}
                </p>
              ) : (
                <ul className="divide-y divide-[#E6EBE8]">
                  {detailSales.map((s) => (
                    <li key={s.id} className="py-2.5 flex justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#182230]">
                          {s.nomorInvoice}
                        </span>{' '}
                        · <span className="text-[#5D677B]">{formatDateTimeID(s.tanggal)}</span>
                        <p className="text-[#5D677B] mt-0.5">
                          {s.items.map((i) => `${i.qty}x ${i.productName}`).join(', ')}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-[#182230] shrink-0">
                        {formatIDR(s.totalHarga)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleCard>

            <CollapsibleCard
              title={t('Riwayat Utang & Pembayaran', 'Debt & Payment History')}
              countLabel={`${detailDebts.length} ${t('catatan', 'entries')}`}
              defaultOpen={detailDebts.length > 0}
            >
              {detailDebts.length === 0 ? (
                <p className="py-3 text-xs text-[#5D677B]">
                  {t('Tidak ada catatan utang/pembayaran.', 'No debt or payment records.')}
                </p>
              ) : (
                <ul className="divide-y divide-[#E6EBE8]">
                  {detailDebts.map((d) => (
                    <li
                      key={d.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <span
                          className={`font-semibold ${
                            d.tipe === 'bayar_utang' ? 'text-[#16A36A]' : 'text-amber-700'
                          }`}
                        >
                          {d.tipe === 'bayar_utang'
                            ? t('Pembayaran Utang', 'Debt Repayment')
                            : t('Tambah Utang', 'Added Debt')}
                        </span>{' '}
                        · <span className="text-[#5D677B]">{formatDateTimeID(d.tanggal)}</span>
                        <p className="text-[#5D677B] mt-0.5 truncate">{d.catatan}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-semibold text-[#182230]">
                          {d.tipe === 'bayar_utang' ? '-' : '+'}
                          {formatIDR(d.jumlah)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditDebt(d)}
                          title={t('Edit catatan utang', 'Edit debt entry')}
                          aria-label={`Edit ${d.catatan}`}
                          className="p-1.5 text-[#5D677B]/75 hover:text-[#182230] hover:bg-slate-100 rounded-lg"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteDebtTarget(d)}
                          title={t('Hapus catatan utang', 'Delete debt entry')}
                          aria-label={`${t('Hapus', 'Delete')} ${d.catatan}`}
                          className="p-1.5 text-[#5D677B]/75 hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleCard>
          </div>
        )}
      </Modal>

      {/* Modal Edit Riwayat Utang */}
      <Modal
        isOpen={Boolean(editingDebt)}
        onClose={() => setEditingDebt(null)}
        title={t(
          `Edit Catatan ${editingDebt?.tipe === 'bayar_utang' ? 'Pembayaran Utang' : 'Tambah Utang'}`,
          `Edit ${editingDebt?.tipe === 'bayar_utang' ? 'Debt Repayment' : 'Added Debt'} Entry`
        )}
        maxWidthClass="max-w-md"
      >
        {editingDebt && (
          <form onSubmit={handleSaveEditDebt} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nominal (IDR) *', 'Amount (IDR) *')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={editDebtAmount}
                onChange={(e) => setEditDebtAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Tanggal', 'Date')}
                </label>
                <SmartDateInput
                  ariaLabel={t('Tanggal Catatan Utang', 'Debt Entry Date')}
                  required
                  value={editDebtDate}
                  onChange={setEditDebtDate}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Metode', 'Method')}
                </label>
                <SearchableSelect
                  ariaLabel={t('Metode Catatan Utang', 'Debt Method')}
                  value={editDebtMethod}
                  onChange={setEditDebtMethod}
                  searchPlaceholder={t('Cari metode pembayaran...', 'Search payment method...')}
                  options={[
                    { value: 'Tunai', label: 'Tunai' },
                    { value: 'QRIS', label: 'QRIS' },
                    { value: 'Transfer Bank', label: 'Transfer Bank' },
                    { value: 'E-Wallet', label: 'E-Wallet' },
                    { value: 'Utang / Kasbon', label: 'Utang / Kasbon' },
                  ]}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Catatan', 'Notes')}
              </label>
              <input
                type="text"
                value={editDebtNote}
                onChange={(e) => setEditDebtNote(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setEditingDebt(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                {t('Batal', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                {t('Simpan Perubahan', 'Save Changes')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteDebtTarget)}
        onClose={() => setDeleteDebtTarget(null)}
        onConfirm={() => {
          if (deleteDebtTarget) deleteDebtRecord(deleteDebtTarget.id);
        }}
        title={t('Hapus Catatan Utang?', 'Delete Debt Entry?')}
        description={t(
          `Catatan ${
            deleteDebtTarget?.tipe === 'bayar_utang' ? 'pembayaran' : 'penambahan'
          } utang senilai ${formatIDR(
            deleteDebtTarget?.jumlah || 0
          )} akan dihapus dan total sisa utang pelanggan serta kas terkait akan disesuaikan.`,
          `Debt ${
            deleteDebtTarget?.tipe === 'bayar_utang' ? 'repayment' : 'addition'
          } entry worth ${formatIDR(
            deleteDebtTarget?.jumlah || 0
          )} will be deleted and customer balance/cash adjusted.`
        )}
        confirmLabel={t('Hapus Catatan', 'Delete Entry')}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteCustomer(deleteTarget.id);
        }}
        title={t('Hapus Data Pelanggan?', 'Delete Customer?')}
        description={t(
          `Data pelanggan "${deleteTarget?.nama || ''}" akan dihapus. Pastikan tidak ada piutang aktif yang masih perlu ditagih.`,
          `Customer "${deleteTarget?.nama || ''}" will be removed. Ensure no active receivables remain to be collected.`
        )}
        confirmLabel={t('Hapus Pelanggan', 'Delete Customer')}
      />
    </div>
  );
};
