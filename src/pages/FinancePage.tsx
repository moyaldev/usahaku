import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Calculator,
  Clock,
  Edit2,
  FileSpreadsheet,
  Info,
  Landmark,
  Percent,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { FinanceEntry, FinanceType } from '../types/business';
import { formatDateID, formatIDR, toISODateLocal } from '../utils/formatters';
import { exportToSpreadsheet } from '../utils/spreadsheet';
import { CashflowBarChart } from '../components/charts/BusinessCharts';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { usePreferences } from '../context/PreferencesContext';

const INCOME_CATEGORIES = [
  'Penjualan Produk',
  'Pendapatan Di Luar Usaha',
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
  'Komisi & Biaya Marketplace',
  'Gaji / Upah',
  'Sewa Tempat',
  'Beban Penyusutan Aset',
  'Administrasi Bank & Bunga',
  'Retur Penjualan',
  'Diskon & Potongan Penjualan',
  'Pajak Penghasilan (PPh)',
  'Beban Di Luar Usaha',
  'Pengeluaran Lainnya',
];

const SELLING_EXPENSE_SET = new Set([
  'Promosi & Iklan',
  'Kemasan & Perlengkapan',
  'Transportasi & Ongkir',
  'Komisi & Biaya Marketplace',
]);

const ADMIN_EXPENSE_SET = new Set([
  'Gaji / Upah',
  'Operasional & Listrik',
  'Sewa Tempat',
  'Pengeluaran Lainnya',
]);

const NON_OPERATING_EXPENSE_SET = new Set([
  'Administrasi Bank & Bunga',
  'Beban Di Luar Usaha',
]);

const CONTRA_REVENUE_SET = new Set([
  'Retur Penjualan',
  'Diskon & Potongan Penjualan',
]);

type ProfitLossMode = 'sederhana' | 'kompleks';
type TaxMode = 'tercatat' | 'umkm' | 'custom';

export const FinancePage: React.FC = () => {
  const { data, addFinanceEntry, updateFinanceEntry, deleteFinanceEntry, notify } = useStore();
  const { t, language } = usePreferences();

  const [period, setPeriod] = useState<'7hari' | '30hari' | 'semua'>('30hari');
  const [typeFilter, setTypeFilter] = useState<'semua' | FinanceType>('semua');
  const [profitLossMode, setProfitLossMode] = useState<ProfitLossMode>('sederhana');
  const [taxMode, setTaxMode] = useState<TaxMode>('tercatat');
  const [customTaxPct, setCustomTaxPct] = useState('');
  const [manualDepreciation, setManualDepreciation] = useState('');

  // Parameter Neraca, Utang & Tutup Buku untuk 5 Pilar Indikator Keuangan (placeholder "0")
  const [initialEquityInput, setInitialEquityInput] = useState('');
  const [fixedAssetsInput, setFixedAssetsInput] = useState('');
  const [shortTermDebtInput, setShortTermDebtInput] = useState('');
  const [longTermDebtInput, setLongTermDebtInput] = useState('');
  const [monthlyDebtInstallment, setMonthlyDebtInstallment] = useState('');
  const [daysToCloseInput, setDaysToCloseInput] = useState('');
  const [closingAdjustmentsInput, setClosingAdjustmentsInput] = useState('');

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

  const cutoffDateStr = useMemo(() => {
    const now = new Date();
    const cutoff = new Date();
    if (period === '7hari') cutoff.setDate(now.getDate() - 6);
    if (period === '30hari') cutoff.setDate(now.getDate() - 29);
    return toISODateLocal(cutoff);
  }, [period]);

  const periodDaysCount = useMemo(() => {
    if (period === '7hari') return 7;
    if (period === '30hari') return 30;
    const dates = data.finance
      .map((f) => f.tanggal)
      .concat(data.sales.map((s) => s.tanggal.slice(0, 10)))
      .filter(Boolean)
      .sort();
    if (dates.length === 0) return 30;
    const startMs = new Date(`${dates[0]}T00:00:00`).getTime();
    const endMs = Date.now();
    const diffDays = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)));
    return diffDays;
  }, [data.finance, data.sales, period]);

  const periodFinanceEntries = useMemo(() => {
    return data.finance
      .filter((f) => period === 'semua' || f.tanggal >= cutoffDateStr)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [cutoffDateStr, data.finance, period]);

  const filteredEntries = useMemo(() => {
    if (typeFilter === 'semua') return periodFinanceEntries;
    return periodFinanceEntries.filter((f) => f.tipe === typeFilter);
  }, [periodFinanceEntries, typeFilter]);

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

  // Laporan Laba Rugi Sederhana
  const simpleProfitLoss = useMemo(() => {
    const salesInPeriod = data.sales.filter(
      (s) => s.status === 'selesai' && (period === 'semua' || s.tanggal.slice(0, 10) >= cutoffDateStr)
    );
    const manualSalesIncome = periodFinanceEntries
      .filter((f) => f.tipe === 'pemasukan' && f.kategori === 'Penjualan Produk' && !f.referensiId)
      .reduce((sum, f) => sum + f.jumlah, 0);

    const pendapatanUsaha = salesInPeriod.reduce((sum, s) => sum + s.totalHarga, 0) + manualSalesIncome;
    const hpp = salesInPeriod.reduce((sum, s) => sum + s.totalModal, 0);
    const labaKotor = pendapatanUsaha - hpp;
    const bebanOperasional = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori !== 'Pembelian Stok')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const labaBersih = labaKotor - bebanOperasional;

    return { pendapatanUsaha, hpp, labaKotor, bebanOperasional, labaBersih };
  }, [cutoffDateStr, data.sales, period, periodFinanceEntries]);

  // Laporan Laba Rugi Kompleks (Standar Akuntansi Multi-Step / SAK EMKM)
  const complexProfitLoss = useMemo(() => {
    const salesCompleted = data.sales.filter(
      (s) => s.status === 'selesai' && (period === 'semua' || s.tanggal.slice(0, 10) >= cutoffDateStr)
    );
    const salesCancelled = data.sales.filter(
      (s) => s.status === 'dibatalkan' && (period === 'semua' || s.tanggal.slice(0, 10) >= cutoffDateStr)
    );
    const purchasesInPeriod = data.purchases.filter(
      (p) => period === 'semua' || p.tanggal.slice(0, 10) >= cutoffDateStr
    );

    // 1. Pendapatan Usaha (Gross -> Net)
    const penjualanPOS = salesCompleted.reduce((s, x) => s + x.totalHarga, 0);
    const penjualanManual = periodFinanceEntries
      .filter((f) => f.tipe === 'pemasukan' && f.kategori === 'Penjualan Produk' && !f.referensiId)
      .reduce((s, f) => s + f.jumlah, 0);
    const pembatalanPOS = salesCancelled.reduce((s, x) => s + x.totalHarga, 0);
    const returManual = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Retur Penjualan')
      .reduce((s, f) => s + f.jumlah, 0);
    const diskonManual = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Diskon & Potongan Penjualan')
      .reduce((s, f) => s + f.jumlah, 0);

    const penjualanBruto = penjualanPOS + penjualanManual + pembatalanPOS;
    const returDanPembatalan = pembatalanPOS + returManual;
    const potonganPenjualan = diskonManual;
    const penjualanNeto = penjualanBruto - returDanPembatalan - potonganPenjualan;

    // 2. Harga Pokok Penjualan (COGS Schedule)
    const persediaanAkhir = data.products.reduce(
      (s, p) => s + Math.max(0, p.stok) * Math.max(0, p.hargaModal),
      0
    );
    const pembelianPO = purchasesInPeriod.reduce((s, p) => s + p.totalBiaya, 0);
    const pembelianManual = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Pembelian Stok' && !f.referensiId)
      .reduce((s, f) => s + f.jumlah, 0);
    const pembelianBersih = pembelianPO + pembelianManual;
    const hppTerjual = salesCompleted.reduce((s, x) => s + x.totalModal, 0);
    const persediaanAwalEst = Math.max(0, persediaanAkhir + hppTerjual - pembelianBersih);
    const barangTersediaDijual = persediaanAwalEst + pembelianBersih;
    const penyesuaianPersediaan = hppTerjual - (barangTersediaDijual - persediaanAkhir);

    const labaKotor = penjualanNeto - hppTerjual;
    const grossMarginPct = penjualanNeto > 0 ? (labaKotor / penjualanNeto) * 100 : 0;

    // 3. Beban Operasional Terklasifikasi
    const sellingMap = new Map<string, number>();
    const adminMap = new Map<string, number>();
    let penyusutanTercatat = 0;

    periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran')
      .forEach((f) => {
        if (
          f.kategori === 'Pembelian Stok' ||
          CONTRA_REVENUE_SET.has(f.kategori) ||
          NON_OPERATING_EXPENSE_SET.has(f.kategori) ||
          f.kategori === 'Pajak Penghasilan (PPh)'
        ) {
          return;
        }
        if (f.kategori === 'Beban Penyusutan Aset') {
          penyusutanTercatat += f.jumlah;
          return;
        }
        if (SELLING_EXPENSE_SET.has(f.kategori)) {
          sellingMap.set(f.kategori, (sellingMap.get(f.kategori) || 0) + f.jumlah);
          return;
        }
        if (ADMIN_EXPENSE_SET.has(f.kategori) || f.kategori) {
          adminMap.set(f.kategori, (adminMap.get(f.kategori) || 0) + f.jumlah);
        }
      });

    const sellingBreakdown = Array.from(sellingMap.entries()).map(([label, amount]) => ({
      label,
      amount,
    }));
    const adminBreakdown = Array.from(adminMap.entries()).map(([label, amount]) => ({
      label,
      amount,
    }));

    const totalBebanPenjualan = sellingBreakdown.reduce((s, x) => s + x.amount, 0);
    const totalBebanAdministrasi = adminBreakdown.reduce((s, x) => s + x.amount, 0);
    const penyusutanSimulasi = Math.max(0, Number(manualDepreciation) || 0);
    const totalBebanPenyusutan = penyusutanTercatat + penyusutanSimulasi;
    const totalBebanOperasional =
      totalBebanPenjualan + totalBebanAdministrasi + totalBebanPenyusutan;

    const labaUsaha = labaKotor - totalBebanOperasional;
    const operatingMarginPct = penjualanNeto > 0 ? (labaUsaha / penjualanNeto) * 100 : 0;

    // 4. Pendapatan & Beban Di Luar Usaha (Non-Operating)
    const pendapatanLuarUsaha = periodFinanceEntries
      .filter(
        (f) =>
          f.tipe === 'pemasukan' &&
          (f.kategori === 'Pendapatan Di Luar Usaha' || f.kategori === 'Pemasukan Lainnya')
      )
      .reduce((s, f) => s + f.jumlah, 0);

    const bebanBungaBank = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Administrasi Bank & Bunga')
      .reduce((s, f) => s + f.jumlah, 0);
    const bebanLuarUsahaLain = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Beban Di Luar Usaha')
      .reduce((s, f) => s + f.jumlah, 0);
    const totalNonOperasionalNet = pendapatanLuarUsaha - bebanBungaBank - bebanLuarUsahaLain;

    // Pos Neraca/Ekuitas yang tercatat di arus kas (bukan pendapatan Laba Rugi)
    const tambahanModalEkuitas = periodFinanceEntries
      .filter((f) => f.tipe === 'pemasukan' && f.kategori === 'Tambahan Modal')
      .reduce((s, f) => s + f.jumlah, 0);
    const pelunasanPiutangKas = periodFinanceEntries
      .filter((f) => f.tipe === 'pemasukan' && f.kategori === 'Pelunasan Piutang')
      .reduce((s, f) => s + f.jumlah, 0);

    // 5. EBT, Pajak & EAT
    const labaSebelumPajak = labaUsaha + totalNonOperasionalNet;
    const pajakTercatat = periodFinanceEntries
      .filter((f) => f.tipe === 'pengeluaran' && f.kategori === 'Pajak Penghasilan (PPh)')
      .reduce((s, f) => s + f.jumlah, 0);

    let estimasiPajak = 0;
    if (taxMode === 'umkm') {
      estimasiPajak = Math.round(Math.max(0, penjualanNeto) * 0.005);
    } else if (taxMode === 'custom') {
      const rate = Math.min(100, Math.max(0, Number(customTaxPct) || 0));
      estimasiPajak = Math.round(Math.max(0, labaSebelumPajak) * (rate / 100));
    }

    const totalPajak = pajakTercatat + estimasiPajak;
    const labaBersihSetelahPajak = labaSebelumPajak - totalPajak;
    const netMarginPct = penjualanNeto > 0 ? (labaBersihSetelahPajak / penjualanNeto) * 100 : 0;

    return {
      penjualanPOS,
      penjualanManual,
      penjualanBruto,
      returDanPembatalan,
      potonganPenjualan,
      penjualanNeto,
      persediaanAwalEst,
      pembelianBersih,
      barangTersediaDijual,
      persediaanAkhir,
      penyesuaianPersediaan,
      hppTerjual,
      labaKotor,
      grossMarginPct,
      sellingBreakdown,
      adminBreakdown,
      totalBebanPenjualan,
      totalBebanAdministrasi,
      penyusutanTercatat,
      penyusutanSimulasi,
      totalBebanPenyusutan,
      totalBebanOperasional,
      labaUsaha,
      operatingMarginPct,
      pendapatanLuarUsaha,
      bebanBungaBank,
      bebanLuarUsahaLain,
      totalNonOperasionalNet,
      tambahanModalEkuitas,
      pelunasanPiutangKas,
      labaSebelumPajak,
      pajakTercatat,
      estimasiPajak,
      totalPajak,
      labaBersihSetelahPajak,
      netMarginPct,
      cancelledOrdersCount: salesCancelled.length,
    };
  }, [
    customTaxPct,
    cutoffDateStr,
    data.products,
    data.purchases,
    data.sales,
    manualDepreciation,
    period,
    periodFinanceEntries,
    taxMode,
  ]);

  // 5 Pilar Indikator Kinerja Keuangan Lengkap
  const financialIndicators = useMemo(() => {
    const kasTersedia = data.finance.reduce(
      (sum, f) => (f.tipe === 'pemasukan' ? sum + f.jumlah : sum - f.jumlah),
      0
    );
    const piutangUsaha = data.customers.reduce((sum, c) => sum + Math.max(0, c.totalUtang), 0);
    const jumlahPelangganBerutang = data.customers.filter((c) => c.totalUtang > 0).length;
    const nilaiPersediaan = complexProfitLoss.persediaanAkhir;

    const modalAwalManual = Math.max(0, Number(initialEquityInput) || 0);
    const modalDisetorTercatat = data.finance
      .filter((f) => f.tipe === 'pemasukan' && f.kategori === 'Tambahan Modal')
      .reduce((sum, f) => sum + f.jumlah, 0);
    const asetTetap = Math.max(0, Number(fixedAssetsInput) || 0);
    const kewajibanLancar = Math.max(0, Number(shortTermDebtInput) || 0);
    const utangJangkaPanjang = Math.max(0, Number(longTermDebtInput) || 0);
    const totalUtang = kewajibanLancar + utangJangkaPanjang;
    const cicilanUtang =
      Math.max(0, Number(monthlyDebtInstallment) || 0) + complexProfitLoss.bebanBungaBank;

    // Aset & Modal Kerja
    const asetLancar = kasTersedia + piutangUsaha + nilaiPersediaan;
    const asetCepat = kasTersedia + piutangUsaha;
    const totalAset = asetLancar + asetTetap;
    const modalKerja = asetLancar - kewajibanLancar;

    const currentRatio = kewajibanLancar > 0 ? asetLancar / kewajibanLancar : null;
    const quickRatio = kewajibanLancar > 0 ? asetCepat / kewajibanLancar : null;

    // Ekuitas Pemilik = Modal Awal Manual + Tambahan Modal Tercatat + Laba Periode
    const totalEkuitas =
      modalAwalManual + modalDisetorTercatat + complexProfitLoss.labaBersihSetelahPajak;

    // 1. Profitabilitas
    const roePct =
      totalEkuitas > 0 ? (complexProfitLoss.labaBersihSetelahPajak / totalEkuitas) * 100 : null;
    const roaPct =
      totalAset > 0 ? (complexProfitLoss.labaBersihSetelahPajak / totalAset) * 100 : null;

    // 3. Arus Kas Operasional & Peramalan
    const ocfIn = periodFinanceEntries
      .filter((f) => f.tipe === 'pemasukan' && f.kategori !== 'Tambahan Modal')
      .reduce((s, f) => s + f.jumlah, 0);
    const ocfOut = periodFinanceEntries
      .filter(
        (f) =>
          f.tipe === 'pengeluaran' &&
          f.kategori !== 'Beban Penyusutan Aset' &&
          f.kategori !== 'Beban Di Luar Usaha'
      )
      .reduce((s, f) => s + f.jumlah, 0);
    const arusKasOperasional = ocfIn - ocfOut;

    const avgOcfHarian = arusKasOperasional / Math.max(1, periodDaysCount);
    const pipelinePesananAktif = data.orders
      .filter((o) => o.tipe === 'pesanan' && (o.status === 'menunggu' || o.status === 'diproses'))
      .reduce((s, o) => s + Math.max(0, o.estimasiNilai), 0);

    const estimasiMasuk30Hari =
      Math.round((ocfIn / Math.max(1, periodDaysCount)) * 30) + pipelinePesananAktif;
    const estimasiKeluar30Hari =
      Math.round((ocfOut / Math.max(1, periodDaysCount)) * 30) +
      Math.max(0, Number(monthlyDebtInstallment) || 0);
    const proyeksiNet30Hari = estimasiMasuk30Hari - estimasiKeluar30Hari;
    const proyeksiSaldoKas30Hari = kasTersedia + proyeksiNet30Hari;
    const proyeksiSaldoKas90Hari = kasTersedia + Math.round(avgOcfHarian * 90) + pipelinePesananAktif;

    // 4. Solvabilitas & Leverage
    const debtToEquityRatio = totalEkuitas > 0 ? totalUtang / totalEkuitas : null;
    const debtToAssetsPct = totalAset > 0 ? (totalUtang / totalAset) * 100 : null;
    const debtServiceToRevenuePct =
      complexProfitLoss.penjualanNeto > 0
        ? (cicilanUtang / complexProfitLoss.penjualanNeto) * 100
        : null;

    // 5. Efisiensi & Kinerja Proses Keuangan
    const dsoDays =
      complexProfitLoss.penjualanNeto > 0
        ? Math.round((piutangUsaha / complexProfitLoss.penjualanNeto) * periodDaysCount)
        : 0;
    const opnameInPeriod = data.stockHistory.filter(
      (h) => h.tipe === 'penyesuaian' && (period === 'semua' || h.tanggal.slice(0, 10) >= cutoffDateStr)
    ).length;
    const autoCorrections = complexProfitLoss.cancelledOrdersCount + opnameInPeriod;
    const manualCorrections = Math.max(0, Math.floor(Number(closingAdjustmentsInput) || 0));
    const totalJurnalKoreksi = autoCorrections + manualCorrections;
    const totalTransaksiPeriode =
      periodFinanceEntries.length +
      data.sales.filter((s) => period === 'semua' || s.tanggal.slice(0, 10) >= cutoffDateStr).length;
    const akurasiTutupBukuPct =
      totalTransaksiPeriode > 0
        ? Math.max(
            0,
            Number((((totalTransaksiPeriode - totalJurnalKoreksi) / totalTransaksiPeriode) * 100).toFixed(1))
          )
        : 100;
    const hariTutupBuku = daysToCloseInput.trim() === '' ? null : Math.max(0, Number(daysToCloseInput) || 0);

    return {
      kasTersedia,
      piutangUsaha,
      jumlahPelangganBerutang,
      nilaiPersediaan,
      asetTetap,
      asetLancar,
      asetCepat,
      totalAset,
      kewajibanLancar,
      utangJangkaPanjang,
      totalUtang,
      modalKerja,
      currentRatio,
      quickRatio,
      totalEkuitas,
      roePct,
      roaPct,
      ocfIn,
      ocfOut,
      arusKasOperasional,
      avgOcfHarian,
      pipelinePesananAktif,
      estimasiMasuk30Hari,
      estimasiKeluar30Hari,
      proyeksiNet30Hari,
      proyeksiSaldoKas30Hari,
      proyeksiSaldoKas90Hari,
      debtToEquityRatio,
      debtToAssetsPct,
      debtServiceToRevenuePct,
      cicilanUtang,
      dsoDays,
      autoCorrections,
      manualCorrections,
      totalJurnalKoreksi,
      akurasiTutupBukuPct,
      hariTutupBuku,
    };
  }, [
    closingAdjustmentsInput,
    complexProfitLoss.bebanBungaBank,
    complexProfitLoss.cancelledOrdersCount,
    complexProfitLoss.labaBersihSetelahPajak,
    complexProfitLoss.penjualanNeto,
    complexProfitLoss.persediaanAkhir,
    cutoffDateStr,
    data.customers,
    data.finance,
    data.orders,
    data.sales,
    data.stockHistory,
    daysToCloseInput,
    fixedAssetsInput,
    initialEquityInput,
    longTermDebtInput,
    monthlyDebtInstallment,
    period,
    periodDaysCount,
    periodFinanceEntries,
    shortTermDebtInput,
  ]);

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
        new Intl.DateTimeFormat(language === 'en' ? 'en-US' : 'id-ID', {
          day: '2-digit',
          month: 'short',
        }).format(d)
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
  }, [data.finance, language, period]);

  const periodLabel =
    period === '7hari'
      ? t('7 Hari Terakhir', 'Last 7 Days')
      : period === '30hari'
      ? t('30 Hari Terakhir', 'Last 30 Days')
      : t('Semua Periode', 'All Time');

  const handleExportProfitLoss = () => {
    if (profitLossMode === 'sederhana') {
      exportToSpreadsheet(`laba-rugi-sederhana-${toISODateLocal(new Date())}`, [
        {
          name: 'Laba Rugi Sederhana',
          headers: ['Komponen', 'Nominal (IDR)'],
          rows: [
            ['Periode', periodLabel],
            ['Pendapatan Penjualan', simpleProfitLoss.pendapatanUsaha],
            ['Harga Pokok Modal (HPP)', -simpleProfitLoss.hpp],
            ['Laba Kotor', simpleProfitLoss.labaKotor],
            ['Beban Operasional', -simpleProfitLoss.bebanOperasional],
            ['Estimasi Laba Bersih', simpleProfitLoss.labaBersih],
          ],
        },
      ]);
      notify('success', t('Laporan Laba Rugi Sederhana diekspor (.xlsx)', 'Simple P&L exported (.xlsx)'));
      return;
    }

    const c = complexProfitLoss;
    const ind = financialIndicators;
    const rows: (string | number)[][] = [
      ['Profil', 'Nama Usaha', data.profile.namaUsaha],
      ['Profil', 'Periode Laporan', periodLabel],
      ['', '', ''],
      ['Pendapatan Usaha', 'Penjualan Bruto (POS & Catatan Kas)', c.penjualanBruto],
      ['Pendapatan Usaha', 'Retur & Pembatalan Penjualan', -c.returDanPembatalan],
      ['Pendapatan Usaha', 'Diskon & Potongan Penjualan', -c.potonganPenjualan],
      ['Pendapatan Usaha', 'Penjualan Neto', c.penjualanNeto],
      ['', '', ''],
      ['Harga Pokok Penjualan', 'Estimasi Persediaan Awal', c.persediaanAwalEst],
      ['Harga Pokok Penjualan', 'Pembelian Stok Bersih Periode', c.pembelianBersih],
      ['Harga Pokok Penjualan', 'Barang Tersedia untuk Dijual', c.barangTersediaDijual],
      ['Harga Pokok Penjualan', 'Persediaan Akhir Saat Ini', -c.persediaanAkhir],
      ...(c.penyesuaianPersediaan !== 0
        ? [['Harga Pokok Penjualan', 'Penyesuaian / Selisih Opname Stok', c.penyesuaianPersediaan]]
        : []),
      ['Harga Pokok Penjualan', 'Total Harga Pokok Penjualan (HPP)', -c.hppTerjual],
      ['Ringkasan Laba', 'Laba Kotor', c.labaKotor],
      ['Ringkasan Laba', 'Margin Laba Kotor (%)', Number(c.grossMarginPct.toFixed(2))],
      ['', '', ''],
      ['Beban Operasional', 'A. Beban Penjualan & Pemasaran', -c.totalBebanPenjualan],
      ...c.sellingBreakdown.map((item) => ['Beban Penjualan', item.label, -item.amount]),
      ['Beban Operasional', 'B. Beban Administrasi & Umum', -c.totalBebanAdministrasi],
      ...c.adminBreakdown.map((item) => ['Beban Administrasi', item.label, -item.amount]),
      ['Beban Operasional', 'C. Beban Penyusutan & Amortisasi', -c.totalBebanPenyusutan],
      ['Beban Operasional', 'Total Beban Operasional', -c.totalBebanOperasional],
      ['Ringkasan Laba', 'Laba Usaha / Operasional', c.labaUsaha],
      ['Ringkasan Laba', 'Margin Operasional (%)', Number(c.operatingMarginPct.toFixed(2))],
      ['', '', ''],
      ['Di Luar Usaha', 'Pendapatan Di Luar Usaha', c.pendapatanLuarUsaha],
      ['Di Luar Usaha', 'Administrasi Bank & Bunga', -c.bebanBungaBank],
      ['Di Luar Usaha', 'Beban Di Luar Usaha Lainnya', -c.bebanLuarUsahaLain],
      ['Di Luar Usaha', 'Pendapatan / (Beban) Non-Operasional Neto', c.totalNonOperasionalNet],
      ['', '', ''],
      ['Pajak & Laba Akhir', 'Laba / (Rugi) Sebelum Pajak', c.labaSebelumPajak],
      ['Pajak & Laba Akhir', 'Pajak Penghasilan Tercatat & Estimasi', -c.totalPajak],
      ['Pajak & Laba Akhir', 'Laba / (Rugi) Bersih Setelah Pajak', c.labaBersihSetelahPajak],
      ['Pajak & Laba Akhir', 'Margin Laba Bersih (%)', Number(c.netMarginPct.toFixed(2))],
    ];

    const indicatorRows: (string | number)[][] = [
      ['1. Profitabilitas', 'Laba Kotor (IDR)', c.labaKotor],
      ['1. Profitabilitas', 'Margin Laba Kotor (%)', Number(c.grossMarginPct.toFixed(2))],
      ['1. Profitabilitas', 'Laba Bersih Setelah Pajak (IDR)', c.labaBersihSetelahPajak],
      ['1. Profitabilitas', 'Margin Laba Bersih (%)', Number(c.netMarginPct.toFixed(2))],
      ['1. Profitabilitas', 'Return on Equity / ROE (%)', ind.roePct !== null ? Number(ind.roePct.toFixed(2)) : 'Belum tersedia'],
      ['1. Profitabilitas', 'Return on Assets / ROA (%)', ind.roaPct !== null ? Number(ind.roaPct.toFixed(2)) : 'Belum tersedia'],
      ['2. Likuiditas & Modal Kerja', 'Aset Lancar (IDR)', ind.asetLancar],
      ['2. Likuiditas & Modal Kerja', 'Kewajiban Lancar (IDR)', ind.kewajibanLancar],
      ['2. Likuiditas & Modal Kerja', 'Modal Kerja / Working Capital (IDR)', ind.modalKerja],
      ['2. Likuiditas & Modal Kerja', 'Rasio Lancar / Current Ratio (x)', ind.currentRatio !== null ? Number(ind.currentRatio.toFixed(2)) : 'Tanpa utang lancar'],
      ['2. Likuiditas & Modal Kerja', 'Rasio Cepat / Quick Ratio (x)', ind.quickRatio !== null ? Number(ind.quickRatio.toFixed(2)) : 'Tanpa utang lancar'],
      ['3. Arus Kas', 'Arus Kas Operasional / OCF (IDR)', ind.arusKasOperasional],
      ['3. Arus Kas', 'Proyeksi Saldo Kas 30 Hari (IDR)', ind.proyeksiSaldoKas30Hari],
      ['3. Arus Kas', 'Proyeksi Saldo Kas 90 Hari (IDR)', ind.proyeksiSaldoKas90Hari],
      ['4. Solvabilitas & Leverage', 'Total Utang (IDR)', ind.totalUtang],
      ['4. Solvabilitas & Leverage', 'Total Ekuitas (IDR)', ind.totalEkuitas],
      ['4. Solvabilitas & Leverage', 'Debt-to-Equity Ratio / DER (x)', ind.debtToEquityRatio !== null ? Number(ind.debtToEquityRatio.toFixed(2)) : 'Belum tersedia'],
      ['4. Solvabilitas & Leverage', 'Rasio Utang terhadap Aset (%)', ind.debtToAssetsPct !== null ? Number(ind.debtToAssetsPct.toFixed(2)) : 'Belum tersedia'],
      ['4. Solvabilitas & Leverage', 'Rasio Cicilan & Bunga terhadap Omzet (%)', ind.debtServiceToRevenuePct !== null ? Number(ind.debtServiceToRevenuePct.toFixed(2)) : '0'],
      ['5. Efisiensi & Proses Keuangan', 'Piutang Usaha / Accounts Receivable (IDR)', ind.piutangUsaha],
      ['5. Efisiensi & Proses Keuangan', 'Rata-rata Hari Tagih / DSO (Hari)', ind.dsoDays],
      ['5. Efisiensi & Proses Keuangan', 'Kecepatan Tutup Buku (Hari Kerja)', ind.hariTutupBuku !== null ? ind.hariTutupBuku : 'Belum diisi'],
      ['5. Efisiensi & Proses Keuangan', 'Total Jurnal Koreksi / Penyesuaian', ind.totalJurnalKoreksi],
      ['5. Efisiensi & Proses Keuangan', 'Akurasi Pencatatan Tutup Buku (%)', ind.akurasiTutupBukuPct],
    ];

    exportToSpreadsheet(`laporan-laba-rugi-kompleks-${toISODateLocal(new Date())}`, [
      {
        name: 'Laba Rugi Akuntansi',
        headers: ['Bagian', 'Pos / Keterangan', 'Nilai (IDR / %)'],
        rows,
      },
      {
        name: '5 Pilar Indikator',
        headers: ['Kategori Indikator', 'Metrik Keuangan', 'Nilai'],
        rows: indicatorRows,
      },
    ]);
    notify('success', t('Laporan Laba Rugi & Indikator diekspor (.xlsx)', 'Complex P&L & Ratios exported (.xlsx)'));
  };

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
    setJumlah(entry.jumlah > 0 ? String(entry.jumlah) : '');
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
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Manajemen Keuangan & Arus Kas', 'Finance & Cashflow Management')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Pantau pemasukan, pengeluaran operasional, arus kas bersih, serta laporan laba rugi sederhana maupun akuntansi lengkap.',
              'Monitor income, operating expenses, net cashflow, and simple or full accounting profit & loss statements.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenAdd('pemasukan')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#15803D] bg-[#E8F8F0] border border-[#15803D]/20 hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Pemasukan', 'Income')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenAdd('pengeluaran')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Pengeluaran', 'Expense')}</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Arus Kas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">{t('Total Pemasukan', 'Total Income')}</p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#16A36A] mt-2">
            {formatIDR(summary.pemasukan)}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#5D677B]">{t('Total Pengeluaran', 'Total Expenses')}</p>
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
            <p className="text-xs font-medium text-[#5D677B]">{t('Arus Kas Bersih', 'Net Cashflow')}</p>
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

      {/* Chart Arus Kas + Laba Rugi (Sederhana / Kompleks) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div
          className={`${
            profitLossMode === 'kompleks' ? 'xl:col-span-12' : 'xl:col-span-7'
          } min-w-0 bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)]`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E6EBE8]">
            <h3 className="text-base font-bold text-[#182230]">
              {t('Grafik Arus Kas Harian', 'Daily Cashflow Chart')}
            </h3>
            <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
              {(
                [
                  { k: '7hari', label: t('7 Hari', '7 Days') },
                  { k: '30hari', label: t('30 Hari', '30 Days') },
                  { k: 'semua', label: t('Semua', 'All') },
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

        {/* Kartu Laporan Laba & Rugi Dual-Mode */}
        <div
          className={`${
            profitLossMode === 'kompleks' ? 'xl:col-span-12' : 'xl:col-span-5'
          } min-w-0 overflow-hidden bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col justify-between`}
        >
          <div>
            {/* Header + 2 Tombol Mode Laba Rugi (Contained inside card width on both modes) */}
            <div
              className={`flex gap-3 pb-4 border-b border-[#E6EBE8] ${
                profitLossMode === 'kompleks'
                  ? 'flex-col lg:flex-row lg:items-center justify-between'
                  : 'flex-col'
              }`}
            >
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#182230]">
                  {profitLossMode === 'sederhana'
                    ? t('Laba & Rugi Sederhana', 'Simple Profit & Loss')
                    : t(
                        'Laporan Laba Rugi Kompleks & Indikator Keuangan',
                        'Complex Income Statement & Financial Indicators'
                      )}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {periodLabel} ·{' '}
                  {profitLossMode === 'sederhana'
                    ? t('Ringkasan cepat omzet, modal & biaya.', 'Quick revenue, cost & expense summary.')
                    : t(
                        'Standar akuntansi multi-step SAK EMKM lengkap dengan 5 pilar rasio & proyeksi kas.',
                        'Multi-step accounting statement with 5 core financial health indicator pillars.'
                      )}
                </p>
              </div>

              <div
                className={`flex flex-wrap items-center gap-2 ${
                  profitLossMode === 'sederhana' ? 'w-full' : 'shrink-0'
                }`}
              >
                <div
                  role="tablist"
                  aria-label={t('Mode Laporan Laba Rugi', 'Profit & Loss Mode')}
                  className={`grid grid-cols-2 gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-xl ${
                    profitLossMode === 'sederhana' ? 'w-full' : 'w-full sm:w-auto'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profitLossMode === 'sederhana'}
                    onClick={() => setProfitLossMode('sederhana')}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors min-w-0 ${
                      profitLossMode === 'sederhana'
                        ? 'bg-white text-[#15803D] shadow-xs'
                        : 'text-[#5D677B] hover:text-[#182230]'
                    }`}
                  >
                    <Calculator className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('Laba Rugi Sederhana', 'Simple P&L')}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profitLossMode === 'kompleks'}
                    onClick={() => setProfitLossMode('kompleks')}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors min-w-0 ${
                      profitLossMode === 'kompleks'
                        ? 'bg-[#15803D] text-white shadow-xs'
                        : 'text-[#5D677B] hover:text-[#182230]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('Laba Rugi Kompleks', 'Complex P&L')}</span>
                  </button>
                </div>

                {profitLossMode === 'kompleks' && (
                  <button
                    type="button"
                    onClick={handleExportProfitLoss}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] border border-[#15803D]/20 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{t('Ekspor Laba Rugi (.xlsx)', 'Export P&L (.xlsx)')}</span>
                  </button>
                )}
              </div>
            </div>

            {profitLossMode === 'sederhana' ? (
              <dl className="divide-y divide-[#E6EBE8] text-sm mt-2">
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-[#5D677B]">{t('Pendapatan Penjualan', 'Sales Revenue')}</dt>
                  <dd className="font-mono tabular-nums font-medium text-[#182230]">
                    {formatIDR(simpleProfitLoss.pendapatanUsaha)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-[#5D677B]">{t('Harga Pokok Modal (HPP)', 'Cost of Goods Sold')}</dt>
                  <dd className="font-mono tabular-nums text-[#EF5350]">
                    -{formatIDR(simpleProfitLoss.hpp)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2 font-semibold">
                  <dt className="text-[#182230]">{t('Laba Kotor', 'Gross Profit')}</dt>
                  <dd className="font-mono tabular-nums text-[#182230]">
                    {formatIDR(simpleProfitLoss.labaKotor)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-[#5D677B]">{t('Beban Operasional', 'Operating Expenses')}</dt>
                  <dd className="font-mono tabular-nums text-[#EF5350]">
                    -{formatIDR(simpleProfitLoss.bebanOperasional)}
                  </dd>
                </div>
              </dl>
            ) : (
              /* MODE KOMPLEKS: LAPORAN LABA RUGI MULTI-STEP + 5 PILAR INDIKATOR AKUNTANSI */
              <div className="mt-5 space-y-6">
                {/* Ringkasan Alur Laba (Sekilas Pandang) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3.5 border-y border-[#E6EBE8]">
                  <div>
                    <p className="text-xs font-medium text-[#5D677B]">
                      {t('1. Penjualan Neto', '1. Net Sales')}
                    </p>
                    <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#182230] mt-1">
                      {formatIDR(complexProfitLoss.penjualanNeto)}
                    </p>
                    <p className="text-[11px] text-[#5D677B] mt-0.5">
                      {t('Setelah retur & diskon', 'After returns & discounts')}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#5D677B]">
                      {t('2. Laba Kotor', '2. Gross Profit')}
                    </p>
                    <p
                      className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-1 ${
                        complexProfitLoss.labaKotor >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                      }`}
                    >
                      {formatIDR(complexProfitLoss.labaKotor)}
                    </p>
                    <p className="text-[11px] text-[#5D677B] mt-0.5">
                      {t('Margin Kotor', 'Gross Margin')}:{' '}
                      <span className="font-mono font-semibold text-[#182230]">
                        {complexProfitLoss.grossMarginPct.toFixed(1)}%
                      </span>
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#5D677B]">
                      {t('3. Laba Operasional', '3. Operating Income')}
                    </p>
                    <p
                      className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-1 ${
                        complexProfitLoss.labaUsaha >= 0 ? 'text-[#182230]' : 'text-[#EF5350]'
                      }`}
                    >
                      {formatIDR(complexProfitLoss.labaUsaha)}
                    </p>
                    <p className="text-[11px] text-[#5D677B] mt-0.5">
                      {t('Margin Usaha', 'Operating Margin')}:{' '}
                      <span className="font-mono font-semibold text-[#182230]">
                        {complexProfitLoss.operatingMarginPct.toFixed(1)}%
                      </span>
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#5D677B]">
                      {t('4. Laba Bersih', '4. Net Profit')}
                    </p>
                    <p
                      className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-1 ${
                        complexProfitLoss.labaBersihSetelahPajak >= 0
                          ? 'text-[#16A36A]'
                          : 'text-[#EF5350]'
                      }`}
                    >
                      {formatIDR(complexProfitLoss.labaBersihSetelahPajak)}
                    </p>
                    <p className="text-[11px] text-[#5D677B] mt-0.5">
                      {t('Margin Bersih', 'Net Margin')}:{' '}
                      <span className="font-mono font-semibold text-[#182230]">
                        {complexProfitLoss.netMarginPct.toFixed(1)}%
                      </span>
                    </p>
                  </div>
                </div>

                {/* Kontrol Parameter Pajak & Penyusutan Non-Kas */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-[#E6EBE8]">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                      {t('Skema Pajak (PPh)', 'Tax Regime')}
                    </label>
                    <select
                      aria-label={t('Skema Pajak Laba Rugi', 'Income Statement Tax Scheme')}
                      value={taxMode}
                      onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                      className="w-full px-3 py-2 text-xs font-medium border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                    >
                      <option value="tercatat">
                        {t('Sesuai Buku Kas (0%)', 'Cashbook Tax Only')}
                      </option>
                      <option value="umkm">
                        {t('PPh Final UMKM 0,5% Omzet', 'SME Tax 0.5% Revenue')}
                      </option>
                      <option value="custom">
                        {t('Tarif Custom (% dari Laba)', 'Custom Rate (% Pre-Tax)')}
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                      {taxMode === 'custom'
                        ? t('Tarif Pajak (%)', 'Tax Rate (%)')
                        : t('Tarif Pajak Aktif', 'Active Tax Rate')}
                    </label>
                    {taxMode === 'custom' ? (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={customTaxPct}
                        onChange={(e) => setCustomTaxPct(e.target.value)}
                        placeholder="0"
                        className="w-full px-3 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value={taxMode === 'umkm' ? '0.5% × Penjualan Neto' : 'Dari Buku Kas'}
                        className="w-full px-3 py-2 text-xs font-mono bg-[#F4F8F5] text-[#5D677B] border border-[#E6EBE8] rounded-xl"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                      {t('Penyusutan Non-Kas (IDR)', 'Non-Cash Depreciation')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={manualDepreciation}
                      onChange={(e) => setManualDepreciation(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                    />
                  </div>
                </div>

                {/* Tabel Laporan Laba Rugi Multi-Step (Tanpa Kode Akun, 3 Kolom Bersih) */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                        <th className="py-2.5 px-4">
                          {t('Komponen Laporan Laba Rugi', 'Income Statement Component')}
                        </th>
                        <th className="py-2.5 px-4 text-right w-40 sm:w-44 whitespace-nowrap">
                          {t('Rincian (IDR)', 'Detail (IDR)')}
                        </th>
                        <th className="py-2.5 px-4 text-right w-40 sm:w-48 whitespace-nowrap">
                          {t('Subtotal & Laba (IDR)', 'Subtotal & Profit (IDR)')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6EBE8]">
                      {/* 1. PENDAPATAN USAHA */}
                      <tr className="bg-[#F4F8F5]">
                        <td colSpan={3} className="py-2.5 px-4 font-bold text-xs text-[#0F3D2E]">
                          {t('1. Pendapatan Usaha', '1. Operating Revenue')}
                        </td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#182230] pl-7">
                          {t('Penjualan Bruto (Transaksi POS & Catatan Kas)', 'Gross Sales (POS & Cashbook)')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#182230]">
                          {formatIDR(complexProfitLoss.penjualanBruto)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Dikurangi: Retur & Pembatalan Penjualan', 'Less: Sales Returns & Cancellations')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          {complexProfitLoss.returDanPembatalan > 0
                            ? `(${formatIDR(complexProfitLoss.returDanPembatalan)})`
                            : formatIDR(0)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Dikurangi: Diskon & Potongan Penjualan', 'Less: Sales Discounts & Allowances')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          {complexProfitLoss.potonganPenjualan > 0
                            ? `(${formatIDR(complexProfitLoss.potonganPenjualan)})`
                            : formatIDR(0)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="bg-[#FAFDFB] font-semibold">
                        <td className="py-2.5 px-4 text-[#182230]">
                          {t('Penjualan Neto', 'Net Sales')}
                        </td>
                        <td className="py-2.5 px-4"></td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#182230]">
                          {formatIDR(complexProfitLoss.penjualanNeto)}
                        </td>
                      </tr>

                      {/* 2. HARGA POKOK PENJUALAN */}
                      <tr className="bg-[#F4F8F5]">
                        <td colSpan={3} className="py-2.5 px-4 font-bold text-xs text-[#0F3D2E]">
                          {t('2. Harga Pokok Penjualan (HPP)', '2. Cost of Goods Sold (COGS)')}
                        </td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Estimasi Persediaan Barang Awal Periode', 'Estimated Beginning Inventory')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#182230]">
                          {formatIDR(complexProfitLoss.persediaanAwalEst)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Ditambah: Pembelian Stok Bersih Periode', 'Plus: Net Inventory Purchases')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#182230]">
                          {formatIDR(complexProfitLoss.pembelianBersih)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#182230] pl-7 font-medium">
                          {t('Barang Tersedia untuk Dijual', 'Goods Available for Sale')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#182230]">
                          {formatIDR(complexProfitLoss.barangTersediaDijual)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Dikurangi: Nilai Persediaan Akhir Katalog', 'Less: Ending Inventory Valuation')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#15803D]">
                          ({formatIDR(complexProfitLoss.persediaanAkhir)})
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      {complexProfitLoss.penyesuaianPersediaan !== 0 && (
                        <tr className="hover:bg-[#FAFDFB] transition-colors">
                          <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                            {t('Penyesuaian Opname / Perubahan Harga Modal', 'Stock Opname / Cost Revaluation Adj.')}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#182230]">
                            {formatIDR(complexProfitLoss.penyesuaianPersediaan)}
                          </td>
                          <td className="py-2.5 px-4"></td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-[#182230]">
                          {t('Total Harga Pokok Penjualan (HPP)', 'Total Cost of Goods Sold')}
                        </td>
                        <td className="py-2.5 px-4"></td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#EF5350]">
                          ({formatIDR(complexProfitLoss.hppTerjual)})
                        </td>
                      </tr>
                      <tr className="bg-[#E8F8F0]/60 font-bold">
                        <td className="py-3 px-4 text-[#182230]">
                          {t('Laba Kotor', 'Gross Profit')}{' '}
                          <span className="font-mono text-xs font-medium text-[#15803D] ml-1.5">
                            · {t('Margin', 'Margin')} {complexProfitLoss.grossMarginPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3 px-4"></td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums ${
                            complexProfitLoss.labaKotor >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.labaKotor)}
                        </td>
                      </tr>

                      {/* 3. BEBAN OPERASIONAL */}
                      <tr className="bg-[#F4F8F5]">
                        <td colSpan={3} className="py-2.5 px-4 font-bold text-xs text-[#0F3D2E]">
                          {t('3. Beban Operasional', '3. Operating Expenses')}
                        </td>
                      </tr>

                      <tr>
                        <td colSpan={2} className="py-2.5 px-4 font-semibold text-xs text-[#182230] pl-7">
                          {t('A. Beban Penjualan & Pemasaran', 'A. Selling & Marketing Expenses')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#EF5350]">
                          {complexProfitLoss.totalBebanPenjualan > 0
                            ? `(${formatIDR(complexProfitLoss.totalBebanPenjualan)})`
                            : formatIDR(0)}
                        </td>
                      </tr>
                      {complexProfitLoss.sellingBreakdown.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-2 px-4 text-xs text-[#5D677B] pl-11">
                            {t('Belum ada beban penjualan tercatat pada periode ini.', 'No selling expenses recorded in this period.')}
                          </td>
                        </tr>
                      ) : (
                        complexProfitLoss.sellingBreakdown.map((item) => (
                          <tr key={item.label} className="hover:bg-[#FAFDFB] transition-colors">
                            <td className="py-2 px-4 text-xs text-[#5D677B] pl-11">{item.label}</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums text-xs text-[#EF5350]">
                              ({formatIDR(item.amount)})
                            </td>
                            <td className="py-2 px-4"></td>
                          </tr>
                        ))
                      )}

                      <tr>
                        <td colSpan={2} className="py-2.5 px-4 font-semibold text-xs text-[#182230] pl-7">
                          {t('B. Beban Administrasi & Umum', 'B. General & Administrative Expenses')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#EF5350]">
                          {complexProfitLoss.totalBebanAdministrasi > 0
                            ? `(${formatIDR(complexProfitLoss.totalBebanAdministrasi)})`
                            : formatIDR(0)}
                        </td>
                      </tr>
                      {complexProfitLoss.adminBreakdown.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-2 px-4 text-xs text-[#5D677B] pl-11">
                            {t('Belum ada beban administrasi & umum tercatat pada periode ini.', 'No general/admin expenses recorded in this period.')}
                          </td>
                        </tr>
                      ) : (
                        complexProfitLoss.adminBreakdown.map((item) => (
                          <tr key={item.label} className="hover:bg-[#FAFDFB] transition-colors">
                            <td className="py-2 px-4 text-xs text-[#5D677B] pl-11">{item.label}</td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums text-xs text-[#EF5350]">
                              ({formatIDR(item.amount)})
                            </td>
                            <td className="py-2 px-4"></td>
                          </tr>
                        ))
                      )}

                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-xs text-[#182230] pl-7">
                          {t('C. Beban Penyusutan & Amortisasi Aset', 'C. Depreciation & Amortization')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-[#5D677B]">
                          {complexProfitLoss.penyusutanSimulasi > 0
                            ? `${t('Tercatat', 'Logged')}: ${formatIDR(complexProfitLoss.penyusutanTercatat)}`
                            : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#EF5350]">
                          {complexProfitLoss.totalBebanPenyusutan > 0
                            ? `(${formatIDR(complexProfitLoss.totalBebanPenyusutan)})`
                            : formatIDR(0)}
                        </td>
                      </tr>

                      <tr className="font-semibold">
                        <td className="py-2.5 px-4 text-[#182230]">
                          {t('Total Beban Operasional', 'Total Operating Expenses')}
                        </td>
                        <td className="py-2.5 px-4"></td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          ({formatIDR(complexProfitLoss.totalBebanOperasional)})
                        </td>
                      </tr>

                      <tr className="bg-[#FAFDFB] font-bold">
                        <td className="py-3 px-4 text-[#182230]">
                          {t('Laba Usaha / Operasional', 'Operating Income')}{' '}
                          <span className="font-mono text-xs font-medium text-[#5D677B] ml-1.5">
                            · {t('Margin', 'Margin')} {complexProfitLoss.operatingMarginPct.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3 px-4"></td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums ${
                            complexProfitLoss.labaUsaha >= 0 ? 'text-[#182230]' : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.labaUsaha)}
                        </td>
                      </tr>

                      {/* 4. PENDAPATAN & BEBAN DI LUAR USAHA */}
                      <tr className="bg-[#F4F8F5]">
                        <td colSpan={3} className="py-2.5 px-4 font-bold text-xs text-[#0F3D2E]">
                          {t('4. Pendapatan & Beban di Luar Usaha', '4. Non-Operating Income & Expenses')}
                        </td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Ditambah: Pendapatan di Luar Usaha & Lain-Lain', 'Plus: Other / Non-Operating Income')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#16A36A]">
                          {formatIDR(complexProfitLoss.pendapatanLuarUsaha)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Dikurangi: Beban Administrasi Bank & Bunga', 'Less: Bank Admin & Interest Expenses')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          {complexProfitLoss.bebanBungaBank > 0
                            ? `(${formatIDR(complexProfitLoss.bebanBungaBank)})`
                            : formatIDR(0)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B] pl-7">
                          {t('Dikurangi: Beban di Luar Usaha Lainnya', 'Less: Other Non-Operating Expenses')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          {complexProfitLoss.bebanLuarUsahaLain > 0
                            ? `(${formatIDR(complexProfitLoss.bebanLuarUsahaLain)})`
                            : formatIDR(0)}
                        </td>
                        <td className="py-2.5 px-4"></td>
                      </tr>
                      <tr className="font-semibold">
                        <td className="py-2.5 px-4 text-[#182230]">
                          {t('Pendapatan / (Beban) Non-Operasional Neto', 'Net Non-Operating Income / (Expense)')}
                        </td>
                        <td className="py-2.5 px-4"></td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                            complexProfitLoss.totalNonOperasionalNet >= 0
                              ? 'text-[#16A36A]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.totalNonOperasionalNet)}
                        </td>
                      </tr>

                      {/* 5. PAJAK PENGHASILAN & LABA SEBELUM PAJAK */}
                      <tr className="bg-[#FAFDFB] font-bold">
                        <td className="py-2.5 px-4 text-[#182230]">
                          {t('Laba / (Rugi) Sebelum Pajak', 'Pre-Tax Income')}
                        </td>
                        <td className="py-2.5 px-4"></td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                            complexProfitLoss.labaSebelumPajak >= 0
                              ? 'text-[#182230]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.labaSebelumPajak)}
                        </td>
                      </tr>
                      <tr className="hover:bg-[#FAFDFB] transition-colors">
                        <td className="py-2.5 px-4 text-[#5D677B]">
                          {t('Dikurangi: Beban Pajak Penghasilan (Tercatat & Estimasi)', 'Less: Income Tax (Recorded & Estimated)')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-[#5D677B]">
                          {complexProfitLoss.estimasiPajak > 0 && complexProfitLoss.pajakTercatat > 0
                            ? `${formatIDR(complexProfitLoss.pajakTercatat)} + ${formatIDR(complexProfitLoss.estimasiPajak)}`
                            : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#EF5350]">
                          {complexProfitLoss.totalPajak > 0
                            ? `(${formatIDR(complexProfitLoss.totalPajak)})`
                            : formatIDR(0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Rekonsiliasi Kas vs Laba */}
                {(complexProfitLoss.tambahanModalEkuitas > 0 ||
                  complexProfitLoss.pelunasanPiutangKas > 0) && (
                  <div className="pt-3 border-t border-[#E6EBE8] flex items-start gap-2.5 text-xs text-[#5D677B]">
                    <Info className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <span className="font-semibold text-[#182230]">
                        {t('Rekonsiliasi Akuntansi Kas:', 'Cash Accounting Reconciliation:')}
                      </span>{' '}
                      {t(
                        'Arus kas masuk dari ',
                        'Cash inflows from '
                      )}
                      <span className="font-medium text-[#182230]">
                        {t('Tambahan Modal', 'Capital Injection')} ({formatIDR(complexProfitLoss.tambahanModalEkuitas)})
                      </span>{' '}
                      {t('dan', 'and')}{' '}
                      <span className="font-medium text-[#182230]">
                        {t('Pelunasan Piutang', 'Receivable Collections')} ({formatIDR(complexProfitLoss.pelunasanPiutangKas)})
                      </span>{' '}
                      {t(
                        'tercatat pada Neraca/Arus Kas, bukan sebagai Pendapatan pada Laporan Laba Rugi.',
                        'are Balance Sheet/Cashflow items, excluded from Income Statement Revenue.'
                      )}
                    </p>
                  </div>
                )}

                {/* BAGIAN 5 PILAR INDIKATOR KEUANGAN LENGKAP */}
                <div className="pt-6 border-t border-[#E6EBE8] space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-[#182230]">
                        {t(
                          'Analisis 5 Pilar Indikator Kinerja Keuangan',
                          '5-Pillar Financial Performance Indicators'
                        )}
                      </h4>
                      <p className="text-xs text-[#5D677B] mt-0.5">
                        {t(
                          'Dihitung otomatis dari transaksi penjualan, stok, buku kas, dan piutang. Lengkapi pos neraca opsional di bawah bila usaha memiliki utang atau aset tetap.',
                          'Calculated live from sales, inventory, cashbook, and receivables. Optionally add balance-sheet debt, assets, or closing metrics below.'
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Input Parameter Neraca & Tutup Buku (Opsional, placeholder="0") */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pb-5 border-b border-[#E6EBE8]">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Modal Awal (IDR)', 'Initial Equity')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={initialEquityInput}
                        onChange={(e) => setInitialEquityInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Aset Tetap (IDR)', 'Fixed Assets')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={fixedAssetsInput}
                        onChange={(e) => setFixedAssetsInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Utang Lancar (IDR)', 'Short-Term Debt')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={shortTermDebtInput}
                        onChange={(e) => setShortTermDebtInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Utang Jk. Panjang', 'Long-Term Debt')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={longTermDebtInput}
                        onChange={(e) => setLongTermDebtInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Cicilan/Bln (IDR)', 'Monthly Installment')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={monthlyDebtInstallment}
                        onChange={(e) => setMonthlyDebtInstallment(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Hari Tutup Buku', 'Days to Close')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={daysToCloseInput}
                        onChange={(e) => setDaysToCloseInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#5D677B] mb-1">
                        {t('Jurnal Koreksi', 'Adj. Journals')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={closingAdjustmentsInput}
                        onChange={(e) => setClosingAdjustmentsInput(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 text-xs font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D]"
                      />
                    </div>
                  </div>

                  {/* 1. PROFITABILITAS */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Percent className="w-4 h-4 text-[#15803D] shrink-0" />
                      <h5 className="text-sm font-bold text-[#182230]">
                        {t(
                          '1. Profitabilitas (Kemampuan Menghasilkan Laba)',
                          '1. Profitability'
                        )}
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-3 border-y border-[#E6EBE8]">
                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Laba Kotor & Margin Kotor', 'Gross Profit & Margin')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            complexProfitLoss.labaKotor >= 0 ? 'text-[#182230]' : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.labaKotor)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Margin', 'Margin')}:{' '}
                          <span className="font-mono font-semibold text-[#15803D]">
                            {complexProfitLoss.grossMarginPct.toFixed(1)}%
                          </span>{' '}
                          · {t('Selisih Penjualan Neto − HPP', 'Net Sales − COGS')}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Laba Bersih & Margin Bersih', 'Net Profit & Margin')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            complexProfitLoss.labaBersihSetelahPajak >= 0
                              ? 'text-[#16A36A]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(complexProfitLoss.labaBersihSetelahPajak)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Margin', 'Margin')}:{' '}
                          <span className="font-mono font-semibold text-[#182230]">
                            {complexProfitLoss.netMarginPct.toFixed(1)}%
                          </span>{' '}
                          · {t('Setelah biaya, bunga & pajak', 'After expenses, interest & tax')}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">Return on Equity (ROE)</p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.roePct !== null && financialIndicators.roePct >= 0
                              ? 'text-[#16A36A]'
                              : financialIndicators.roePct !== null
                              ? 'text-[#EF5350]'
                              : 'text-[#5D677B]'
                          }`}
                        >
                          {financialIndicators.roePct !== null
                            ? `${financialIndicators.roePct.toFixed(1)}%`
                            : t('Belum tersedia', 'N/A')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Basis Ekuitas', 'Equity Base')}:{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.totalEkuitas)}</span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">Return on Assets (ROA / ROI)</p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.roaPct !== null && financialIndicators.roaPct >= 0
                              ? 'text-[#16A36A]'
                              : financialIndicators.roaPct !== null
                              ? 'text-[#EF5350]'
                              : 'text-[#5D677B]'
                          }`}
                        >
                          {financialIndicators.roaPct !== null
                            ? `${financialIndicators.roaPct.toFixed(1)}%`
                            : t('Belum tersedia', 'N/A')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Total Aset', 'Total Assets')}:{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.totalAset)}</span>
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 2. LIKUIDITAS & MODAL KERJA */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#15803D] shrink-0" />
                      <h5 className="text-sm font-bold text-[#182230]">
                        {t(
                          '2. Likuiditas & Modal Kerja (Kewajiban Jangka Pendek < 1 Tahun)',
                          '2. Liquidity & Working Capital'
                        )}
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-[#E6EBE8]">
                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Modal Kerja (Working Capital)', 'Working Capital')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.modalKerja >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(financialIndicators.modalKerja)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Aset Lancar', 'Current Assets')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.asetLancar)}</span> −{' '}
                          {t('Kewajiban', 'Liabilities')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.kewajibanLancar)}</span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Rasio Lancar (Current Ratio)', 'Current Ratio')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.currentRatio === null
                              ? 'text-[#16A36A]'
                              : financialIndicators.currentRatio >= 1.5
                              ? 'text-[#16A36A]'
                              : financialIndicators.currentRatio >= 1
                              ? 'text-amber-700'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {financialIndicators.currentRatio !== null
                            ? `${financialIndicators.currentRatio.toFixed(2)}x`
                            : t('Bebas Utang Lancar', 'No Short-Term Debt')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {financialIndicators.currentRatio === null
                            ? t('Kas + Piutang + Stok sepenuhnya likuid', 'Cash + AR + Inventory unencumbered')
                            : financialIndicators.currentRatio >= 1.5
                            ? t('Status: Likuid & Aman (>= 1,5x)', 'Status: Healthy (>= 1.5x)')
                            : financialIndicators.currentRatio >= 1
                            ? t('Status: Cukup (1,0x – 1,49x)', 'Status: Adequate (1.0x – 1.49x)')
                            : t('Status: Ketat (< 1,0x)', 'Status: Tight (< 1.0x)')}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Rasio Cepat (Quick Ratio)', 'Quick Ratio')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.quickRatio === null
                              ? 'text-[#16A36A]'
                              : financialIndicators.quickRatio >= 1
                              ? 'text-[#16A36A]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {financialIndicators.quickRatio !== null
                            ? `${financialIndicators.quickRatio.toFixed(2)}x`
                            : t('Bebas Utang Lancar', 'No Short-Term Debt')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Kas + Piutang tanpa stok', 'Cash + AR excl. inventory')}:{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.asetCepat)}</span>
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 3. ARUS KAS (CASH FLOW) */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#15803D] shrink-0" />
                      <h5 className="text-sm font-bold text-[#182230]">
                        {t(
                          '3. Arus Kas (Cash Flow Operasional & Peramalan)',
                          '3. Cash Flow (Operating & Forecast)'
                        )}
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-[#E6EBE8]">
                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Arus Kas Operasional (OCF)', 'Operating Cash Flow (OCF)')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.arusKasOperasional >= 0
                              ? 'text-[#16A36A]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(financialIndicators.arusKasOperasional)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Masuk Inti', 'Core In')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.ocfIn)}</span> −{' '}
                          {t('Keluar Inti', 'Core Out')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.ocfOut)}</span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Peramalan Arus Kas 30 Hari', '30-Day Cashflow Forecast')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.proyeksiSaldoKas30Hari >= 0
                              ? 'text-[#182230]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(financialIndicators.proyeksiSaldoKas30Hari)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Arus bersih est.', 'Est. net flow')}:{' '}
                          <span
                            className={`font-mono font-semibold ${
                              financialIndicators.proyeksiNet30Hari >= 0
                                ? 'text-[#16A36A]'
                                : 'text-[#EF5350]'
                            }`}
                          >
                            {financialIndicators.proyeksiNet30Hari >= 0 ? '+' : ''}
                            {formatIDR(financialIndicators.proyeksiNet30Hari)}
                          </span>{' '}
                          · {t('Order aktif', 'Active orders')}{' '}
                          <span className="font-mono">
                            {formatIDR(financialIndicators.pipelinePesananAktif)}
                          </span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Proyeksi Kas 90 Hari & Cadangan', '90-Day Projected Cash Balance')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.proyeksiSaldoKas90Hari >= 0
                              ? 'text-[#16A36A]'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {formatIDR(financialIndicators.proyeksiSaldoKas90Hari)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {financialIndicators.proyeksiSaldoKas30Hari < 0 ||
                          financialIndicators.proyeksiSaldoKas90Hari < 0
                            ? t('Peringatan: Risiko defisit kas, kendalikan pengeluaran.', 'Warning: Potential cash shortfall ahead.')
                            : t('Status: Proyeksi kas operasional positif.', 'Status: Positive projected cash buffer.')}
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 4. SOLVABILITAS & LEVERAGE */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-[#15803D] shrink-0" />
                      <h5 className="text-sm font-bold text-[#182230]">
                        {t(
                          '4. Solvabilitas & Leverage (Struktur Utang & Ketahanan Modal)',
                          '4. Solvency & Leverage'
                        )}
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-[#E6EBE8]">
                      <div>
                        <p className="text-xs text-[#5D677B]">
                          Debt-to-Equity Ratio (DER)
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.debtToEquityRatio === null
                              ? 'text-[#5D677B]'
                              : financialIndicators.debtToEquityRatio <= 1
                              ? 'text-[#16A36A]'
                              : financialIndicators.debtToEquityRatio <= 2
                              ? 'text-amber-700'
                              : 'text-[#EF5350]'
                          }`}
                        >
                          {financialIndicators.debtToEquityRatio !== null
                            ? `${financialIndicators.debtToEquityRatio.toFixed(2)}x (${(
                                financialIndicators.debtToEquityRatio * 100
                              ).toFixed(1)}%)`
                            : t('Belum tersedia', 'N/A')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Total Utang', 'Total Debt')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.totalUtang)}</span> /{' '}
                          {t('Ekuitas', 'Equity')}{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.totalEkuitas)}</span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Rasio Utang terhadap Aset (Debt Ratio)', 'Debt-to-Assets Ratio')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.debtToAssetsPct === null
                              ? 'text-[#5D677B]'
                              : financialIndicators.debtToAssetsPct <= 50
                              ? 'text-[#16A36A]'
                              : 'text-amber-700'
                          }`}
                        >
                          {financialIndicators.debtToAssetsPct !== null
                            ? `${financialIndicators.debtToAssetsPct.toFixed(1)}%`
                            : t('Belum tersedia', 'N/A')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {financialIndicators.totalUtang === 0
                            ? t('Status: 100% dibiayai modal sendiri / kas', 'Status: Debt-free asset structure')
                            : t('Porsi aset yang dibiayai utang', 'Portion of assets financed by debt')}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Beban Cicilan & Bunga terhadap Omzet', 'Debt Service vs Revenue')}
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-1">
                          {financialIndicators.debtServiceToRevenuePct !== null
                            ? `${financialIndicators.debtServiceToRevenuePct.toFixed(1)}%`
                            : '0.0%'}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {t('Total Cicilan & Bunga', 'Installments & Interest')}:{' '}
                          <span className="font-mono">{formatIDR(financialIndicators.cicilanUtang)}</span>
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 5. EFISIENSI & KINERJA PROSES KEUANGAN */}
                  <section className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#15803D] shrink-0" />
                      <h5 className="text-sm font-bold text-[#182230]">
                        {t(
                          '5. Efisiensi & Kinerja Proses Keuangan',
                          '5. Financial Process Efficiency & Accuracy'
                        )}
                      </h5>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 border-y border-[#E6EBE8]">
                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Piutang Usaha (Accounts Receivable)', 'Accounts Receivable')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.piutangUsaha > 0 ? 'text-amber-700' : 'text-[#16A36A]'
                          }`}
                        >
                          {formatIDR(financialIndicators.piutangUsaha)}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {financialIndicators.jumlahPelangganBerutang}{' '}
                          {t('pelanggan belum lunas', 'unpaid customers')} · DSO{' '}
                          <span className="font-mono font-semibold text-[#182230]">
                            {financialIndicators.dsoDays} {t('hari', 'days')}
                          </span>
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Kecepatan Tutup Buku (Days to Close)', 'Book Closing Speed')}
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-1">
                          {financialIndicators.hariTutupBuku !== null
                            ? `${financialIndicators.hariTutupBuku} ${t('hari kerja', 'work days')}`
                            : t('Belum diisi', 'Not set')}
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          {financialIndicators.hariTutupBuku === null
                            ? t('Isi kolom "Hari Tutup Buku" di atas untuk evaluasi kecepatan.', 'Fill "Days to Close" above to track closing speed.')
                            : financialIndicators.hariTutupBuku <= 5
                            ? t('Status: Sangat Cepat (Target <= 5 hari)', 'Status: Fast (<= 5 work days)')
                            : financialIndicators.hariTutupBuku <= 10
                            ? t('Status: Standar (6 – 10 hari)', 'Status: Standard (6 – 10 days)')
                            : t('Status: Perlu Percepatan (> 10 hari)', 'Status: Needs Speedup (> 10 days)')}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-[#5D677B]">
                          {t('Akurasi Tutup Buku & Jurnal Koreksi', 'Closing Accuracy & Adjustments')}
                        </p>
                        <p
                          className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                            financialIndicators.akurasiTutupBukuPct >= 95
                              ? 'text-[#16A36A]'
                              : 'text-amber-700'
                          }`}
                        >
                          {financialIndicators.akurasiTutupBukuPct.toFixed(1)}%
                        </p>
                        <p className="text-xs text-[#5D677B] mt-0.5">
                          <span className="font-mono font-semibold text-[#182230]">
                            {financialIndicators.totalJurnalKoreksi}
                          </span>{' '}
                          {t('jurnal koreksi', 'corrections')} ({financialIndicators.autoCorrections}{' '}
                          {t('otomatis', 'auto')} + {financialIndicators.manualCorrections}{' '}
                          {t('manual', 'manual')})
                        </p>
                      </div>
                    </div>
                  </section>

                  {financialIndicators.totalUtang === 0 &&
                    financialIndicators.totalEkuitas === 0 && (
                      <div className="flex items-start gap-2 text-xs text-[#5D677B]">
                        <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                        <p>
                          {t(
                            'Catatan: Beberapa rasio (ROE, Current Ratio, DER) memerlukan data Modal Awal atau Kewajiban/Utang. Isi kolom opsional di atas atau catat transaksi "Tambahan Modal" di Buku Kas untuk hasil lengkap.',
                            'Note: Ratios such as ROE, Current Ratio, and DER require Initial Equity or Liabilities. Fill the optional fields above or log "Tambahan Modal" in the Cashbook.'
                          )}
                        </p>
                      </div>
                    )}
                </div>
              </div>
            )}
          </div>

          {/* Footer Total Laba Bersih */}
          <div className="pt-4 mt-4 border-t border-[#E6EBE8] flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span className="text-sm font-bold text-[#182230]">
                {profitLossMode === 'sederhana'
                  ? t('Estimasi Laba Bersih', 'Est. Net Profit')
                  : t('Laba / (Rugi) Bersih Setelah Pajak', 'Net Income After Tax')}
              </span>
              {profitLossMode === 'kompleks' && (
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t('Margin Laba Bersih', 'Net Profit Margin')}:{' '}
                  <span className="font-mono font-semibold text-[#182230]">
                    {complexProfitLoss.netMarginPct.toFixed(1)}%
                  </span>
                </p>
              )}
            </div>
            <span
              className={`text-xl font-bold font-mono tabular-nums ${
                (profitLossMode === 'sederhana'
                  ? simpleProfitLoss.labaBersih
                  : complexProfitLoss.labaBersihSetelahPajak) >= 0
                  ? 'text-[#16A36A]'
                  : 'text-[#EF5350]'
              }`}
            >
              {formatIDR(
                profitLossMode === 'sederhana'
                  ? simpleProfitLoss.labaBersih
                  : complexProfitLoss.labaBersihSetelahPajak
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Tabel Buku Kas */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl shadow-[0_2px_10px_rgba(15,61,46,0.035)] overflow-hidden">
        <div className="p-4 border-b border-[#E6EBE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#182230]">{t('Buku Kas Transaksi', 'Cashbook Ledger')}</h3>
          <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
            {(
              [
                { k: 'semua', label: t('Semua', 'All') },
                { k: 'pemasukan', label: t('Pemasukan', 'Income') },
                { k: 'pengeluaran', label: t('Pengeluaran', 'Expense') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.k}
                type="button"
                onClick={() => setTypeFilter(opt.k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === opt.k
                    ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                    : 'text-[#5D677B] hover:text-[#182230]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wallet}
              title={t('Belum ada catatan keuangan pada periode ini', 'No cash entries for this period')}
              description={t(
                'Catat pemasukan atau pengeluaran operasional usaha Anda untuk memantau arus kas.',
                'Record business income or operational expenses to monitor cashflow.'
              )}
              actionLabel={t('Catat Pengeluaran', 'Record Expense')}
              onAction={() => handleOpenAdd('pengeluaran')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">{t('Tanggal', 'Date')}</th>
                  <th className="py-3 px-4">{t('Kategori', 'Category')}</th>
                  <th className="py-3 px-4">{t('Deskripsi', 'Description')}</th>
                  <th className="py-3 px-4">{t('Metode', 'Method')}</th>
                  <th className="py-3 px-4 text-right">{t('Nominal', 'Amount')}</th>
                  <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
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
                          title={t('Edit catatan', 'Edit entry')}
                          aria-label={`Edit ${entry.deskripsi}`}
                          className="p-2 text-[#5D677B]/75 hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          title={t('Hapus catatan', 'Delete entry')}
                          aria-label={`${t('Hapus', 'Delete')} ${entry.deskripsi}`}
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
            ? t('Edit Catatan Keuangan', 'Edit Cash Entry')
            : tipe === 'pemasukan'
            ? t('Catat Pemasukan', 'Record Income')
            : t('Catat Pengeluaran', 'Record Expense')
        }
        subtitle={
          editingEntry
            ? t(
                'Perbarui rincian transaksi arus kas di buku kas.',
                'Update cashflow transaction details in the cashbook.'
              )
            : t(
                'Catat arus kas masuk atau keluar agar laporan keuangan selalu akurat.',
                'Record incoming or outgoing cash so financial reports stay accurate.'
              )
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
              {t('Pemasukan', 'Income')}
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
              {t('Pengeluaran', 'Expense')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Tanggal', 'Date')}
              </label>
              <SmartDateInput
                ariaLabel={t('Tanggal Catatan Keuangan', 'Cash Entry Date')}
                required
                value={tanggal}
                onChange={setTanggal}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Kategori', 'Category')}
              </label>
              <SearchableSelect
                ariaLabel={t('Kategori Keuangan', 'Finance Category')}
                value={kategori}
                onChange={setKategori}
                searchPlaceholder={t('Cari kategori transaksi...', 'Search category...')}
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
              {t('Deskripsi Transaksi *', 'Transaction Description *')}
            </label>
            <input
              type="text"
              required
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              placeholder={t(
                'Contoh: Beli kemasan plastik & stiker',
                'e.g. Packaging bags & stickers'
              )}
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nominal (IDR) *', 'Amount (IDR) *')}
              </label>
              <input
                type="number"
                min={1}
                required
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Metode', 'Method')}
              </label>
              <SearchableSelect
                ariaLabel={t('Metode Pembayaran Keuangan', 'Payment Method')}
                value={metode}
                onChange={setMetode}
                searchPlaceholder={t('Cari metode pembayaran...', 'Search payment method...')}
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
              {t('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
            >
              {editingEntry ? t('Simpan Perubahan', 'Save Changes') : t('Simpan Catatan', 'Save Entry')}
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
        title={t('Hapus Catatan Keuangan?', 'Delete Cash Entry?')}
        description={t(
          `Catatan "${deleteTarget?.deskripsi || ''}" senilai ${formatIDR(
            deleteTarget?.jumlah || 0
          )} akan dihapus dari buku kas.`,
          `Entry "${deleteTarget?.deskripsi || ''}" worth ${formatIDR(
            deleteTarget?.jumlah || 0
          )} will be removed from the cashbook.`
        )}
        confirmLabel={t('Hapus Catatan', 'Delete Entry')}
      />
    </div>
  );
};
