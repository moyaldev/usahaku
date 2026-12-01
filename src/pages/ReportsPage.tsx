import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Download,
  FileJson,
  Receipt,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Upload,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { formatDateID, formatIDR, toISODateLocal } from '../utils/formatters';
import { exportToJson, exportToSpreadsheet } from '../utils/spreadsheet';
import { SalesTrendChart } from '../components/charts/BusinessCharts';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { MAX_BACKUP_FILE_BYTES } from '../utils/security';

export const ReportsPage: React.FC = () => {
  const { data, importBackupData, notify } = useStore();
  const { t } = usePreferences();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toISODateLocal(d);
  });
  const [endDate, setEndDate] = useState(() => toISODateLocal(new Date()));

  const filteredSales = useMemo(
    () =>
      data.sales.filter((s) => {
        if (s.status !== 'selesai') return false;
        const d = s.tanggal.slice(0, 10);
        return (!startDate || d >= startDate) && (!endDate || d <= endDate);
      }),
    [data.sales, endDate, startDate]
  );

  const filteredExpenses = useMemo(
    () =>
      data.finance.filter((f) => {
        if (f.tipe !== 'pengeluaran') return false;
        return (!startDate || f.tanggal >= startDate) && (!endDate || f.tanggal <= endDate);
      }),
    [data.finance, endDate, startDate]
  );

  const summary = useMemo(() => {
    const totalPenjualan = filteredSales.reduce((s, x) => s + x.totalHarga, 0);
    const totalKeuntungan = filteredSales.reduce((s, x) => s + x.totalKeuntungan, 0);
    const totalPengeluaran = filteredExpenses.reduce((s, x) => s + x.jumlah, 0);
    const totalUnitTerjual = filteredSales.reduce(
      (s, x) => s + x.items.reduce((acc, i) => acc + i.qty, 0),
      0
    );
    return {
      totalPenjualan,
      totalKeuntungan,
      totalPengeluaran,
      totalUnitTerjual,
      jumlahTransaksi: filteredSales.length,
    };
  }, [filteredExpenses, filteredSales]);

  // Analisis Performa Produk (Terlaris vs Performa Rendah)
  const productPerformance = useMemo(() => {
    const map = new Map<
      string,
      { id: string; nama: string; kategori: string; qty: number; omzet: number; profit: number; stok: number }
    >();

    data.products.forEach((p) => {
      map.set(p.id, {
        id: p.id,
        nama: p.nama,
        kategori: p.kategori,
        qty: 0,
        omzet: 0,
        profit: 0,
        stok: p.stok,
      });
    });

    filteredSales.forEach((sale) => {
      sale.items.forEach((item) => {
        const current = map.get(item.productId) || {
          id: item.productId,
          nama: item.productName,
          kategori: '-',
          qty: 0,
          omzet: 0,
          profit: 0,
          stok: 0,
        };
        current.qty += item.qty;
        current.omzet += item.subtotal;
        current.profit += item.profit;
        map.set(item.productId, current);
      });
    });

    const all = Array.from(map.values());
    const topSelling = [...all].filter((x) => x.qty > 0).sort((a, b) => b.qty - a.qty);
    const lowPerforming = [...all].sort((a, b) => a.qty - b.qty || a.omzet - b.omzet);

    return { topSelling, lowPerforming };
  }, [data.products, filteredSales]);

  // Grafik tren berdasarkan tanggal pada rentang terpilih
  const trendData = useMemo(() => {
    const byDate = new Map<string, { omzet: number; profit: number }>();
    filteredSales.forEach((s) => {
      const d = s.tanggal.slice(0, 10);
      const curr = byDate.get(d) || { omzet: 0, profit: 0 };
      curr.omzet += s.totalHarga;
      curr.profit += s.totalKeuntungan;
      byDate.set(d, curr);
    });

    const sortedDates = Array.from(byDate.keys()).sort();
    return {
      labels: sortedDates.map((d) => formatDateID(d)),
      revenueSeries: sortedDates.map((d) => byDate.get(d)!.omzet),
      profitSeries: sortedDates.map((d) => byDate.get(d)!.profit),
    };
  }, [filteredSales]);

  const handleExportFullSpreadsheet = () => {
    const productRows = productPerformance.topSelling
      .concat(productPerformance.lowPerforming.filter((x) => x.qty === 0))
      .map((p) => [p.nama, p.kategori, p.qty, p.omzet, p.profit, p.stok]);

    exportToSpreadsheet(`laporan-lengkap-usahaku-${startDate}-sd-${endDate}`, [
      {
        name: 'Ringkasan',
        headers: ['Metrik Laporan', 'Nilai'],
        rows: [
          ['Periode', `${formatDateID(startDate)} - ${formatDateID(endDate)}`],
          ['Total Penjualan (IDR)', summary.totalPenjualan],
          ['Keuntungan Kotor (IDR)', summary.totalKeuntungan],
          ['Total Pengeluaran (IDR)', summary.totalPengeluaran],
          ['Jumlah Transaksi Selesai', summary.jumlahTransaksi],
          ['Total Unit Terjual', summary.totalUnitTerjual],
        ],
      },
      {
        name: 'Penjualan',
        headers: [
          'No Invoice',
          'Tanggal',
          'Pelanggan',
          'Metode Pembayaran',
          'Daftar Produk',
          'Total Penjualan (IDR)',
          'Modal (IDR)',
          'Keuntungan Kotor (IDR)',
        ],
        rows: filteredSales.map((s) => [
          s.nomorInvoice,
          s.tanggal.slice(0, 10),
          s.customerName,
          s.metodePembayaran,
          s.items.map((i) => `${i.qty}x ${i.productName}`).join('; '),
          s.totalHarga,
          s.totalModal,
          s.totalKeuntungan,
        ]),
      },
      {
        name: 'Performa Produk',
        headers: [
          'Nama Produk',
          'Kategori',
          'Unit Terjual',
          'Omzet (IDR)',
          'Keuntungan (IDR)',
          'Sisa Stok',
        ],
        rows: productRows,
      },
      {
        name: 'Pengeluaran',
        headers: ['Tanggal', 'Kategori', 'Deskripsi', 'Metode', 'Nominal (IDR)'],
        rows: filteredExpenses.map((e) => [
          e.tanggal,
          e.kategori,
          e.deskripsi,
          e.metode,
          e.jumlah,
        ]),
      },
    ]);
    notify('success', 'Laporan lengkap berhasil diekspor ke Spreadsheet (.xlsx)');
  };

  const handleExportJson = () => {
    exportToJson(`usahaku-backup-${toISODateLocal(new Date())}`, data);
    notify(
      'success',
      t('File JSON berhasil diekspor', 'JSON file exported'),
      t(
        'File .json ini dapat diimpor kembali di akun ini maupun dipindahkan ke akun UsahaKu lain.',
        'This .json file can be re-imported into this account or moved to another UsahaKu account.'
      )
    );
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isSpreadsheet = /\.(xlsx|xls)$/i.test(file.name);
    const isJson = /\.json$/i.test(file.name);

    if (isSpreadsheet) {
      notify(
        'error',
        t('File XLSX tidak dapat diimpor', 'XLSX file cannot be imported'),
        t(
          'File Spreadsheet (.xlsx) hanya untuk dibaca di Excel/Google Sheets. Gunakan file hasil Ekspor JSON (.json) untuk mengimpor data.',
          'Spreadsheet (.xlsx) files are for viewing in Excel/Google Sheets only. Use a .json file from Export JSON to import data.'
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
          'Pilih file backup berformat .json hasil dari tombol Ekspor JSON.',
          'Please select a .json backup file exported using Export JSON.'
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

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      importBackupData(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Laporan & Analisis Usaha', 'Business Reports & Analytics')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Evaluasi penjualan, laba, pengeluaran, dan performa produk serta kelola ekspor/impor data usaha.',
              'Review sales, profit, expenses, and product performance, plus export or import your business data.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] border border-[#15803D]/20 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileJson className="w-4 h-4" />
            <span>{t('Ekspor JSON', 'Export JSON')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportFullSpreadsheet}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{t('Ekspor XLSX', 'Export XLSX')}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-[#15803D]" />
            <span>{t('Impor JSON', 'Import JSON')}</span>
          </button>
        </div>
      </div>

      {/* Panduan Ekspor & Impor (Collapsible Card) */}
      <CollapsibleCard
        title={t('Panduan Ekspor & Impor Data', 'Export & Import Guide')}
        subtitle={t(
          'JSON dapat diimpor lintas akun · XLSX hanya untuk Excel/Sheets (tidak dapat diimpor)',
          'JSON can be imported across accounts · XLSX is for Excel/Sheets only (cannot be imported)'
        )}
        countLabel={t('Buka panduan', 'View guide')}
        tone="success"
        defaultOpen={false}
        icon={<BookOpen className="w-4 h-4 text-[#15803D]" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-3">
          <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#DCE5DF] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#182230]">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>{t('1. Ekspor JSON (.json)', '1. Export JSON (.json)')}</span>
            </div>
            <p className="text-[#5D677B] leading-relaxed">
              {t(
                'Mengunduh seluruh data usaha (produk, penjualan, pelanggan, pemasok, keuangan, dan profil). File .json dapat diimpor kembali ke akun ini atau dipindahkan ke akun UsahaKu lain.',
                'Downloads all business data (products, sales, customers, suppliers, finance, and profile). A .json file can be re-imported here or transferred to another UsahaKu account.'
              )}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FFFBEB]/60 border border-[#FDE68A] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#182230]">
              <XCircle className="w-4 h-4 text-[#D97706] shrink-0" />
              <span>{t('2. Ekspor XLSX (.xlsx)', '2. Export XLSX (.xlsx)')}</span>
            </div>
            <p className="text-[#5D677B] leading-relaxed">
              {t(
                'Mengunduh laporan periode dalam bentuk tabel Excel (Ringkasan, Penjualan, Produk, Pengeluaran) untuk arsip atau cetak. File .xlsx tidak dapat diimpor kembali ke aplikasi.',
                'Downloads period reports as Excel sheets (Summary, Sales, Products, Expenses) for archiving or printing. .xlsx files cannot be imported back into the app.'
              )}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FBF9] border border-[#DCE5DF] space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-[#182230]">
              <Upload className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>{t('3. Cara Impor JSON', '3. How to Import JSON')}</span>
            </div>
            <p className="text-[#5D677B] leading-relaxed">
              {t(
                'Masuk ke akun tujuan, klik tombol Impor JSON, lalu pilih file .json hasil Ekspor JSON. Data di akun tujuan akan otomatis diperbarui sesuai isi file backup.',
                'Sign in to the target account, click Import JSON, and pick the exported .json file. Data in the target account will automatically update.'
              )}
            </p>
          </div>
        </div>
      </CollapsibleCard>

      {/* Filter Tanggal */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#5D677B] whitespace-nowrap">
            {t('Dari Tanggal', 'From Date')}
          </label>
          <SmartDateInput
            ariaLabel={t('Dari Tanggal', 'From Date')}
            value={startDate}
            onChange={setStartDate}
            className="w-48"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#5D677B] whitespace-nowrap">
            {t('Sampai Tanggal', 'To Date')}
          </label>
          <SmartDateInput
            ariaLabel={t('Sampai Tanggal', 'To Date')}
            value={endDate}
            onChange={setEndDate}
            className="w-48"
          />
        </div>
      </div>

      {/* Ringkasan Periode */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">
              {t('Laporan Penjualan', 'Sales Report')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-2">
            {formatIDR(summary.totalPenjualan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {summary.jumlahTransaksi} {t('transaksi', 'sales')} · {summary.totalUnitTerjual} {t('unit', 'units')}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">
              {t('Laporan Keuntungan Kotor', 'Gross Profit Report')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#16A36A] mt-2">
            {formatIDR(summary.totalKeuntungan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {t('Margin', 'Margin')}:{' '}
            {summary.totalPenjualan > 0
              ? Math.round((summary.totalKeuntungan / summary.totalPenjualan) * 100)
              : 0}
            %
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">
              {t('Laporan Pengeluaran', 'Expenses Report')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#EF5350] mt-2">
            {formatIDR(summary.totalPengeluaran)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {filteredExpenses.length} {t('catatan pengeluaran', 'expense entries')}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">
              {t('Rata-rata Nilai Transaksi', 'Average Order Value')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#F4F8F5] text-[#0F3D2E] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-2">
            {formatIDR(
              summary.jumlahTransaksi > 0
                ? summary.totalPenjualan / summary.jumlahTransaksi
                : 0
            )}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {t('Per struk selesai', 'Per completed receipt')}
          </p>
        </div>
      </div>

      {/* Grafik Perkembangan Usaha */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
        <h3 className="text-base font-bold text-[#182230] pb-4 border-b border-[#E6EBE8]">
          {t('Grafik Perkembangan Usaha', 'Business Performance Trend')} ({formatDateID(startDate)} – {formatDateID(endDate)})
        </h3>
        <div className="pt-4">
          {trendData.labels.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title={t('Tidak ada data transaksi pada periode ini', 'No transactions in this period')}
              description={t(
                'Ubah rentang tanggal atau catat transaksi penjualan baru untuk melihat grafik perkembangan usaha.',
                'Adjust the date range or record a new sale to view your business performance chart.'
              )}
            />
          ) : (
            <SalesTrendChart
              labels={trendData.labels}
              revenueSeries={trendData.revenueSeries}
              profitSeries={trendData.profitSeries}
            />
          )}
        </div>
      </div>

      {/* Produk Terlaris vs Performa Rendah */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <CollapsibleCard
          title={t('Produk Terlaris', 'Best-Selling Products')}
          subtitle={t(
            'Diurutkan dari jumlah unit terjual terbanyak pada periode terpilih.',
            'Sorted by highest units sold in the selected period.'
          )}
          countLabel={`${productPerformance.topSelling.length} ${t('produk', 'items')}`}
          tone="success"
          defaultOpen
          icon={<Award className="w-4 h-4 text-[#15803D]" />}
        >
          {productPerformance.topSelling.length === 0 ? (
            <p className="py-5 text-sm text-[#5D677B] text-center">
              {t('Belum ada penjualan produk pada periode ini.', 'No product sales in this period.')}
            </p>
          ) : (
            <ul className="divide-y divide-[#E6EBE8]">
              {productPerformance.topSelling.slice(0, 6).map((p, idx) => (
                <li
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm hover:bg-[#F8FBF9] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[#E8F8F0] text-[#15803D] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#182230] truncate">{p.nama}</p>
                      <p className="text-xs text-[#5D677B] mt-0.5">
                        <span className="font-mono font-medium text-[#182230]">{p.qty}</span>{' '}
                        {t('terjual', 'sold')} · {t('Omzet', 'Revenue')}{' '}
                        <span className="font-mono">{formatIDR(p.omzet)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-[#5D677B]">{t('Laba', 'Profit')}</p>
                    <p className="font-mono tabular-nums font-bold text-[#16A36A]">
                      {formatIDR(p.profit)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>

        <CollapsibleCard
          title={t('Produk Performa Rendah / Perlu Promosi', 'Low-Performing / Needs Promo')}
          subtitle={t(
            'Produk dengan penjualan paling sedikit atau belum terjual pada periode ini.',
            'Products with the fewest or zero sales during this period.'
          )}
          countLabel={`${productPerformance.lowPerforming.length} ${t('produk', 'items')}`}
          tone="warning"
          defaultOpen={false}
          icon={<AlertCircle className="w-4 h-4 text-[#D97706]" />}
        >
          {productPerformance.lowPerforming.length === 0 ? (
            <p className="py-5 text-sm text-[#5D677B] text-center">
              {t('Belum ada produk di katalog.', 'No products in catalog yet.')}
            </p>
          ) : (
            <ul className="divide-y divide-[#E6EBE8]">
              {productPerformance.lowPerforming.slice(0, 6).map((p) => (
                <li
                  key={p.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm hover:bg-[#F8FBF9] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#182230] truncate">{p.nama}</p>
                    <p className="text-xs text-[#5D677B] mt-0.5">
                      {t('Terjual', 'Sold')}{' '}
                      <span className="font-mono font-semibold text-[#B45309]">{p.qty}</span> ·{' '}
                      {t('Sisa stok', 'Remaining')}{' '}
                      <span className="font-mono font-medium text-[#182230]">{p.stok}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-[#5D677B]">{t('Omzet', 'Revenue')}</p>
                    <p className="font-mono tabular-nums font-semibold text-[#182230]">
                      {formatIDR(p.omzet)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>
      </div>
    </div>
  );
};
