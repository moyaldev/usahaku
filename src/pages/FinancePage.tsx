import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { FinanceEntry, FinanceType } from '../types/business';
import { formatDateID, formatIDR, toISODateLocal } from '../utils/formatters';
import { CashflowBarChart } from '../components/charts/BusinessCharts';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { SearchableSelect } from '../components/ui/SearchableSelect';

const INCOME_CATEGORIES = [
  'Penjualan Produk',
  'Pelunasan Piutang',
  'Tambahan Modal',
  'Pemasukan Lainnya',
];

const EXPENSE_CATEGORIES = [
  'Pembelian Stok',
  'Kemasan & Perlengkapan',
  'Operasional & Listrik',
  'Transportasi & Ongkir',
  'Promosi & Iklan',
  'Gaji / Upah',
  'Pengeluaran Lainnya',
];

export const FinancePage: React.FC = () => {
  const { data, addFinanceEntry, updateFinanceEntry, deleteFinanceEntry } = useStore();

  const [period, setPeriod] = useState<'7hari' | '30hari' | 'semua'>('30hari');
  const [typeFilter, setTypeFilter] = useState<'semua' | FinanceType>('semua');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FinanceEntry | null>(null);

  // Form
  const [tipe, setTipe] = useState<FinanceType>('pengeluaran');
  const [tanggal, setTanggal] = useState(() => toISODateLocal(new Date()));
  const [kategori, setKategori] = useState(EXPENSE_CATEGORIES[1]);
  const [deskripsi, setDeskripsi] = useState('');
  const [jumlah, setJumlah] = useState('');
  const [metode, setMetode] = useState('Tunai');

  const filteredEntries = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    if (period === '7hari') cutoff.setDate(now.getDate() - 6);
    if (period === '30hari') cutoff.setDate(now.getDate() - 29);
    const cutoffStr = toISODateLocal(cutoff);

    return data.finance
      .filter((f) => {
        if (period !== 'semua' && f.tanggal < cutoffStr) return false;
        if (typeFilter !== 'semua' && f.tipe !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [data.finance, period, typeFilter]);

  const summary = useMemo(() => {
    const pemasukan = filteredEntries
      .filter((f) => f.tipe === 'pemasukan')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const pengeluaran = filteredEntries
      .filter((f) => f.tipe === 'pengeluaran')
      .reduce((sum, f) => sum + f.jumlah, 0);
    return {
      pemasukan,
      pengeluaran,
      arusKasBersih: pemasukan - pengeluaran,
    };
  }, [filteredEntries]);

  // Laporan Laba Rugi Sederhana berdasarkan penjualan selesai vs biaya operasional
  const profitLoss = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    if (period === '7hari') cutoff.setDate(now.getDate() - 6);
    if (period === '30hari') cutoff.setDate(now.getDate() - 29);
    const cutoffStr = toISODateLocal(cutoff);

    const salesInPeriod = data.sales.filter(
      (s) => s.status === 'selesai' && (period === 'semua' || s.tanggal.slice(0, 10) >= cutoffStr)
    );

    const pendapatanUsaha = salesInPeriod.reduce((sum, s) => sum + s.totalHarga, 0);
    const hpp = salesInPeriod.reduce((sum, s) => sum + s.totalModal, 0);
    const labaKotor = pendapatanUsaha - hpp;
    const bebanOperasional = filteredEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori !== 'Pembelian Stok')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const labaBersih = labaKotor - bebanOperasional;

    return { pendapatanUsaha, hpp, labaKotor, bebanOperasional, labaBersih };
  }, [data.sales, filteredEntries, period]);

  const chartSeries = useMemo(() => {
    const days = period === '7hari' ? 7 : 10;
    const labels: string[] = [];
    const incomeSeries: number[] = [];
    const expenseSeries: number[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toISODateLocal(d);
      labels.push(
        new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d)
      );
      const dayItems = data.finance.filter((f) => f.tanggal === iso);
      incomeSeries.push(
        dayItems.filter((f) => f.tipe === 'pemasukan').reduce((s, f) => s + f.jumlah, 0)
      );
      expenseSeries.push(
        dayItems.filter((f) => f.tipe === 'pengeluaran').reduce((s, f) => s + f.jumlah, 0)
      );
    }

    return { labels, incomeSeries, expenseSeries };
  }, [data.finance, period]);

  const handleOpenAdd = (initialType: FinanceType) => {
    setEditingEntry(null);
    setTipe(initialType);
    setKategori(initialType === 'pemasukan' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[1]);
    setTanggal(toISODateLocal(new Date()));
    setDeskripsi('');
    setJumlah('');
    setMetode('Tunai');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (entry: FinanceEntry) => {
    setEditingEntry(entry);
    setTipe(entry.tipe);
    setKategori(entry.kategori);
    setTanggal(entry.tanggal || toISODateLocal(new Date()));
    setDeskripsi(entry.deskripsi);
    setJumlah(String(entry.jumlah));
    setMetode(entry.metode || 'Tunai');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      tanggal,
      tipe,
      kategori,
      deskripsi,
      jumlah: Number(jumlah) || 0,
      metode,
    };
    const res = editingEntry
      ? updateFinanceEntry(editingEntry.id, payload)
      : addFinanceEntry(payload);
    if (res.ok) {
      setIsModalOpen(false);
      setEditingEntry(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">Manajemen Keuangan &amp; Arus Kas</h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            Pantau pemasukan, pengeluaran operasional, arus kas bersih, dan ringkasan laba rugi.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenAdd('pemasukan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#15803D] bg-[#E8F8F0] border border-[#15803D]/20 hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Pemasukan</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('pengeluaran')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Pengeluaran</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Arus Kas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Total Pemasukan</p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#16A34A] mt-2">
            {formatIDR(summary.pemasukan)}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Total Pengeluaran</p>
            <span className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#EF5350] mt-2">
            {formatIDR(summary.pengeluaran)}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Arus Kas Bersih</p>
            <span className="w-9 h-9 rounded-xl bg-[#F4F8F5] text-[#0F3D2E] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              summary.arusKasBersih >= 0 ? 'text-[#182230]' : 'text-[#EF5350]'
            }`}
          >
            {formatIDR(summary.arusKasBersih)}
          </p>
        </div>
      </div>

      {/* Chart Arus Kas + Laba Rugi Sederhana */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EBE8]">
            <h3 className="text-base font-bold text-[#182230]">
              Grafik Arus Kas Harian
            </h3>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
              {(
                [
                  { k: '7hari', label: '7 Hari' },
                  { k: '30hari', label: '30 Hari' },
                  { k: 'semua', label: 'Semua' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.k}
                  type="button"
                  onClick={() => setPeriod(opt.k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    period === opt.k
                      ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                      : 'text-[#5D677B] hover:text-[#182230]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="pt-4">
            <CashflowBarChart
              labels={chartSeries.labels}
              incomeSeries={chartSeries.incomeSeries}
              expenseSeries={chartSeries.expenseSeries}
            />
          </div>
        </div>

        {/* Laporan Laba Rugi Sederhana */}
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-[#182230] pb-3 border-b border-[#E6EBE8]">
              Laba &amp; Rugi Sederhana
            </h3>
            <dl className="divide-y divide-[#E6EBE8] text-sm mt-2">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#5D677B]">Pendapatan Penjualan</dt>
                <dd className="font-mono tabular-nums font-medium text-[#182230]">
                  {formatIDR(profitLoss.pendapatanUsaha)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#5D677B]">Harga Pokok Modal (HPP)</dt>
                <dd className="font-mono tabular-nums text-[#EF5350]">
                  -{formatIDR(profitLoss.hpp)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2 font-semibold">
                <dt className="text-[#182230]">Laba Kotor</dt>
                <dd className="font-mono tabular-nums text-[#182230]">
                  {formatIDR(profitLoss.labaKotor)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#5D677B]">Beban Operasional</dt>
                <dd className="font-mono tabular-nums text-[#EF5350]">
                  -{formatIDR(profitLoss.bebanOperasional)}
                </dd>
              </div>
            </dl>
          </div>
          <div className="pt-4 mt-2 border-t border-[#E6EBE8] flex items-baseline justify-between">
            <span className="text-sm font-bold text-[#182230]">Estimasi Laba Bersih</span>
            <span
              className={`text-xl font-bold font-mono tabular-nums ${
                profitLoss.labaBersih >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
              }`}
            >
              {formatIDR(profitLoss.labaBersih)}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Tabel Buku Kas */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl shadow-[0_2px_10px_rgba(15,61,46,0.035)] overflow-hidden">
        <div className="p-4 border-b border-[#E6EBE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#182230]">Buku Kas Transaksi</h3>
          <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
            {(
              [
                { k: 'semua', label: 'Semua' },
                { k: 'pemasukan', label: 'Pemasukan' },
                { k: 'pengeluaran', label: 'Pengeluaran' },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setTypeFilter(t.k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === t.k
                    ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                    : 'text-[#5D677B] hover:text-[#182230]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wallet}
              title="Belum ada catatan keuangan pada periode ini"
              description="Catat pemasukan atau pengeluaran operasional usaha Anda untuk memantau arus kas."
              actionLabel="Catat Pengeluaran"
              onAction={() => handleOpenAdd('pengeluaran')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4 text-right">Nominal</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EBE8] text-sm">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F8FBF9] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-[#5D677B] whitespace-nowrap">
                      {formatDateID(entry.tanggal)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          entry.tipe === 'pemasukan' ? 'text-[#16A36A]' : 'text-[#EF5350]'
                        }`}
                      >
                        {entry.kategori}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#182230]">{entry.deskripsi}</td>
                    <td className="py-3 px-4 text-[#5D677B] whitespace-nowrap">{entry.metode}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      <span
                        className={
                          entry.tipe === 'pemasukan' ? 'text-[#16A36A]' : 'text-[#EF5350]'
                        }
                      >
                        {entry.tipe === 'pemasukan' ? '+' : '-'}
                        {formatIDR(entry.jumlah)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(entry)}
                          title="Edit catatan"
                          aria-label={`Edit catatan ${entry.deskripsi}`}
                          className="p-2 text-[#5D677B]/75 hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          title="Hapus catatan"
                          aria-label={`Hapus catatan ${entry.deskripsi}`}
                          className="p-2 text-[#5D677B]/75 hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg"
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
        )}
      </div>

      {/* Modal Tambah / Edit Catatan Keuangan */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingEntry(null);
        }}
        title={
          editingEntry
            ? 'Edit Catatan Keuangan'
            : tipe === 'pemasukan'
            ? 'Catat Pemasukan'
            : 'Catat Pengeluaran'
        }
        subtitle={
          editingEntry
            ? 'Perbarui rincian transaksi arus kas di buku kas.'
            : 'Catat arus kas masuk atau keluar agar laporan keuangan selalu akurat.'
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTipe('pemasukan');
                setKategori(INCOME_CATEGORIES[0]);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                tipe === 'pemasukan'
                  ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              Pemasukan
            </button>
            <button
              type="button"
              onClick={() => {
                setTipe('pengeluaran');
                setKategori(EXPENSE_CATEGORIES[1]);
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                tipe === 'pengeluaran'
                  ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              Pengeluaran
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">Tanggal</label>
              <SmartDateInput
                ariaLabel="Tanggal Catatan Keuangan"
                required
                value={tanggal}
                onChange={setTanggal}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">Kategori</label>
              <SearchableSelect
                ariaLabel="Kategori Keuangan"
                value={kategori}
                onChange={setKategori}
                searchPlaceholder="Cari kategori transaksi..."
                options={Array.from(
                  new Set([
                    ...(tipe === 'pemasukan' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES),
                    ...(kategori ? [kategori] : []),
                  ])
                ).map((k) => ({ value: k, label: k }))}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182230] mb-1.5">
              Deskripsi Transaksi *
            </label>
            <input
              type="text"
              required
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder="Contoh: Beli kemasan plastik & stiker"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nominal (IDR) *
              </label>
              <input
                type="number"
                min={1}
                required
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">Metode</label>
              <SearchableSelect
                ariaLabel="Metode Pembayaran Keuangan"
                value={metode}
                onChange={setMetode}
                searchPlaceholder="Cari metode pembayaran..."
                options={[
                  { value: 'Tunai', label: 'Tunai' },
                  { value: 'Transfer Bank', label: 'Transfer Bank' },
                  { value: 'QRIS', label: 'QRIS' },
                  { value: 'E-Wallet', label: 'E-Wallet' },
                ]}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6EBE8] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingEntry(null);
              }}
              className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
            >
              {editingEntry ? 'Simpan Perubahan' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteFinanceEntry(deleteTarget.id);
        }}
        title="Hapus Catatan Keuangan?"
        description={`Catatan "${deleteTarget?.deskripsi || ''}" senilai ${formatIDR(
          deleteTarget?.jumlah || 0
        )} akan dihapus dari buku kas.`}
        confirmLabel="Hapus Catatan"
      />
    </div>
  );
};
