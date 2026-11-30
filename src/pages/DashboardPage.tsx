import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Lightbulb,
  Package,
  Plus,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { SalesTrendChart } from '../components/charts/BusinessCharts';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDateID, formatDateTimeID, formatIDR, toISODateLocal } from '../utils/formatters';

interface DashboardPageProps {
  onOpenNewSale: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onOpenNewSale }) => {
  const { data, insights, lowStockProducts, setActivePage } = useStore();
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
      const label = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
      }).format(d);

      const daySales = activeSales.filter((s) => s.tanggal.slice(0, 10) === iso);
      labels.push(label);
      revenueSeries.push(daySales.reduce((sum, s) => sum + s.totalHarga, 0));
      profitSeries.push(daySales.reduce((sum, s) => sum + s.totalKeuntungan, 0));
    }

    return { labels, revenueSeries, profitSeries };
  }, [activeSales, chartDays]);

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
      ? 'Selamat pagi'
      : hour < 15
      ? 'Selamat siang'
      : hour < 19
      ? 'Selamat sore'
      : 'Selamat malam';

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const isBrandNewWorkspace = data.products.length === 0 && data.sales.length === 0;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-[18px] bg-gradient-to-r from-[#0F3D2E] via-[#14532D] to-[#15803D] p-6 lg:p-8 text-white shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/85">
            <span>{todayFormatted}</span>
            <span>•</span>
            <span className="px-2.5 py-0.5 rounded-[8px] bg-white/15 font-semibold text-white">
              {data.profile.namaUsaha}
            </span>
            {data.profile.kategoriUsaha && (
              <span className="px-2 py-0.5 rounded-[8px] bg-white/10 text-white/90">
                {data.profile.kategoriUsaha}
              </span>
            )}
          </div>
          <h2 className="text-2xl lg:text-[26px] font-bold tracking-tight leading-snug">
            {greeting}, {data.profile.namaPemilik || 'Pemilik Usaha'}!
          </h2>
          <p className="text-sm text-white/85 leading-relaxed">
            {data.profile.taglineUsaha || 'Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenNewSale}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#0F3D2E] bg-white hover:bg-[#E8F8F0] rounded-[10px] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Penjualan</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('produk')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F3D2E]/40 border border-white/25 hover:bg-[#0F3D2E]/60 rounded-[10px] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Kelola Produk</span>
          </button>
        </div>
      </section>

      {/* Onboarding Empty State Card (when no products & no sales yet) */}
      {isBrandNewWorkspace && (
        <section className="bg-[#FAF9F6] border border-[#E8EBF2] rounded-[18px] p-6 lg:p-8 flex flex-col md:flex-row items-center gap-6 lg:gap-8">
          {!imgError && (
            <img
              src="./assets/empty-business.png"
              alt="Ilustrasi pencatatan usaha UsahaKu"
              onError={() => setImgError(true)}
              className="w-40 h-40 lg:w-48 lg:h-48 object-contain shrink-0 rounded-[14px]"
            />
          )}
          <div className="flex-1 text-center md:text-left space-y-2.5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-[8px] bg-[#DDF7EC] text-[#0E5A3C] text-xs font-semibold">
              Mulai Pencatatan Usaha Anda
            </span>
            <h3 className="text-lg lg:text-xl font-bold text-[#182230]">
              Siap mencatat produk dan transaksi pertama Anda
            </h3>
            <p className="text-sm text-[#5D677B] max-w-2xl leading-relaxed">
              Semua data penjualan, stok barang, pelanggan, dan laporan arus kas tersimpan aman di cloud akun Google Anda dan dapat diakses kapan saja dari perangkat apa pun.
            </p>
            <div className="pt-2 flex flex-wrap justify-center md:justify-start gap-2.5">
              <button
                type="button"
                onClick={() => setActivePage('produk')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-[10px] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk Pertama</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePage('kalkulator')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#182230] bg-white border border-[#E8EBF2] hover:bg-[#F2F4FA] rounded-[10px] transition-colors whitespace-nowrap"
              >
                <span>Buka Kalkulator Harga</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 4 KPI Cards */}
      <section
        aria-label="Ringkasan Metrik Usaha"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5D677B]">Total Penjualan</span>
            <span className="w-10 h-10 rounded-[10px] bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums mt-3">
            {formatIDR(metrics.totalPenjualan)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5">
            Dari{' '}
            <span className="font-mono tabular-nums font-semibold text-[#182230]">
              {activeSales.length}
            </span>{' '}
            transaksi selesai
          </p>
        </div>

        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5D677B]">Keuntungan Penjualan</span>
            <span className="w-10 h-10 rounded-[10px] bg-[#DDF7EC] text-[#0E5A3C] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#16A36A] font-mono tabular-nums mt-3">
            {formatIDR(metrics.totalKeuntunganKotor)}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5">
            Margin rata-rata{' '}
            <span className="font-mono tabular-nums font-semibold text-[#182230]">
              {metrics.marginRataRata}%
            </span>
          </p>
        </div>

        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5D677B]">Pesanan &amp; Agenda</span>
            <span className="w-10 h-10 rounded-[10px] bg-[#E6F4F1] text-[#0F766E] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums mt-3">
            {metrics.totalOrders}
          </p>
          <p className="text-xs text-[#5D677B] mt-1.5">
            <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
              {metrics.pendingOrders}
            </span>{' '}
            pesanan aktif / diproses
          </p>
        </div>

        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5D677B]">Produk &amp; Terjual</span>
            <span className="w-10 h-10 rounded-[10px] bg-[#FEF5E7] text-[#F5A623] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </span>
          </div>
          <p className="text-2xl font-bold text-[#182230] font-mono tabular-nums mt-3">
            {metrics.jumlahProduk} produk
          </p>
          <p className="text-xs mt-1.5">
            {lowStockProducts.length > 0 ? (
              <button
                type="button"
                onClick={() => setActivePage('produk')}
                className="text-[#B45309] hover:underline font-semibold"
              >
                {lowStockProducts.length} produk stok menipis
              </button>
            ) : (
              <span className="text-[#5D677B]">
                <span className="font-mono tabular-nums font-semibold text-[#182230]">
                  {metrics.totalUnitTerjual}
                </span>{' '}
                unit terjual · Stok aman
              </span>
            )}
          </p>
        </div>
      </section>

      {/* Main Chart (2/3) + Cashflow Summary (1/3) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)] flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8EBF2]">
            <div>
              <h3 className="text-[16px] font-bold text-[#182230]">Analitik Penjualan</h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                Pergerakan omzet dan laba kotor harian berdasarkan transaksi selesai
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start sm:self-auto">
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setChartDays(days)}
                  className={`px-3 py-1 text-xs font-semibold rounded-[8px] transition-colors whitespace-nowrap shrink-0 ${
                    chartDays === days
                      ? 'bg-white text-[#15803D] shadow-xs'
                      : 'text-[#5D677B] hover:text-[#182230]'
                  }`}
                >
                  {days} Hari
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 flex-1">
            {activeSales.length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="Belum ada grafik penjualan"
                description="Catat transaksi penjualan pertama Anda untuk melihat grafik perkembangan omzet harian."
                actionLabel="Catat Penjualan"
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
        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)] flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[16px] font-bold text-[#182230]">Ringkasan Arus Kas</h3>
              <p className="text-xs text-[#5D677B] mt-0.5">Pemasukan vs Pengeluaran usaha</p>
            </div>
            <span className="w-9 h-9 rounded-[10px] bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-[12px] bg-[#E8F8F0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-[8px] bg-white text-[#16A36A] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </span>
                <span className="text-xs font-semibold text-[#0E5A3C]">Total Pemasukan</span>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-[#16A36A]">
                {formatIDR(metrics.totalPemasukan)}
              </span>
            </div>

            <div className="p-3.5 rounded-[12px] bg-[#FDECEC] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-[8px] bg-white text-[#EF5350] flex items-center justify-center shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </span>
                <span className="text-xs font-semibold text-[#991B1B]">Total Pengeluaran</span>
              </div>
              <span className="text-sm font-bold font-mono tabular-nums text-[#EF5350]">
                {formatIDR(metrics.totalPengeluaran)}
              </span>
            </div>

            <div className="pt-2 border-t border-[#E8EBF2] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5D677B]">Saldo Arus Kas Bersih</span>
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
            className="w-full py-2.5 px-4 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-[10px] transition-colors flex items-center justify-center gap-1.5"
          >
            <span>Lihat Laporan Keuangan</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom 3-Column Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Produk Terlaris */}
        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E8EBF2]">
            <h3 className="text-[15px] font-bold text-[#182230]">Produk Terlaris</h3>
            <button
              type="button"
              onClick={() => setActivePage('laporan')}
              className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0"
            >
              Analisis Lengkap
            </button>
          </div>

          {topProducts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#182230]">Belum ada produk terjual</p>
              <p className="text-xs text-[#5D677B] mt-1">
                Catat penjualan untuk melihat produk paling diminati pelanggan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E8EBF2] mt-1">
              {topProducts.map((tp, idx) => (
                <li key={tp.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-[6px] bg-[#E8F8F0] text-[#15803D] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#182230] truncate">{tp.name}</p>
                      <p className="text-xs text-[#5D677B] font-mono tabular-nums">
                        {tp.qty} unit terjual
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
        </div>

        {/* Peringatan Stok Menipis */}
        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E8EBF2]">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F5A623]" />
              <h3 className="text-[15px] font-bold text-[#182230]">Stok Menipis</h3>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('produk')}
              className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0"
            >
              Kelola Stok
            </button>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#182230]">
                {data.products.length === 0
                  ? 'Belum ada produk tercatat'
                  : 'Semua stok aman'}
              </p>
              <p className="text-xs text-[#5D677B] mt-1">
                {data.products.length === 0
                  ? 'Tambahkan produk pertama di menu Produk & Stok.'
                  : 'Tidak ada produk di bawah batas minimum saat ini.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E8EBF2] mt-1">
              {lowStockProducts.slice(0, 4).map((prod) => (
                <li key={prod.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182230] truncate">{prod.nama}</p>
                    <p className="text-xs text-[#5D677B]">
                      {prod.kategori} · Batas min {prod.stokMinimum} {prod.satuan}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-[6px] text-xs font-mono tabular-nums font-bold ${
                        prod.stok <= 0
                          ? 'bg-[#FDECEC] text-[#EF5350]'
                          : 'bg-[#FEF5E7] text-[#B45309]'
                      }`}
                    >
                      {prod.stok} {prod.satuan}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Transaksi Terbaru & Agenda */}
        <div className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E8EBF2]">
            <h3 className="text-[15px] font-bold text-[#182230]">Aktivitas &amp; Pesanan</h3>
            <button
              type="button"
              onClick={() => setActivePage('penjualan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Penjualan</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentSales.length === 0 && upcomingOrders.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#182230]">Belum ada aktivitas terbaru</p>
              <button
                type="button"
                onClick={onOpenNewSale}
                className="mt-2.5 text-xs font-semibold text-[#15803D] hover:underline"
              >
                + Catat Transaksi Pertama
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E8EBF2] mt-1">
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
                      {sale.status === 'dibatalkan' ? 'Dibatalkan' : 'Selesai'}
                    </p>
                  </div>
                </li>
              ))}
              {upcomingOrders.slice(0, 2).map((ord) => (
                <li key={ord.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#182230] truncate">{ord.judul}</p>
                    <p className="text-xs text-[#5D677B] truncate">
                      Agenda · Tenggat {formatDateID(ord.tenggatWaktu)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActivePage('pesanan')}
                    className="px-2 py-0.5 rounded-[6px] text-[11px] font-semibold bg-[#E8F8F0] text-[#15803D] shrink-0"
                  >
                    {ord.status === 'diproses' ? 'Diproses' : 'Menunggu'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Business Insights Strip */}
      {insights.length > 0 && (
        <section className="bg-white border border-[#E8EBF2] rounded-[14px] p-5 shadow-[0_1px_2px_rgba(24,34,48,0.04)]">
          <div className="flex items-center justify-between pb-3.5 border-b border-[#E8EBF2]">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-[10px] bg-[#E8F8F0] text-[#15803D] flex items-center justify-center">
                <Lightbulb className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-[15px] font-bold text-[#182230]">Rekomendasi &amp; Insight Usaha</h3>
                <p className="text-xs text-[#5D677B]">Ringkasan otomatis dari data usaha Anda</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 pt-4">
            {insights.slice(0, 4).map((ins) => (
              <div
                key={ins.id}
                className="p-3.5 rounded-[12px] bg-[#F7F8FC] border border-[#E8EBF2] flex flex-col justify-between gap-2"
              >
                <div>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-[6px] text-[11px] font-bold ${
                      ins.prioritas === 'tinggi'
                        ? 'bg-[#FDECEC] text-[#EF5350]'
                        : ins.prioritas === 'sedang'
                        ? 'bg-[#FEF5E7] text-[#B45309]'
                        : 'bg-[#E8F8F0] text-[#16A36A]'
                    }`}
                  >
                    {ins.kategori}
                  </span>
                  <p className="text-xs font-bold text-[#182230] mt-2">{ins.judul}</p>
                  <p className="text-[11px] text-[#5D677B] mt-1 leading-relaxed">
                    {ins.ringkasan}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage(ins.targetPage)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:text-[#166534] pt-1"
                >
                  <span>{ins.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
