import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  HelpCircle,
  MoreVertical,
  Plus,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import {
  IndexHistogramChart,
  InlineTrendSvg,
  MiniBarSparkGraphic,
} from '../components/charts/BusinessCharts';
import { formatDateID, formatIDR, formatIDRCompact, toISODateLocal } from '../utils/formatters';

interface DashboardPageProps {
  onOpenNewSale: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenNewSale }) => {
  const { data, lowStockProducts, setActivePage } = useStore();
  const { language, t } = usePreferences();
  const [statDays, setStatDays] = useState<7 | 14 | 30>(30);
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [tableView, setTableView] = useState<'products' | 'sales'>('products');
  const [tableMenuOpen, setTableMenuOpen] = useState(false);

  const activeSales = useMemo(
    () => data.sales.filter((s) => s.status === 'selesai'),
    [data.sales]
  );

  const metrics = useMemo(() => {
    const totalPenjualan = activeSales.reduce((sum, s) => sum + s.totalHarga, 0);
    const totalKeuntunganKotor = activeSales.reduce((sum, s) => sum + s.totalKeuntungan, 0);
    const totalPemasukan = data.finance
      .filter((f) => f.tipe === 'pemasukan')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const totalPengeluaran = data.finance
      .filter((f) => f.tipe === 'pengeluaran')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const pendingOrders = data.orders.filter(
      (o) => o.status === 'menunggu' || o.status === 'diproses'
    ).length;
    const completedOrders = data.orders.filter((o) => o.status === 'selesai').length;
    const marginRataRata =
      totalPenjualan > 0 ? Math.round((totalKeuntunganKotor / totalPenjualan) * 100) : 0;
    const expenseRatio =
      totalPemasukan > 0 ? Math.round((totalPengeluaran / totalPemasukan) * 100) : 0;

    return {
      totalPenjualan,
      totalKeuntunganKotor,
      totalPemasukan,
      totalPengeluaran,
      saldoBersih: totalPemasukan - totalPengeluaran,
      jumlahProduk: data.products.length,
      healthyProducts: Math.max(0, data.products.length - lowStockProducts.length),
      pendingOrders,
      completedOrders,
      totalOrders: data.orders.length,
      marginRataRata,
      expenseRatio,
    };
  }, [activeSales, data.finance, data.orders, data.products.length, lowStockProducts.length]);

  const kpiMiniBars = useMemo(() => {
    const salesBars: number[] = [];
    const profitBars: number[] = [];
    const cashBars: number[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toISODateLocal(d);
      const daySales = activeSales.filter((s) => s.tanggal.slice(0, 10) === iso);
      const rev = daySales.reduce((sum, s) => sum + s.totalHarga, 0);
      const prof = daySales.reduce((sum, s) => sum + s.totalKeuntungan, 0);
      const dayIn = data.finance
        .filter((f) => f.tipe === 'pemasukan' && f.tanggal.slice(0, 10) === iso)
        .reduce((sum, f) => sum + f.jumlah, 0);
      salesBars.push(rev);
      profitBars.push(prof);
      cashBars.push(dayIn);
    }
    return {
      sales: salesBars.some((v) => v > 0) ? salesBars : [32, 68, 44, 88, 52, 76],
      profit: profitBars.some((v) => v > 0) ? profitBars : [42, 60, 30, 82, 36, 70],
      cash: cashBars.some((v) => v > 0) ? cashBars : [36, 62, 40, 86, 48, 72],
    };
  }, [activeSales, data.finance]);

  const histogramSeries = useMemo(() => {
    const count = statDays === 7 ? 14 : statDays === 14 ? 21 : 30;
    const labels: string[] = [];
    const values: number[] = [];

    for (let i = count - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toISODateLocal(d);
      labels.push(
        new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
          day: '2-digit',
          month: 'short',
        }).format(d)
      );
      const dayTotal = activeSales
        .filter((s) => s.tanggal.slice(0, 10) === iso)
        .reduce((sum, s) => sum + s.totalHarga, 0);
      values.push(dayTotal);
    }

    const markerStep = Math.max(1, Math.floor((labels.length - 1) / 5));
    const axisMarkers: string[] = [];
    for (let i = 0; i < labels.length; i += markerStep) {
      axisMarkers.push(labels[i]);
    }
    if (axisMarkers[axisMarkers.length - 1] !== labels[labels.length - 1]) {
      axisMarkers.push(labels[labels.length - 1]);
    }

    return { labels, values, axisMarkers };
  }, [activeSales, language, statDays]);

  const topProducts = useMemo(() => {
    const totalRev = Math.max(1, metrics.totalPenjualan);
    const map = new Map<
      string,
      { id: string; name: string; sku: string; category: string; qty: number; omzet: number; profit: number }
    >();
    for (const s of activeSales) {
      for (const item of s.items) {
        const prod = data.products.find((p) => p.id === item.productId);
        const curr = map.get(item.productId) || {
          id: item.productId,
          name: item.productName,
          sku: prod?.sku || '-',
          category: prod?.kategori || t('Umum', 'General'),
          qty: 0,
          omzet: 0,
          profit: 0,
        };
        curr.qty += item.qty;
        curr.omzet += item.subtotal;
        curr.profit += (item.hargaJual - item.hargaModal) * item.qty;
        map.set(item.productId, curr);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.omzet - a.omzet)
      .slice(0, 4)
      .map((item, idx) => ({
        ...item,
        sharePct: Math.round((item.omzet / totalRev) * 100),
        positive: item.profit >= 0,
        spark:
          idx % 2 === 0
            ? [22, 34, 29, 48, 52, 68]
            : [56, 48, 50, 38, 42, 34],
      }));
  }, [activeSales, data.products, metrics.totalPenjualan, t]);

  const recentSales = useMemo(() => data.sales.slice(0, 4), [data.sales]);

  const stockHealthyPct =
    metrics.jumlahProduk > 0
      ? Math.round((metrics.healthyProducts / metrics.jumlahProduk) * 100)
      : 100;

  return (
    <div className="space-y-4">
      {/* ROW 1: 3 Balanced KPI Cards (1 Dark Obsidian Hero + 2 Crisp White Cards with Equalizer Bars) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Dark Feature Card */}
        <section className="bg-[#0E1610] text-white rounded-[20px] p-5 flex items-end justify-between gap-4 shadow-[0_10px_28px_rgba(14,22,16,0.14)]">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium text-white/65">
              {t('Total Penjualan', 'Total Sales')}
            </p>
            <p className="text-[26px] sm:text-[28px] font-bold font-mono tabular-nums tracking-tight leading-none text-white truncate">
              {formatIDRCompact(metrics.totalPenjualan)}
            </p>
            <p className="text-[11px] font-medium text-[#22C55E] flex items-center gap-1 pt-0.5">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span className="truncate">
                +{activeSales.length} {t('transaksi selesai', 'completed sales')}
              </span>
            </p>
          </div>
          <MiniBarSparkGraphic values={kpiMiniBars.sales} tone="dark-emerald" />
        </section>

        {/* Card 2: Gross Profit White Card */}
        <section className="bg-white border border-[#E9ECEF] rounded-[20px] p-5 flex items-end justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7280]">
              {t('Laba Kotor', 'Gross Profit')}
            </p>
            <p className="text-[24px] sm:text-[26px] font-bold font-mono tabular-nums tracking-tight leading-none text-[#111827] truncate">
              {formatIDRCompact(metrics.totalKeuntunganKotor)}
              <span className="text-sm font-medium text-[#9CA3AF] ml-1">
                /{metrics.marginRataRata}%
              </span>
            </p>
            <p
              className={`text-[11px] font-medium flex items-center gap-1 pt-0.5 ${
                metrics.marginRataRata >= 15 ? 'text-[#16A34A]' : 'text-[#EF4444]'
              }`}
            >
              {metrics.marginRataRata >= 15 ? (
                <TrendingUp className="w-3 h-3 shrink-0" />
              ) : (
                <TrendingDown className="w-3 h-3 shrink-0" />
              )}
              <span className="truncate">
                {metrics.marginRataRata}% {t('margin rata-rata', 'avg margin')}
              </span>
            </p>
          </div>
          <MiniBarSparkGraphic
            values={kpiMiniBars.profit}
            tone={metrics.marginRataRata >= 15 ? 'coral' : 'coral'}
          />
        </section>

        {/* Card 3: Net Cash Balance White Card */}
        <section className="bg-white border border-[#E9ECEF] rounded-[20px] p-5 flex items-end justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-medium text-[#6B7280]">
              {t('Saldo Kas Bersih', 'Net Cash Balance')}
            </p>
            <p
              className={`text-[24px] sm:text-[26px] font-bold font-mono tabular-nums tracking-tight leading-none truncate ${
                metrics.saldoBersih >= 0 ? 'text-[#111827]' : 'text-[#DC2626]'
              }`}
            >
              {formatIDRCompact(metrics.saldoBersih)}
            </p>
            <p className="text-[11px] font-medium text-[#16A34A] flex items-center gap-1 pt-0.5">
              <TrendingUp className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {formatIDRCompact(metrics.totalPemasukan)} {t('pemasukan', 'inflow')}
              </span>
            </p>
          </div>
          <MiniBarSparkGraphic values={kpiMiniBars.cash} tone="emerald" />
        </section>
      </div>

      {/* ROW 2: Wide Histogram Card (8 cols) + Sage-Tint Cash Summary Card (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Wide Sales Index Histogram */}
        <section className="xl:col-span-8 bg-white border border-[#E9ECEF] rounded-[20px] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#111827] tracking-tight">
              {t('Statistik Penjualan', 'Sales Statistics')}
            </h2>

            <div className="relative">
              <button
                type="button"
                onClick={() => setRangeMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111827] hover:bg-[#1F2937] text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {statDays} {t('hari', 'days')}
                </span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>

              {rangeMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-32 bg-white border border-[#E9ECEF] rounded-[12px] shadow-lg py-1 z-30">
                  {([7, 14, 30] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => {
                        setStatDays(days);
                        setRangeMenuOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                        statDays === days
                          ? 'bg-[#DCFCE7] text-[#15803D] font-semibold'
                          : 'text-[#111827] hover:bg-[#F8F9FA]'
                      }`}
                    >
                      {days} {t('Hari', 'Days')}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <IndexHistogramChart
            labels={histogramSeries.labels}
            values={histogramSeries.values}
            axisMarkers={histogramSeries.axisMarkers}
            heightClass="h-48"
          />
        </section>

        {/* Soft Sage-Green Summary Card */}
        <section className="xl:col-span-4 bg-[#D7E6D9] text-[#111827] rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex items-baseline gap-2 flex-wrap">
              <p className="text-[32px] sm:text-[36px] font-extrabold font-mono tabular-nums tracking-tight leading-none">
                {formatIDRCompact(metrics.totalPemasukan)}
              </p>
              <span className="text-xs font-semibold text-[#6B7280] uppercase">IDR</span>
            </div>
            <p className="text-xs font-medium text-[#15803D] flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>
                {metrics.expenseRatio}% {t('rasio pengeluaran', 'expense ratio')}
              </span>
            </p>
          </div>

          <div className="space-y-3.5">
            <button
              type="button"
              onClick={() => setActivePage('keuangan')}
              className="w-full flex items-center gap-3 text-left group"
            >
              <span className="w-9 h-9 rounded-full bg-white/45 flex items-center justify-center shrink-0 text-[#111827] group-hover:scale-105 transition-transform">
                <TrendingUp className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-tight group-hover:underline">
                  {t('Pemasukan Kas', 'Cash Inflow')}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#6B7280] mt-0.5">
                  {formatIDR(metrics.totalPemasukan)}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActivePage('keuangan')}
              className="w-full flex items-center gap-3 text-left group"
            >
              <span className="w-9 h-9 rounded-full bg-white/45 flex items-center justify-center shrink-0 text-[#111827] group-hover:scale-105 transition-transform">
                <TrendingDown className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold leading-tight group-hover:underline">
                  {t('Pengeluaran Kas', 'Cash Outflow')}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-[#6B7280] mt-0.5">
                  {formatIDR(metrics.totalPengeluaran)}
                </p>
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* ROW 3: Clean Data Table (8 cols) + Dark Spotlight Widget (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Clean Table with Inline Sparklines */}
        <section className="xl:col-span-8 bg-white border border-[#E9ECEF] rounded-[20px] p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#111827] tracking-tight">
              {tableView === 'products'
                ? t('Produk Terlaris', 'Top Products')
                : t('Transaksi Terbaru', 'Latest Transactions')}
            </h2>

            <div className="relative">
              <button
                type="button"
                onClick={() => setTableMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111827] hover:bg-[#1F2937] text-white text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {tableView === 'products'
                    ? t('Produk', 'Products')
                    : t('Penjualan', 'Sales')}
                </span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>

              {tableMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-36 bg-white border border-[#E9ECEF] rounded-[12px] shadow-lg py-1 z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setTableView('products');
                      setTableMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs font-medium ${
                      tableView === 'products'
                        ? 'bg-[#DCFCE7] text-[#15803D] font-semibold'
                        : 'text-[#111827] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    {t('Produk Terlaris', 'Top Products')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTableView('sales');
                      setTableMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 text-left text-xs font-medium ${
                      tableView === 'sales'
                        ? 'bg-[#DCFCE7] text-[#15803D] font-semibold'
                        : 'text-[#111827] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    {t('Transaksi Terbaru', 'Latest Sales')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {tableView === 'products' ? (
            topProducts.length === 0 ? (
              <div className="py-8 text-center space-y-2.5">
                <p className="text-xs text-[#6B7280]">
                  {t('Belum ada penjualan produk.', 'No product sales recorded yet.')}
                </p>
                <button
                  type="button"
                  onClick={onOpenNewSale}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[10px] transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Catat Penjualan', 'New Sale')}</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[11px] font-medium text-[#9CA3AF]">
                      <th className="pb-2.5 pr-3 font-medium">{t('Produk', 'Product')}</th>
                      <th className="pb-2.5 px-2 font-medium">{t('Terjual', 'Sold')}</th>
                      <th className="pb-2.5 px-2 font-medium">{t('Porsi', 'Share')}</th>
                      <th className="pb-2.5 px-2 font-medium hidden sm:table-cell">
                        {t('Tren', 'Trend')}
                      </th>
                      <th className="pb-2.5 px-2 font-medium hidden md:table-cell">
                        {t('Kategori', 'Category')}
                      </th>
                      <th className="pb-2.5 pl-2 font-medium text-right">
                        {t('Total Nilai', 'Total Value')}
                      </th>
                      <th className="pb-2.5 w-6" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F5]">
                    {topProducts.map((tp, idx) => (
                      <tr
                        key={tp.id}
                        onClick={() => setActivePage('produk')}
                        className="hover:bg-[#F8F9FA] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-[#DCFCE7] text-[#15803D] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#111827] truncate max-w-[160px]">
                                {tp.name}
                              </p>
                              <p className="text-[10px] text-[#9CA3AF] truncate">{tp.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-xs font-mono tabular-nums text-[#111827] whitespace-nowrap">
                          {tp.qty}×
                        </td>
                        <td className="py-2.5 px-2 text-xs font-mono tabular-nums text-[#111827] whitespace-nowrap">
                          {tp.sharePct}%
                        </td>
                        <td className="py-2.5 px-2 hidden sm:table-cell">
                          <InlineTrendSvg values={tp.spark} positive={tp.positive} />
                        </td>
                        <td className="py-2.5 px-2 hidden md:table-cell">
                          <span className="inline-block px-2.5 py-0.5 rounded-[7px] bg-[#FEF3C7] text-[#B45309] text-[10px] font-semibold truncate max-w-[110px]">
                            {tp.category}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 text-right text-xs font-mono tabular-nums font-bold text-[#111827] whitespace-nowrap">
                          {formatIDR(tp.omzet)}
                        </td>
                        <td className="py-2.5 pl-1 text-right text-[#9CA3AF]">
                          <MoreVertical className="w-3.5 h-3.5 inline" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : recentSales.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <p className="text-xs text-[#6B7280]">
                {t('Belum ada transaksi.', 'No transactions yet.')}
              </p>
              <button
                type="button"
                onClick={onOpenNewSale}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[10px] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Catat Penjualan', 'New Sale')}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-medium text-[#9CA3AF]">
                    <th className="pb-2.5 pr-3 font-medium">{t('Pelanggan', 'Customer')}</th>
                    <th className="pb-2.5 px-2 font-medium">{t('Tanggal', 'Date')}</th>
                    <th className="pb-2.5 px-2 font-medium hidden sm:table-cell">
                      {t('Tren', 'Trend')}
                    </th>
                    <th className="pb-2.5 px-2 font-medium">{t('Metode', 'Method')}</th>
                    <th className="pb-2.5 pl-2 font-medium text-right">{t('Total', 'Total')}</th>
                    <th className="pb-2.5 w-6" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F3F5]">
                  {recentSales.map((sale) => (
                    <tr
                      key={sale.id}
                      onClick={() => setActivePage('penjualan')}
                      className="hover:bg-[#F8F9FA] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-full bg-[#F1F3F5] text-[#111827] flex items-center justify-center shrink-0">
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111827] truncate max-w-[160px]">
                              {sale.customerName}
                            </p>
                            <p className="text-[10px] font-mono text-[#9CA3AF] truncate">
                              {sale.nomorInvoice}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-xs text-[#6B7280] whitespace-nowrap">
                        {formatDateID(sale.tanggal)}
                      </td>
                      <td className="py-2.5 px-2 hidden sm:table-cell">
                        <InlineTrendSvg
                          values={[20, 35, 32, 48, 44, 62]}
                          positive={sale.status !== 'dibatalkan'}
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-[7px] text-[10px] font-semibold capitalize ${
                            sale.status === 'dibatalkan'
                              ? 'bg-[#FCEAE6] text-[#C25943]'
                              : 'bg-[#DCFCE7] text-[#15803D]'
                          }`}
                        >
                          {sale.status === 'dibatalkan'
                            ? t('Batal', 'Cancelled')
                            : sale.metodePembayaran}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right text-xs font-mono tabular-nums font-bold text-[#111827] whitespace-nowrap">
                        {formatIDR(sale.totalHarga)}
                      </td>
                      <td className="py-2.5 pl-1 text-right text-[#9CA3AF]">
                        <MoreVertical className="w-3.5 h-3.5 inline" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Dark Spotlight Widget: Orders & Stock */}
        <section className="xl:col-span-4 bg-[#0F1811] text-white rounded-[20px] p-5 relative overflow-hidden flex flex-col justify-between min-h-[248px]">
          {/* Decorative Emerald Dot-Grid Backdrop */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
            viewBox="0 0 320 240"
            fill="none"
            aria-hidden="true"
          >
            <g fill="#1D3824">
              {Array.from({ length: 14 }).map((_, row) =>
                Array.from({ length: 18 }).map((__, col) => {
                  const highlight =
                    (row >= 4 && row <= 9 && col >= 7 && col <= 14 && (row + col) % 2 === 0) ||
                    (row === 6 && col === 10);
                  return (
                    <circle
                      key={`${row}_${col}`}
                      cx={16 + col * 18}
                      cy={22 + row * 16}
                      r={highlight ? 3.2 : 2.1}
                      fill={highlight ? '#22C55E' : '#1B3422'}
                      opacity={highlight ? 0.85 : 0.7}
                    />
                  );
                })
              )}
            </g>
          </svg>

          {/* Header */}
          <div className="relative flex items-center justify-between gap-2 z-10">
            <h3 className="text-[15px] font-bold text-white tracking-tight">
              {t('Pesanan & Stok', 'Orders & Stock')}
            </h3>
            <button
              type="button"
              onClick={() => setActivePage('pesanan')}
              className="px-3 py-1 rounded-full bg-white text-[#111827] hover:bg-[#DCFCE7] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {t('Semua', 'View All')}
            </button>
          </div>

          {/* Center Frosted Glass Summary Pill */}
          <div className="relative z-10 my-4">
            <button
              type="button"
              onClick={() => setActivePage('pesanan')}
              className="w-full text-left bg-white/10 hover:bg-white/14 backdrop-blur-md border border-white/15 rounded-[14px] px-4 py-3 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {metrics.pendingOrders} {t('Pesanan Aktif', 'Active Orders')}
                </p>
                <p className="text-[11px] text-white/60 mt-0.5 truncate">
                  {lowStockProducts.length} {t('stok menipis', 'low stock')}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-sm font-mono tabular-nums font-bold text-[#4ADE80] shrink-0">
                <span>{stockHealthyPct}%</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>

          {/* Bottom Controls */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActivePage('bantuan')}
              aria-label={t('Bantuan', 'Help')}
              title={t('Pusat Bantuan', 'Support Center')}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActivePage('produk')}
              className="text-[11px] font-semibold text-[#4ADE80] hover:underline"
            >
              {t('Cek Stok Produk →', 'Check Inventory →')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
