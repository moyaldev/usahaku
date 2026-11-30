import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Download,
  FileSpreadsheet,
  Receipt,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatDateID, formatIDR, toISODateLocal } from '../utils/formatters';
import { exportToSpreadsheet } from '../utils/spreadsheet';
import { SalesTrendChart } from '../components/charts/BusinessCharts';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';

export const ReportsPage: React.FC = () => {
  const { data, notify } = useStore();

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

  const handleExportSalesSpreadsheet = () => {
    if (filteredSales.length === 0) {
      notify('warning', 'Tidak ada data penjualan pada rentang tanggal ini');
      return;
    }
    const headers = [
      'No Invoice',
      'Tanggal',
      'Pelanggan',
      'Metode Pembayaran',
      'Daftar Produk',
      'Total Penjualan (IDR)',
      'Modal (IDR)',
      'Keuntungan Kotor (IDR)',
    ];
    const rows = filteredSales.map((s) => [
      s.nomorInvoice,
      s.tanggal.slice(0, 10),
      s.customerName,
      s.metodePembayaran,
      s.items.map((i) => `${i.qty}x ${i.productName}`).join('; '),
      s.totalHarga,
      s.totalModal,
      s.totalKeuntungan,
    ]);
    exportToSpreadsheet(`laporan-penjualan-usahaku-${startDate}-sd-${endDate}`, [
      { name: 'Laporan Penjualan', headers, rows },
    ]);
    notify('success', 'Laporan penjualan diekspor ke Spreadsheet (.xlsx)');
  };

  const handleExportProductsSpreadsheet = () => {
    if (productPerformance.lowPerforming.length === 0) {
      notify('warning', 'Belum ada data produk untuk diekspor');
      return;
    }
    const headers = [
      'Nama Produk',
      'Kategori',
      'Unit Terjual',
      'Omzet (IDR)',
      'Keuntungan (IDR)',
      'Sisa Stok',
    ];
    const rows = productPerformance.topSelling
      .concat(productPerformance.lowPerforming.filter((x) => x.qty === 0))
      .map((p) => [p.nama, p.kategori, p.qty, p.omzet, p.profit, p.stok]);
    exportToSpreadsheet(`laporan-performa-produk-${startDate}-sd-${endDate}`, [
      { name: 'Performa Produk', headers, rows },
    ]);
    notify('success', 'Laporan performa produk diekspor ke Spreadsheet (.xlsx)');
  };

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">Laporan &amp; Analisis Usaha</h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            Evaluasi penjualan, laba, pengeluaran, dan performa produk dalam format spreadsheet (.xlsx).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportProductsSpreadsheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
            <span>Ekspor Produk (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportSalesSpreadsheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#15803D]" />
            <span>Ekspor Penjualan (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportFullSpreadsheet}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor Spreadsheet</span>
          </button>
        </div>
      </div>

      {/* Filter Tanggal */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#5D677B] whitespace-nowrap">
            Dari Tanggal
          </label>
          <SmartDateInput
            ariaLabel="Dari Tanggal"
            value={startDate}
            onChange={setStartDate}
            className="w-48"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#5D677B] whitespace-nowrap">
            Sampai Tanggal
          </label>
          <SmartDateInput
            ariaLabel="Sampai Tanggal"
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
            <p className="text-xs font-medium text-[#5D677B]">Laporan Penjualan</p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#182230] mt-2">
            {formatIDR(summary.totalPenjualan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {summary.jumlahTransaksi} transaksi · {summary.totalUnitTerjual} unit
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Laporan Keuntungan Kotor</p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#16A36A] mt-2">
            {formatIDR(summary.totalKeuntungan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            Margin:{' '}
            {summary.totalPenjualan > 0
              ? Math.round((summary.totalKeuntungan / summary.totalPenjualan) * 100)
              : 0}
            %
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Laporan Pengeluaran</p>
            <span className="w-9 h-9 rounded-xl bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <p className="text-xl font-bold font-mono tabular-nums text-[#EF5350] mt-2">
            {formatIDR(summary.totalPengeluaran)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5 pt-2 border-t border-[#E6EBE8]">
            {filteredExpenses.length} catatan pengeluaran
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">Rata-rata Nilai Transaksi</p>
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
            Per struk selesai
          </p>
        </div>
      </div>

      {/* Grafik Perkembangan Usaha */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
        <h3 className="text-base font-bold text-[#182230] pb-4 border-b border-[#E6EBE8]">
          Grafik Perkembangan Usaha ({formatDateID(startDate)} – {formatDateID(endDate)})
        </h3>
        <div className="pt-4">
          {trendData.labels.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="Tidak ada data transaksi pada periode ini"
              description="Ubah rentang tanggal atau catat transaksi penjualan baru untuk melihat grafik perkembangan usaha."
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

      {/* Produk Terlaris vs Performa Rendah (Dropdown List Cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <CollapsibleCard
          title="Produk Terlaris"
          subtitle="Diurutkan dari jumlah unit terjual terbanyak pada periode terpilih."
          countLabel={`${productPerformance.topSelling.length} produk`}
          tone="success"
          defaultOpen
          icon={<Award className="w-4 h-4 text-[#15803D]" />}
        >
          {productPerformance.topSelling.length === 0 ? (
            <p className="py-5 text-sm text-[#5D677B] text-center">
              Belum ada penjualan produk pada periode ini.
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
                        <span className="font-mono font-medium text-[#182230]">{p.qty}</span> terjual · Omzet{' '}
                        <span className="font-mono">{formatIDR(p.omzet)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-[#5D677B]">Laba</p>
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
          title="Produk Performa Rendah / Perlu Promosi"
          subtitle="Produk dengan penjualan paling sedikit atau belum terjual pada periode ini."
          countLabel={`${productPerformance.lowPerforming.length} produk`}
          tone="warning"
          defaultOpen={false}
          icon={<AlertCircle className="w-4 h-4 text-[#D97706]" />}
        >
          {productPerformance.lowPerforming.length === 0 ? (
            <p className="py-5 text-sm text-[#5D677B] text-center">
              Belum ada produk di katalog.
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
                      Terjual <span className="font-mono font-semibold text-[#B45309]">{p.qty}</span> · Sisa stok{' '}
                      <span className="font-mono font-medium text-[#182230]">{p.stok}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-[#5D677B]">Omzet</p>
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
