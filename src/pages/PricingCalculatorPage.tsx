import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  Layers,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { usePreferences } from '../context/PreferencesContext';
import { formatIDR, formatNumberID, generateId } from '../utils/formatters';
import { SearchableSelect } from '../components/ui/SearchableSelect';

interface CostComponent {
  id: string;
  nama: string;
  nominal: string;
}

interface FixedCostComponent {
  id: string;
  nama: string;
  nominal: string;
}

type CalcTab = 'profit' | 'bep' | 'grosir';

export const PricingCalculatorPage: React.FC = () => {
  const { data, updateProduct, notify } = useStore();
  const { t } = usePreferences();
  const [activeTab, setActiveTab] = useState<CalcTab>('profit');
  const [selectedProductId, setSelectedProductId] = useState('');

  // --- TAB 1: HITUNG LABA & MARGIN DARI HARGA JUAL SENDIRI ---
  const [costComponents, setCostComponents] = useState<CostComponent[]>(() => [
    { id: 'c_1', nama: t('Modal Bahan / Harga Beli Barang', 'Material / Purchase Cost'), nominal: '' },
    { id: 'c_2', nama: t('Kemasan, Label & Stiker', 'Packaging, Label & Sticker'), nominal: '' },
  ]);
  const [channelFeePct, setChannelFeePct] = useState('');
  const [discountPerUnit, setDiscountPerUnit] = useState('');
  const [sellingPriceInput, setSellingPriceInput] = useState('');

  // --- TAB 2: ANALISIS IMPAS (BEP) & TARGET BULANAN ---
  const [fixedCosts, setFixedCosts] = useState<FixedCostComponent[]>(() => [
    { id: 'fc_1', nama: t('Sewa Tempat / Operasional', 'Rent / Operations'), nominal: '' },
    { id: 'fc_2', nama: t('Listrik, Air & Internet', 'Electricity, Water & Internet'), nominal: '' },
  ]);
  const [targetMonthlyUnits, setTargetMonthlyUnits] = useState('100');

  // --- TAB 3: KALKULATOR GROSIR & PAKET BUNDLING ---
  const [bundleQty, setBundleQty] = useState('5');
  const [bundleInputMode, setBundleInputMode] = useState<'diskon' | 'manual'>('diskon');
  const [bundleDiscountPct, setBundleDiscountPct] = useState('10');
  const [bundleManualPrice, setBundleManualPrice] = useState('');

  const handleLoadProduct = (productId: string) => {
    setSelectedProductId(productId);
    const prod = data.products.find((p) => p.id === productId);
    if (!prod) return;

    setCostComponents([
      {
        id: generateId('c'),
        nama: `${t('Modal', 'Cost')} ${prod.nama}`,
        nominal: prod.hargaModal > 0 ? String(prod.hargaModal) : '',
      },
      {
        id: generateId('c'),
        nama: t('Kemasan & Operasional Tambahan', 'Packaging & Extra Ops'),
        nominal: '',
      },
    ]);
    setSellingPriceInput(prod.hargaJual > 0 ? String(prod.hargaJual) : '');
    const qtyNum = Math.max(2, Math.floor(Number(bundleQty) || 2));
    const totalBundle = prod.hargaJual * qtyNum;
    setBundleManualPrice(totalBundle > 0 ? String(totalBundle) : '');
  };

  // Hitung Tab 1: Profit & Margin
  const profitAnalysis = useMemo(() => {
    const totalModalUnit = costComponents.reduce(
      (sum, c) => sum + Math.max(0, Number(c.nominal) || 0),
      0
    );
    const grossPrice = Math.max(0, Number(sellingPriceInput) || 0);
    const discount = Math.min(grossPrice, Math.max(0, Number(discountPerUnit) || 0));
    const effectivePrice = Math.max(0, grossPrice - discount);
    const feePct = Math.min(50, Math.max(0, Number(channelFeePct) || 0));
    const channelFeeRp = Math.round(effectivePrice * (feePct / 100));
    const netReceived = effectivePrice - channelFeeRp;
    const netProfit = netReceived - totalModalUnit;

    const marginPct =
      effectivePrice > 0 ? Number(((netProfit / effectivePrice) * 100).toFixed(1)) : 0;
    const markupPct =
      totalModalUnit > 0 ? Number(((netProfit / totalModalUnit) * 100).toFixed(1)) : 0;

    const status: 'untung' | 'impas' | 'rugi' | 'kosong' =
      effectivePrice === 0 && totalModalUnit === 0
        ? 'kosong'
        : netProfit > 0
        ? 'untung'
        : netProfit === 0
        ? 'impas'
        : 'rugi';

    // Proporsi visual terhadap harga efektif
    const modalSharePct =
      effectivePrice > 0
        ? Math.min(100, Math.round((totalModalUnit / effectivePrice) * 100))
        : 0;
    const feeSharePct =
      effectivePrice > 0
        ? Math.min(100 - modalSharePct, Math.round((channelFeeRp / effectivePrice) * 100))
        : 0;
    const profitSharePct = Math.max(0, 100 - modalSharePct - feeSharePct);

    return {
      totalModalUnit,
      grossPrice,
      discount,
      effectivePrice,
      channelFeeRp,
      netReceived,
      netProfit,
      marginPct,
      markupPct,
      status,
      modalSharePct,
      feeSharePct,
      profitSharePct,
    };
  }, [channelFeePct, costComponents, discountPerUnit, sellingPriceInput]);

  // Hitung Tab 2: Analisis BEP & Target Bulanan
  const bepAnalysis = useMemo(() => {
    const totalFixedCost = fixedCosts.reduce(
      (sum, f) => sum + Math.max(0, Number(f.nominal) || 0),
      0
    );
    const contributionPerUnit = profitAnalysis.netProfit;
    const canBreakEven = contributionPerUnit > 0;
    const bepUnits = canBreakEven ? Math.ceil(totalFixedCost / contributionPerUnit) : 0;
    const bepRevenue = bepUnits * profitAnalysis.effectivePrice;

    const targetUnits = Math.max(0, Math.floor(Number(targetMonthlyUnits) || 0));
    const projectedRevenue = targetUnits * profitAnalysis.effectivePrice;
    const projectedGrossContribution = targetUnits * contributionPerUnit;
    const projectedNetProfit = projectedGrossContribution - totalFixedCost;

    const volumeScenarios = [
      Math.max(10, Math.round(targetUnits * 0.5)),
      bepUnits > 0 ? bepUnits : Math.max(25, Math.round(targetUnits * 0.75)),
      targetUnits,
      Math.round(targetUnits * 1.5),
      targetUnits * 2,
    ]
      .filter((v, idx, arr) => v > 0 && arr.indexOf(v) === idx)
      .sort((a, b) => a - b)
      .map((units) => {
        const omzet = units * profitAnalysis.effectivePrice;
        const labaBersih = units * contributionPerUnit - totalFixedCost;
        return { units, omzet, labaBersih, isBep: units === bepUnits };
      });

    return {
      totalFixedCost,
      contributionPerUnit,
      canBreakEven,
      bepUnits,
      bepRevenue,
      projectedRevenue,
      projectedNetProfit,
      volumeScenarios,
    };
  }, [fixedCosts, profitAnalysis.effectivePrice, profitAnalysis.netProfit, targetMonthlyUnits]);

  // Hitung Tab 3: Grosir & Paket
  const wholesaleAnalysis = useMemo(() => {
    const qty = Math.max(2, Math.floor(Number(bundleQty) || 2));
    const unitNormalPrice = profitAnalysis.grossPrice;
    const normalBundleTotal = unitNormalPrice * qty;
    const totalBundleModal = profitAnalysis.totalModalUnit * qty;
    const discountPctNum = Math.min(90, Math.max(0, Number(bundleDiscountPct) || 0));
    const channelFeeNum = Math.min(50, Math.max(0, Number(channelFeePct) || 0));

    const totalBundlePrice =
      bundleInputMode === 'diskon'
        ? Math.round(normalBundleTotal * (1 - discountPctNum / 100))
        : Math.max(0, Number(bundleManualPrice) || 0);

    const effectiveUnitPrice = Math.round(totalBundlePrice / qty);
    const buyerSavings = Math.max(0, normalBundleTotal - totalBundlePrice);
    const channelFeeBundle = Math.round(totalBundlePrice * (channelFeeNum / 100));
    const netBundleProfit = totalBundlePrice - channelFeeBundle - totalBundleModal;
    const bundleMarginPct =
      totalBundlePrice > 0 ? Number(((netBundleProfit / totalBundlePrice) * 100).toFixed(1)) : 0;

    return {
      qty,
      normalBundleTotal,
      totalBundlePrice,
      effectiveUnitPrice,
      buyerSavings,
      totalBundleModal,
      channelFeeBundle,
      netBundleProfit,
      bundleMarginPct,
    };
  }, [
    bundleDiscountPct,
    bundleInputMode,
    bundleManualPrice,
    bundleQty,
    channelFeePct,
    profitAnalysis.grossPrice,
    profitAnalysis.totalModalUnit,
  ]);

  const addCostRow = () => {
    setCostComponents((prev) => [
      ...prev,
      { id: generateId('c'), nama: t('Biaya Tambahan', 'Additional Cost'), nominal: '' },
    ]);
  };

  const addFixedCostRow = () => {
    setFixedCosts((prev) => [
      ...prev,
      { id: generateId('fc'), nama: t('Biaya Tetap Lainnya', 'Other Fixed Cost'), nominal: '' },
    ]);
  };

  const handleApplyToProduct = () => {
    if (!selectedProductId) {
      notify(
        'warning',
        t(
          'Pilih produk di dropdown atas untuk menyimpan perubahan harga',
          'Select a product in the dropdown above to save price changes'
        )
      );
      return;
    }
    const prod = data.products.find((p) => p.id === selectedProductId);
    if (!prod) return;
    updateProduct(prod.id, {
      hargaJual: profitAnalysis.grossPrice,
      hargaModal: profitAnalysis.totalModalUnit,
    });
    notify(
      'success',
      t(`Data harga ${prod.nama} diperbarui`, `Price data for ${prod.nama} updated`),
      `${t('Modal', 'Cost')} ${formatIDR(profitAnalysis.totalModalUnit)} · ${t(
        'Harga jual',
        'Selling price'
      )} ${formatIDR(profitAnalysis.grossPrice)}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Kalkulator Harga, Margin & Titik Impas', 'Pricing, Margin & Break-Even Calculator')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Hitung rincian modal, potongan channel penjualan, margin keuntungan, titik impas (BEP), dan paket grosir berdasarkan angka yang Anda tentukan sendiri.',
              'Calculate unit cost breakdown, sales channel fees, profit margin, break-even point (BEP), and wholesale bundles from your own numbers.'
            )}
          </p>
        </div>

        {/* Pilih Produk Katalog */}
        <div className="w-full sm:w-72 shrink-0">
          <SearchableSelect
            ariaLabel={t('Muat data dari produk katalog', 'Load data from catalog product')}
            value={selectedProductId}
            onChange={handleLoadProduct}
            placeholder={t('Input manual / Muat dari produk katalog', 'Manual input / Load from catalog')}
            searchPlaceholder={t('Cari nama produk atau SKU...', 'Search product name or SKU...')}
            emptyText={t('Produk tidak ditemukan.', 'Product not found.')}
            options={[
              {
                value: '',
                label: t('Input manual / Muat dari produk katalog', 'Manual input / Load from catalog'),
              },
              ...data.products.map((p) => ({
                value: p.id,
                label: p.nama,
                sublabel: `${t('Modal:', 'Cost:')} ${formatIDR(p.hargaModal)} · ${t('Jual:', 'Sell:')} ${formatIDR(p.hargaJual)}`,
                keywords: `${p.sku || ''} ${p.kategori || ''}`,
              })),
            ]}
          />
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-1.5 inline-flex flex-wrap gap-1 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
        <button
          type="button"
          onClick={() => setActiveTab('profit')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'profit'
              ? 'bg-[#15803D] text-white shadow-xs'
              : 'text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5]'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>{t('1. Hitung Laba & Margin', '1. Profit & Margin')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bep')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'bep'
              ? 'bg-[#15803D] text-white shadow-xs'
              : 'text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5]'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          <span>{t('2. Analisis Impas (BEP)', '2. Break-Even (BEP)')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('grosir')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'grosir'
              ? 'bg-[#15803D] text-white shadow-xs'
              : 'text-[#5D677B] hover:text-[#182230] hover:bg-[#F4F8F5]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>{t('3. Kalkulator Grosir & Paket', '3. Wholesale & Bundles')}</span>
        </button>
      </div>

      {/* TAB 1: HITUNG LABA & MARGIN */}
      {activeTab === 'profit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Kolom Kiri: Komponen Biaya & Harga Jual */}
          <div className="lg:col-span-6 bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EBE8]">
              <div>
                <h3 className="text-sm font-bold text-[#182230]">
                  {t('Rincian Modal per Unit', 'Unit Cost Breakdown')}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t(
                    'Tambahkan seluruh komponen bahan, kemasan, atau biaya produksi satuan.',
                    'Add all material, packaging, or per-unit production costs.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={addCostRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Baris Biaya', 'Add Cost')}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {costComponents.map((comp) => (
                <div key={comp.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={comp.nama}
                    onChange={(e) =>
                      setCostComponents((prev) =>
                        prev.map((c) =>
                          c.id === comp.id ? { ...c, nama: e.target.value } : c
                        )
                      )
                    }
                    placeholder={t('Nama komponen biaya', 'Cost component name')}
                    className="flex-1 px-3 py-2 text-xs sm:text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={comp.nominal}
                    onChange={(e) =>
                      setCostComponents((prev) =>
                        prev.map((c) =>
                          c.id === comp.id ? { ...c, nominal: e.target.value } : c
                        )
                      )
                    }
                    placeholder="0"
                    className="w-32 px-3 py-2 text-xs sm:text-sm font-mono text-right border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
                  />
                  {costComponents.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCostComponents((prev) => prev.filter((c) => c.id !== comp.id))
                      }
                      aria-label={`${t('Hapus', 'Remove')} ${comp.nama}`}
                      className="p-2 text-[#5D677B]/75 hover:text-[#EF5350] rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E8EBF2] text-sm">
              <span className="font-semibold text-[#5D677B]">
                {t('Total Modal per Unit', 'Total Cost per Unit')}
              </span>
              <span className="font-mono tabular-nums font-bold text-[#182230]">
                {formatIDR(profitAnalysis.totalModalUnit)}
              </span>
            </div>

            {/* Harga Jual & Potongan Channel */}
            <div className="pt-4 border-t border-[#E8EBF2] space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#182230] mb-1.5">
                  {t('Harga Jual yang Anda Tetapkan (IDR)', 'Your Selling Price (IDR)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={sellingPriceInput}
                  onChange={(e) => setSellingPriceInput(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 text-base font-mono font-bold text-[#182230] border border-[#CBD5E1] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5D677B] mb-1">
                    {t('Biaya Admin / Channel (%)', 'Admin / Channel Fee (%)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.1}
                    value={channelFeePct}
                    onChange={(e) => setChannelFeePct(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {[
                      { label: t('Tunai 0%', 'Cash 0%'), val: 0 },
                      { label: 'QRIS 0.7%', val: 0.7 },
                      { label: 'Admin 6%', val: 6 },
                      { label: t('Ojol 20%', 'Delivery 20%'), val: 20 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setChannelFeePct(preset.val === 0 ? '' : String(preset.val))}
                        className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                          (Number(channelFeePct) || 0) === preset.val
                            ? 'bg-[#15803D] text-white border-[#15803D]'
                            : 'bg-slate-50 text-[#5D677B] border-[#E8EBF2] hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5D677B] mb-1">
                    {t('Diskon / Potongan Promo (IDR)', 'Discount / Promo Deduction (IDR)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={discountPerUnit}
                    onChange={(e) => setDiscountPerUnit(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
                  />
                  <p className="text-[11px] text-[#5D677B] mt-1.5">
                    {t('Harga efektif dibayar pembeli:', 'Effective price paid by buyer:')}{' '}
                    <span className="font-mono font-semibold text-[#182230]">
                      {formatIDR(profitAnalysis.effectivePrice)}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Hasil Perhitungan Laba & Margin */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#5D677B]">
                    {t('Laba Bersih per Unit Terjual', 'Net Profit per Unit Sold')}
                  </p>
                  <p
                    className={`text-3xl sm:text-4xl font-bold font-mono tabular-nums mt-2 ${
                      profitAnalysis.status === 'rugi'
                        ? 'text-[#EF5350]'
                        : profitAnalysis.status === 'untung'
                        ? 'text-[#16A36A]'
                        : 'text-[#182230]'
                    }`}
                  >
                    {formatIDR(profitAnalysis.netProfit)}
                  </p>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                    profitAnalysis.status === 'rugi'
                      ? 'bg-[#FEF2F2] text-[#EF5350] border border-[#FECACA]'
                      : profitAnalysis.status === 'untung'
                      ? 'bg-[#E8F8F0] text-[#15803D] border border-[#BBF7D0]'
                      : 'bg-[#F4F8F5] text-[#5D677B]'
                  }`}
                >
                  {profitAnalysis.status === 'rugi'
                    ? t('Rugi', 'Loss')
                    : profitAnalysis.status === 'untung'
                    ? t('Untung', 'Profit')
                    : profitAnalysis.status === 'impas'
                    ? t('Impas (0)', 'Break-even (0)')
                    : t('Masukkan Angka', 'Enter Numbers')}
                </span>
              </div>

              {profitAnalysis.status === 'rugi' && (
                <div className="mt-4 pt-3.5 border-t border-[#E6EBE8] flex items-start gap-2.5 text-xs text-[#B91C1C]">
                  <span className="w-7 h-7 rounded-lg bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                  <span className="leading-relaxed pt-0.5">
                    {t(
                      'Harga jual setelah diskon & biaya admin lebih rendah dari total modal. Setiap penjualan akan mengurangi kas sebesar ',
                      'Selling price after discount & channel fee is below total cost. Each sale reduces cash by '
                    )}
                    <strong className="font-mono">{formatIDR(Math.abs(profitAnalysis.netProfit))}</strong>.
                  </span>
                </div>
              )}

              {/* Metrik Rincian */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-[#E6EBE8]">
                <div>
                  <p className="text-[11px] text-[#5D677B]">{t('Margin Bersih', 'Net Margin')}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#182230] mt-0.5">
                    {profitAnalysis.marginPct}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5D677B]">{t('Markup Modal', 'Cost Markup')}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#182230] mt-0.5">
                    {profitAnalysis.markupPct}%
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5D677B]">{t('Potongan Admin', 'Channel Fee')}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#182230] mt-0.5">
                    {formatIDR(profitAnalysis.channelFeeRp)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#5D677B]">{t('Masuk ke Kas', 'Net Received')}</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#182230] mt-0.5">
                    {formatIDR(profitAnalysis.netReceived)}
                  </p>
                </div>
              </div>

              {/* Proporsi Struktur Harga */}
              {profitAnalysis.effectivePrice > 0 && (
                <div className="mt-6 pt-5 border-t border-[#E8EBF2] space-y-2">
                  <div className="flex justify-between text-xs text-[#5D677B]">
                    <span>
                      {t('Komposisi Harga Efektif', 'Effective Price Composition')} (
                      {formatIDR(profitAnalysis.effectivePrice)})
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-md bg-slate-100 overflow-hidden flex">
                    <div
                      style={{ width: `${profitAnalysis.modalSharePct}%` }}
                      className="bg-[#0F3D2E] h-full"
                      title={`${t('Modal', 'Cost')}: ${profitAnalysis.modalSharePct}%`}
                    />
                    <div
                      style={{ width: `${profitAnalysis.feeSharePct}%` }}
                      className="bg-amber-500 h-full"
                      title={`${t('Biaya Admin', 'Admin Fee')}: ${profitAnalysis.feeSharePct}%`}
                    />
                    <div
                      style={{ width: `${profitAnalysis.profitSharePct}%` }}
                      className="bg-[#16A34A] h-full"
                      title={`${t('Laba Bersih', 'Net Profit')}: ${profitAnalysis.profitSharePct}%`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 text-[11px] text-[#5D677B] pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#0F3D2E]" />
                      {t('Modal', 'Cost')} ({profitAnalysis.modalSharePct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                      {t('Biaya Admin', 'Admin Fee')} ({profitAnalysis.feeSharePct}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#16A34A]" />
                      {t('Laba', 'Profit')} ({profitAnalysis.profitSharePct}%)
                    </span>
                  </div>
                </div>
              )}

              {selectedProductId && (
                <div className="mt-6 pt-4 border-t border-[#E8EBF2] flex justify-end">
                  <button
                    type="button"
                    onClick={handleApplyToProduct}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {t(
                        'Simpan Modal & Harga Jual ke Produk',
                        'Save Cost & Selling Price to Product'
                      )}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ANALISIS IMPAS (BEP) & TARGET BULANAN */}
      {activeTab === 'bep' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6EBE8]">
              <div>
                <h3 className="text-sm font-bold text-[#182230]">
                  {t('Biaya Tetap Usaha per Bulan', 'Monthly Fixed Costs')}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t(
                    'Biaya rutin bulanan yang tetap keluar meski penjualan sepi.',
                    'Recurring monthly expenses incurred regardless of sales volume.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={addFixedCostRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('Tambah', 'Add')}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {fixedCosts.map((fc) => (
                <div key={fc.id} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={fc.nama}
                    onChange={(e) =>
                      setFixedCosts((prev) =>
                        prev.map((x) => (x.id === fc.id ? { ...x, nama: e.target.value } : x))
                      )
                    }
                    className="flex-1 px-3 py-2 text-xs sm:text-sm border border-[#E8EBF2] rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={fc.nominal}
                    onChange={(e) =>
                      setFixedCosts((prev) =>
                        prev.map((x) =>
                          x.id === fc.id ? { ...x, nominal: e.target.value } : x
                        )
                      )
                    }
                    placeholder="0"
                    className="w-32 px-3 py-2 text-xs sm:text-sm font-mono text-right border border-[#E8EBF2] rounded-lg"
                  />
                  {fixedCosts.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFixedCosts((prev) => prev.filter((x) => x.id !== fc.id))
                      }
                      aria-label={`${t('Hapus', 'Remove')} ${fc.nama}`}
                      className="p-2 text-[#5D677B]/75 hover:text-[#EF5350] rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#E8EBF2] space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Total Biaya Tetap / Bulan', 'Total Fixed Cost / Month')}</span>
                <span className="font-mono font-bold text-[#182230]">
                  {formatIDR(bepAnalysis.totalFixedCost)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[#5D677B]">
                <span>{t('Kontribusi Laba per Unit (dari Tab 1)', 'Profit Contribution per Unit (from Tab 1)')}</span>
                <span className="font-mono font-semibold text-[#182230]">
                  {formatIDR(bepAnalysis.contributionPerUnit)}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E8EBF2]">
              <label className="block text-xs font-bold text-[#182230] mb-1.5">
                {t('Target Volume Penjualan per Bulan (Unit)', 'Monthly Sales Volume Target (Units)')}
              </label>
              <input
                type="number"
                min={0}
                value={targetMonthlyUnits}
                onChange={(e) => setTargetMonthlyUnits(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
                <p className="text-xs font-semibold text-[#5D677B]">{t('Titik Impas (BEP Unit)', 'Break-Even (BEP Units)')}</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] mt-2">
                  {bepAnalysis.canBreakEven
                    ? `${formatNumberID(bepAnalysis.bepUnits)} ${t('unit', 'units')}`
                    : t('Belum tercapai', 'Not reached')}
                </p>
                <p className="text-[11px] text-[#5D677B] mt-1">{t('Minimal terjual tiap bulan', 'Minimum sold per month')}</p>
              </div>
              <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
                <p className="text-xs font-semibold text-[#5D677B]">{t('BEP Omzet Bulanan', 'Monthly BEP Revenue')}</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] mt-2">
                  {bepAnalysis.canBreakEven ? formatIDR(bepAnalysis.bepRevenue) : '-'}
                </p>
                <p className="text-[11px] text-[#5D677B] mt-1">{t('Omzet minimal balik modal', 'Minimum revenue to break even')}</p>
              </div>
              <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] hover:border-[#D0DFD5] transition-all">
                <p className="text-xs font-semibold text-[#5D677B]">
                  {t('Proyeksi Laba', 'Projected Profit')} ({formatNumberID(Math.max(0, Math.floor(Number(targetMonthlyUnits) || 0)))} {t('unit', 'units')})
                </p>
                <p
                  className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                    bepAnalysis.projectedNetProfit >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                  }`}
                >
                  {formatIDR(bepAnalysis.projectedNetProfit)}
                </p>
                <p className="text-[11px] text-[#5D677B] mt-1">{t('Setelah potong biaya tetap', 'After fixed costs')}</p>
              </div>
            </div>

            <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
              <div className="px-5 py-4 border-b border-[#E6EBE8]">
                <h3 className="text-sm font-bold text-[#182230]">
                  {t('Simulasi Volume Penjualan Bulanan', 'Monthly Sales Volume Simulation')}
                </h3>
                <p className="text-xs text-[#5D677B] mt-0.5">
                  {t(
                    'Perbandingan omzet dan hasil bersih setelah biaya tetap berdasarkan jumlah penjualan.',
                    'Comparison of revenue and net profit after fixed costs by sales volume.'
                  )}
                </p>
              </div>
              {!bepAnalysis.canBreakEven ? (
                <p className="p-6 text-xs text-[#5D677B]">
                  {t(
                    'Isi harga jual lebih besar dari modal di Tab 1 terlebih dahulu agar proyeksi volume penjualan dapat dihitung.',
                    'Set a selling price higher than unit cost in Tab 1 first so volume projections can be calculated.'
                  )}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                        <th className="py-3 px-4">{t('Volume Terjual', 'Volume Sold')}</th>
                        <th className="py-3 px-4 text-right">{t('Omzet Kotor', 'Gross Revenue')}</th>
                        <th className="py-3 px-4 text-right">{t('Laba / Rugi Bersih', 'Net Profit / Loss')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6EBE8]">
                      {bepAnalysis.volumeScenarios.map((row) => {
                        const targetNum = Math.max(0, Math.floor(Number(targetMonthlyUnits) || 0));
                        return (
                        <tr
                          key={row.units}
                          className={row.units === targetNum ? 'bg-[#E8F8F0]/70' : ''}
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-[#182230]">
                            {formatNumberID(row.units)} {t('unit', 'units')}
                            {row.isBep && (
                              <span className="ml-2 text-[11px] font-sans text-[#5D677B]">
                                · {t('Titik Impas', 'Break-Even')}
                              </span>
                            )}
                            {row.units === targetNum && (
                              <span className="ml-2 text-[11px] font-sans text-[#15803D]">
                                · {t('Target Anda', 'Your Target')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-[#182230]">
                            {formatIDR(row.omzet)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                              row.labaBersih >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                            }`}
                          >
                            {formatIDR(row.labaBersih)}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KALKULATOR GROSIR & PAKET */}
      {activeTab === 'grosir' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-4">
            <div className="pb-3 border-b border-[#E6EBE8]">
              <h3 className="text-sm font-bold text-[#182230]">
                {t('Pengaturan Paket / Harga Grosir', 'Bundle / Wholesale Price Setup')}
              </h3>
              <p className="text-xs text-[#5D677B] mt-0.5">
                {t(
                  'Hitung sisa keuntungan jika Anda menjual paket bundling atau harga reseller.',
                  'Calculate net profit when offering bundle deals or reseller pricing.'
                )}
              </p>
            </div>

            <div className="text-xs py-3 border-b border-[#E6EBE8] space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Modal Satuan (dari Tab 1):', 'Unit Cost (from Tab 1):')}</span>
                <span className="font-mono font-semibold text-[#182230]">
                  {formatIDR(profitAnalysis.totalModalUnit)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Harga Eceran Satuan (dari Tab 1):', 'Retail Unit Price (from Tab 1):')}</span>
                <span className="font-mono font-semibold text-[#182230]">
                  {formatIDR(profitAnalysis.grossPrice)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1">
                {t('Jumlah Unit per Paket / Minimal Beli Grosir', 'Units per Bundle / Wholesale Min. Qty')}
              </label>
              <input
                type="number"
                min={2}
                value={bundleQty}
                onChange={(e) => setBundleQty(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F7F8FC] border border-[#E8EBF2] rounded-lg">
              <button
                type="button"
                onClick={() => setBundleInputMode('diskon')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md ${
                  bundleInputMode === 'diskon'
                    ? 'bg-white text-[#15803D] shadow-xs'
                    : 'text-[#5D677B]'
                }`}
              >
                {t('Potongan Diskon (%)', 'Discount (%)')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBundleInputMode('manual');
                  if (!bundleManualPrice && wholesaleAnalysis.totalBundlePrice > 0) {
                    setBundleManualPrice(String(wholesaleAnalysis.totalBundlePrice));
                  }
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md ${
                  bundleInputMode === 'manual'
                    ? 'bg-white text-[#15803D] shadow-xs'
                    : 'text-[#5D677B]'
                }`}
              >
                {t('Input Harga Paket (Rp)', 'Manual Bundle Price (Rp)')}
              </button>
            </div>

            {bundleInputMode === 'diskon' ? (
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1">
                  {t('Diskon Pembelian Grosir / Paket (%)', 'Wholesale / Bundle Discount (%)')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={bundleDiscountPct}
                  onChange={(e) => setBundleDiscountPct(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1">
                  {t('Harga Total per Paket yang Anda Tetapkan (IDR)', 'Your Total Bundle Price (IDR)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={bundleManualPrice}
                  onChange={(e) => setBundleManualPrice(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E8EBF2] rounded-lg"
                />
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-[0_2px_10px_rgba(15,61,46,0.035)] space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-4 pb-5 border-b border-[#E6EBE8]">
              <div>
                <p className="text-xs font-semibold text-[#5D677B]">
                  {t('Total Harga Paket', 'Total Bundle Price')} ({wholesaleAnalysis.qty} {t('unit', 'units')})
                </p>
                <p className="text-3xl font-bold font-mono tabular-nums text-[#182230] mt-1">
                  {formatIDR(wholesaleAnalysis.totalBundlePrice)}
                </p>
                <p className="text-xs text-[#5D677B] mt-1">
                  {t('Harga efektif per unit:', 'Effective price per unit:')}{' '}
                  <span className="font-mono font-semibold text-[#182230]">
                    {formatIDR(wholesaleAnalysis.effectiveUnitPrice)}
                  </span>
                  {wholesaleAnalysis.buyerSavings > 0 && (
                    <span className="text-[#16A36A] ml-2">
                      · {t('Pembeli hemat', 'Buyer saves')} {formatIDR(wholesaleAnalysis.buyerSavings)}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Total Modal Paket', 'Total Bundle Cost')}</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-1">
                  {formatIDR(wholesaleAnalysis.totalBundleModal)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">
                  {t('Potongan Admin', 'Channel Fee')} ({Number(channelFeePct) || 0}%)
                </p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#182230] mt-1">
                  {formatIDR(wholesaleAnalysis.channelFeeBundle)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Laba Bersih per Paket', 'Net Profit per Bundle')}</p>
                <p
                  className={`text-lg font-bold font-mono tabular-nums mt-1 ${
                    wholesaleAnalysis.netBundleProfit >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                  }`}
                >
                  {formatIDR(wholesaleAnalysis.netBundleProfit)} ({wholesaleAnalysis.bundleMarginPct}%)
                </p>
              </div>
            </div>

            {wholesaleAnalysis.netBundleProfit < 0 && (
              <div className="pt-4 border-t border-[#E6EBE8] flex items-start gap-2.5 text-xs text-[#B91C1C]">
                <span className="w-7 h-7 rounded-lg bg-[#FEF2F2] text-[#EF5350] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </span>
                <span className="leading-relaxed pt-0.5">
                  {t(
                    'Potongan harga grosir melebihi batas modal. Naikkan harga paket atau kurangi persentase diskon agar tidak rugi.',
                    'Wholesale discount exceeds your cost floor. Increase bundle price or reduce discount percentage to avoid losses.'
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
