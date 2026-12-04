import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Headset,
  Lightbulb,
  Package,
  Plus,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { SalesTrendChart } from '../components/charts/BusinessCharts';
import { EmptyState } from '../components/ui/EmptyState';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { formatDateID, formatDateTimeID, formatIDR, toISODateLocal } from '../utils/formatters';

interface DashboardPageProps {
  onOpenNewSale: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenNewSale }) => {
  const { data, insights, lowStockProducts, setActivePage } = useStore();
  const { language, t } = usePreferences();
  const [chartDays, setChartDays] = useState<7 | 14 | 30>(7);
  const [imgError, setImgError] = useState(false);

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
    const totalUnitTerjual = activeSales.reduce(
      (sum, s) => sum + s.items.reduce((acc, i) => acc + i.qty, 0),
      0
    );
    const pendingOrders = data.orders.filter(
      (o) => o.status === 'menunggu' || o.status === 'diproses'
    ).length;
    const marginRataRata =
      totalPenjualan > 0 ? Math.round((totalKeuntunganKotor / totalPenjualan) * 100) : 0;

    return {
      totalPenjualan,
      totalKeuntunganKotor,
      totalPemasukan,
      totalPengeluaran,
      saldoBersih: totalPemasukan - totalPengeluaran,
      totalUnitTerjual,
      jumlahProduk: data.products.length,
      pendingOrders,
      totalOrders: data.orders.length,
      marginRataRata,
    };
  }, [activeSales, data.finance, data.orders, data.products.length]);

  const chartSeries = useMemo(() => {
    const labels: string[] = [];
    const revenueSeries: number[] = [];
    const profitSeries: number[] = [];

    for (let i = chartDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = toISODateLocal(d);
      const label = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
        day: '2-digit',
        month: 'short',
      }).format(d);

      const daySales = activeSales.filter((s) => s.tanggal.slice(0, 10) === iso);
      labels.push(label);
      revenueSeries.push(daySales.reduce((sum, s) => sum + s.totalHarga, 0));
      profitSeries.push(daySales.reduce((sum, s) => sum + s.totalKeuntungan, 0));
    }

    return { labels, revenueSeries, profitSeries };
  }, [activeSales, chartDays, language]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; qty: number; omzet: number }>();
    for (const s of activeSales) {
      for (const item of s.items) {
        const curr = map.get(item.productId) || {
          id: item.productId,
          name: item.productName,
          qty: 0,
          omzet: 0,
        };
        curr.qty += item.qty;
        curr.omzet += item.subtotal;
        map.set(item.productId, curr);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);
  }, [activeSales]);

  const recentSales = useMemo(() => data.sales.slice(0, 4), [data.sales]);

  const upcomingOrders = useMemo(
    () =>
      data.orders
        .filter((o) => o.status === 'menunggu' || o.status === 'diproses')
        .sort((a, b) => a.tenggatWaktu.localeCompare(b.tenggatWaktu))
        .slice(0, 4),
    [data.orders]
  );

  const hour = new Date().getHours();
  const greeting =
    hour < 11
      ? t('Selamat pagi', 'Good morning')
      : hour < 15
      ? t('Selamat siang', 'Good afternoon')
      : hour < 19
      ? t('Selamat sore', 'Good evening')
      : t('Selamat malam', 'Good evening');

  const todayFormatted = new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const isBrandNewWorkspace = data.products.length === 0 && data.sales.length === 0;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#0F3D2E] via-[#14532D] to-[#15803D] p-6 lg:p-8 text-white shadow-[0_8px_24px_rgba(15,61,46,0.16)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/85">
            <span>{todayFormatted}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-white">{data.profile.namaUsaha}</span>
            {data.profile.kategoriUsaha && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-white/85">{data.profile.kategoriUsaha}</span>
              </>
            )}
          </div>
          <h2 className="text-2xl lg:text-[26px] font-bold tracking-tight leading-snug">
            {greeting}, {data.profile.namaPemilik || t('Pemilik Usaha', 'Business Owner')}!
          </h2>
          <p className="text-sm text-white/85 leading-relaxed">
            {data.profile.taglineUsaha ||
              t(
                'Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.',
                'Manage Your Business Easier, Grow Faster.'
              )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenNewSale}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#0F3D2E] bg-white hover:bg-[#E8F8F0] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Tambah Penjualan', 'New Sale')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('produk')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D2E]/40 border border-white/25 hover:bg-[#0F3D2E]/60 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t('Kelola Produk', 'Manage Products')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('bantuan')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D2E]/40 border border-white/25 hover:bg-[#0F3D2E]/60 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Headset className="w-4 h-4 shrink-0" />
            <span>{t('Bantuan', 'Help')}</span>
          </button>
        </div>
      </section>

      {/* Onboarding Empty State Card */}
      {isBrandNewWorkspace && (
        <section className="bg-white border border-[#E6EBE8] rounded-2xl p-6 lg:p-8 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col md:flex-row items-center gap-6 lg:gap-8">
          {!imgError && (
            <img
              src="./assets/empty-business.png"
              alt={t('Ilustrasi pencatatan usaha UsahaKu', 'UsahaKu business illustration')}
              onError={() => setImgError(true)}
              className="w-40 h-40 lg:w-48 lg:h-48 object-contain shrink-0 rounded-2xl"
            />
          )}
          <div className="flex-1 text-center md:text-left space-y-2.5">
            <p className="text-xs font-semibold text-[#15803D]">
              {t('Mulai Pencatatan Usaha Anda', 'Start Recording Your Business')}
            </p>
            <h3 className="text-lg lg:text-xl font-bold text-[#182230] tracking-tight">
              {t(
                'Siap mencatat produk dan transaksi pertama Anda',
                'Ready to add your first product and sale'
              )}
            </h3>
            <p className="text-sm text-[#5D677B] max-w-2xl leading-relaxed">
              {t(
                'Semua data penjualan, stok barang, pelanggan, dan laporan arus kas tersimpan aman di cloud akun Google Anda dan dapat diakses kapan saja dari perangkat apa pun.',
                'All sales, inventory, customer records, and cashflow reports are safely stored in your Google account cloud and accessible from any device.'
              )}
            </p>
            <div className="pt-2 flex flex-wrap justify-center md:justify-start gap-2.5">
              <button
                type="button"
                onClick={() => setActivePage('produk')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{t('Tambah Produk Pertama', 'Add First Product')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePage('kalkulator')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#182230] bg-white border border-[#E6EBE8] hover:bg-[#F4F8F5] rounded-xl transition-colors whitespace-nowrap"
              >
                <span>{t('Buka Kalkulator Harga', 'Open Pricing Calculator')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4 KPI Cards */}
      <section
        aria-label={t('Ringkasan Metrik Usaha', 'Business Metrics Summary')}
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#5D677B]">
              {t('Total Penjualan', 'Total Sales')}
            </span>
            <span className="w-10 h-10 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums tracking-tight mt-3">
            {formatIDR(metrics.totalPenjualan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-2 pt-2.5 border-t border-[#F0F4F1]">
            {t('Dari', 'From')}{' '}
            <span className="font-mono tabular-nums font-semibold text-[#182230]">
              {activeSales.length}
            </span>{' '}
            {t('transaksi selesai', 'completed sales')}
          </p>
        </div>

        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#5D677B]">
              {t('Keuntungan Penjualan', 'Gross Profit')}
            </span>
            <span className="w-10 h-10 rounded-xl bg-[#DDF7EC] text-[#0E5A3C] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#16A36A] font-mono tabular-nums tracking-tight mt-3">
            {formatIDR(metrics.totalKeuntunganKotor)}
          </p>
          <p className="text-xs text-[#5D677B] mt-2 pt-2.5 border-t border-[#F0F4F1]">
            {t('Margin rata-rata', 'Average margin')}{' '}
            <span className="font-mono tabular-nums font-semibold text-[#182230]">
              {metrics.marginRataRata}%
            </span>
          </p>
        </div>

        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#5D677B]">
              {t('Pesanan & Agenda', 'Orders & Schedule')}
            </span>
            <span className="w-10 h-10 rounded-xl bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums tracking-tight mt-3">
            {metrics.totalOrders}
          </p>
          <p className="text-xs text-[#5D677B] mt-2 pt-2.5 border-t border-[#F0F4F1]">
            <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
              {metrics.pendingOrders}
            </span>{' '}
            {t('pesanan aktif / diproses', 'active / pending orders')}
          </p>
        </div>

        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all duration-200 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[#5D677B]">
              {t('Produk & Terjual', 'Products & Sold')}
            </span>
            <span className="w-10 h-10 rounded-xl bg-[#FEF5E7] text-[#D97706] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums tracking-tight mt-3">
            {metrics.jumlahProduk} {t('produk', 'items')}
          </p>
          <p className="text-xs mt-2 pt-2.5 border-t border-[#F0F4F1]">
            {lowStockProducts.length > 0 ? (
              <button
                type="button"
                onClick={() => setActivePage('produk')}
                className="text-[#B45309] hover:underline font-semibold"
              >
                {lowStockProducts.length} {t('produk stok menipis', 'low stock items')}
              </button>
            ) : (
              <span className="text-[#5D677B]">
                <span className="font-mono tabular-nums font-semibold text-[#182230]">
                  {metrics.totalUnitTerjual}
                </span>{' '}
                {t('unit terjual · Stok aman', 'units sold · Stock healthy')}
              </span>
            )}
          </p>
        </div>
      </section>

      {/* Main Chart (2/3) + Cashflow Summary (1/3) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EBE8]">
            <div>
              <h3 className="text-[16px] font-bold text-[#182230]">
                {t('Analitik Penjualan', 'Sales Analytics')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t(
                  'Pergerakan omzet dan laba kotor harian berdasarkan transaksi selesai',
                  'Daily revenue and gross profit trend from completed sales'
                )}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F4F8F5] border border-[#E6EBE8] rounded-xl self-start sm:self-auto">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setChartDays(days)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    chartDays === days
                      ? 'bg-white text-[#15803D] shadow-xs'
                      : 'text-[#5D677B] hover:text-[#182230]'
                  }`}
                >
                  {days} {t('Hari', 'Days')}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 flex-1">
            {activeSales.length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title={t('Belum ada grafik penjualan', 'No sales chart data yet')}
                description={t(
                  'Catat transaksi penjualan pertama Anda untuk melihat grafik perkembangan omzet harian.',
                  'Record your first sale to view the daily revenue trend chart.'
                )}
                actionLabel={t('Catat Penjualan', 'Record Sale')}
                onAction={onOpenNewSale}
              />
            ) : (
              <SalesTrendChart
                labels={chartSeries.labels}
                revenueSeries={chartSeries.revenueSeries}
                profitSeries={chartSeries.profitSeries}
              />
            )}
          </div>
        </div>

        {/* Ringkasan Arus Kas */}
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E6EBE8]">
            <div>
              <h3 className="text-[16px] font-bold text-[#182230]">
                {t('Ringkasan Arus Kas', 'Cashflow Summary')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t('Pemasukan vs Pengeluaran usaha', 'Business Income vs Expenses')}
              </p>
            </div>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>

          <div className="divide-y divide-[#E6EBE8]">
            <div className="py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <span className="text-xs font-semibold text-[#182230]">
                  {t('Total Pemasukan', 'Total Income')}
                </span>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-[#16A36A]">
                {formatIDR(metrics.totalPemasukan)}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </span>
                <span className="text-xs font-semibold text-[#182230]">
                  {t('Total Pengeluaran', 'Total Expenses')}
                </span>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-[#EF5350]">
                {formatIDR(metrics.totalPengeluaran)}
              </span>
            </div>

            <div className="pt-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5D677B]">
                {t('Saldo Arus Kas Bersih', 'Net Cashflow Balance')}
              </span>
              <span
                className={`text-lg font-bold font-mono tabular-nums ${
                  metrics.saldoBersih >= 0 ? 'text-[#182230]' : 'text-[#EF5350]'
                }`}
              >
                {formatIDR(metrics.saldoBersih)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('keuangan')}
            className="w-full py-2.5 px-4 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-xl transition-colors flex items-center justify-center gap-1.5"
          >
            <span>{t('Lihat Laporan Keuangan', 'View Finance Report')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom 3-Column Dropdown List Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <CollapsibleCard
          title={t('Produk Terlaris', 'Top Selling Products')}
          countLabel={`${topProducts.length} ${t('teratas', 'top')}`}
          icon={<TrendingUp className="w-4 h-4 text-[#15803D]" />}
          headerAction={
            <button
              type="button"
              onClick={() => setActivePage('laporan')}
              className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap"
            >
              {t('Analisis', 'Analytics')}
            </button>
          }
        >
          {topProducts.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-medium text-[#182230]">
                {t('Belum ada produk terjual', 'No products sold yet')}
              </p>
              <p className="text-xs text-[#5D677B] mt-1">
                {t(
                  'Catat penjualan untuk melihat produk paling diminati pelanggan.',
                  'Record sales to see your best-selling products.'
                )}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6EBE8]">
              {topProducts.map((tp, idx) => (
                <li key={tp.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#E8F8F0] text-[#15803D] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#182230] truncate">{tp.name}</p>
                      <p className="text-xs text-[#5D677B] font-mono tabular-nums">
                        {tp.qty} {t('unit terjual', 'units sold')}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-bold text-[#182230] shrink-0">
                    {formatIDR(tp.omzet)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>

        <CollapsibleCard
          title={t('Stok Menipis', 'Low Stock')}
          countLabel={
            lowStockProducts.length > 0
              ? `${lowStockProducts.length} ${t('produk', 'items')}`
              : t('Aman', 'Healthy')
          }
          tone={lowStockProducts.length > 0 ? 'warning' : 'success'}
          icon={
            <AlertTriangle
              className={`w-4 h-4 ${
                lowStockProducts.length > 0 ? 'text-[#D97706]' : 'text-[#15803D]'
              }`}
            />
          }
          headerAction={
            <button
              type="button"
              onClick={() => setActivePage('produk')}
              className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap"
            >
              {t('Kelola Stok', 'Manage Stock')}
            </button>
          }
        >
          {lowStockProducts.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-medium text-[#182230]">
                {data.products.length === 0
                  ? t('Belum ada produk tercatat', 'No products added yet')
                  : t('Semua stok aman', 'All stock levels healthy')}
              </p>
              <p className="text-xs text-[#5D677B] mt-1">
                {data.products.length === 0
                  ? t(
                      'Tambahkan produk pertama di menu Produk & Stok.',
                      'Add your first product in the Products & Stock menu.'
                    )
                  : t(
                      'Tidak ada produk di bawah batas minimum saat ini.',
                      'No products are below minimum stock right now.'
                    )}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6EBE8]">
              {lowStockProducts.slice(0, 4).map((prod) => (
                <li key={prod.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182230] truncate">{prod.nama}</p>
                    <p className="text-xs text-[#5D677B]">
                      {prod.kategori} · {t('Min', 'Min')} {prod.stokMinimum} {prod.satuan}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                      prod.stok <= 0 ? 'text-[#DC2626]' : 'text-[#B45309]'
                    }`}
                  >
                    {prod.stok} {prod.satuan}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>

        <CollapsibleCard
          title={t('Aktivitas & Pesanan', 'Activity & Orders')}
          countLabel={`${recentSales.length + upcomingOrders.length} ${t('terbaru', 'recent')}`}
          icon={<ShoppingBag className="w-4 h-4 text-[#15803D]" />}
          headerAction={
            <button
              type="button"
              onClick={() => setActivePage('penjualan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap"
            >
              <span>{t('Penjualan', 'Sales')}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          }
        >
          {recentSales.length === 0 && upcomingOrders.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm font-medium text-[#182230]">
                {t('Belum ada aktivitas terbaru', 'No recent activity')}
              </p>
              <button
                type="button"
                onClick={onOpenNewSale}
                className="mt-2.5 text-xs font-semibold text-[#15803D] hover:underline"
              >
                {t('+ Catat Transaksi Pertama', '+ Record First Sale')}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E6EBE8]">
              {recentSales.slice(0, 3).map((sale) => (
                <li key={sale.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182230] truncate">
                      {sale.customerName}
                    </p>
                    <p className="text-xs text-[#5D677B] truncate">
                      <span className="font-mono">{sale.nomorInvoice}</span> ·{' '}
                      {formatDateTimeID(sale.tanggal)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs font-mono tabular-nums font-bold ${
                        sale.status === 'dibatalkan'
                          ? 'text-[#5D677B] line-through'
                          : 'text-[#182230]'
                      }`}
                    >
                      {formatIDR(sale.totalHarga)}
                    </p>
                    <p
                      className={`text-[11px] font-semibold ${
                        sale.status === 'dibatalkan' ? 'text-[#EF5350]' : 'text-[#16A36A]'
                      }`}
                    >
                      {sale.status === 'dibatalkan'
                        ? t('Dibatalkan', 'Cancelled')
                        : t('Selesai', 'Completed')}
                    </p>
                  </div>
                </li>
              ))}
              {upcomingOrders.slice(0, 2).map((ord) => (
                <li key={ord.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182230] truncate">{ord.judul}</p>
                    <p className="text-xs text-[#5D677B] truncate">
                      {t('Agenda', 'Schedule')} · {t('Tenggat', 'Due')} {formatDateID(ord.tenggatWaktu)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('pesanan')}
                    className="text-xs font-semibold text-[#15803D] hover:underline shrink-0"
                  >
                    {ord.status === 'diproses'
                      ? t('Diproses', 'In Progress')
                      : t('Menunggu', 'Pending')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CollapsibleCard>
      </div>

      {/* Rekomendasi & Insight Usaha */}
      {insights.length > 0 && (
        <CollapsibleCard
          title={t('Rekomendasi & Insight Usaha', 'Business Recommendations & Insights')}
          subtitle={t('Ringkasan otomatis dari data usaha Anda', 'Automated summary from your business data')}
          countLabel={`${insights.length} ${t('insight', 'insights')}`}
          defaultOpen={false}
          icon={<Lightbulb className="w-4 h-4 text-[#15803D]" />}
        >
          <ul className="divide-y divide-[#E6EBE8]">
            {insights.slice(0, 5).map((ins) => (
              <li
                key={ins.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        ins.prioritas === 'tinggi'
                          ? 'text-[#DC2626]'
                          : ins.prioritas === 'sedang'
                          ? 'text-[#B45309]'
                          : 'text-[#15803D]'
                      }`}
                    >
                      {ins.kategori}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-bold text-[#182230]">{ins.judul}</span>
                  </div>
                  <p className="text-xs text-[#5D677B] leading-relaxed">{ins.ringkasan}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage(ins.targetPage)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:text-[#166534] whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <span>{ins.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </CollapsibleCard>
      )}
    </div>
  );
};
