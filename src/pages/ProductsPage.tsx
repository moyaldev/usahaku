import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Edit2,
  History,
  Package,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product, StockHistory } from '../types/business';
import { formatDateTimeID, formatIDR } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { usePreferences } from '../context/PreferencesContext';

export const ProductsPage: React.FC = () => {
  const {
    data,
    lowStockProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    updateStockHistoryNote,
    deleteStockHistory,
    clearStockHistory,
  } = useStore();
  const { t } = usePreferences();

  const [activeTab, setActiveTab] = useState<'katalog' | 'riwayat'>('katalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Modal Tambah/Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sku, setSku] = useState('');
  const [nama, setNama] = useState('');
  const [kategori, setKategori] = useState('');
  const [hargaModal, setHargaModal] = useState('');
  const [hargaJual, setHargaJual] = useState('');
  const [stok, setStok] = useState('');
  const [stokMinimum, setStokMinimum] = useState(String(data.profile.batasStokMenipisDefault));
  const [satuan, setSatuan] = useState('pcs');

  // Modal Penyesuaian Stok
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustNewStock, setAdjustNewStock] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  // Modal Hapus Produk & Riwayat Stok
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [editingHistory, setEditingHistory] = useState<StockHistory | null>(null);
  const [editingHistoryNote, setEditingHistoryNote] = useState('');
  const [deleteHistoryTarget, setDeleteHistoryTarget] = useState<StockHistory | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(['Semua']);
    data.products.forEach((p) => {
      if (p.kategori) set.add(p.kategori);
    });
    return Array.from(set);
  }, [data.products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (onlyLowStock && p.stok > p.stokMinimum) return false;
      if (categoryFilter !== 'Semua' && p.kategori !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.nama.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.kategori.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, data.products, onlyLowStock, search]);

  const openAddModal = () => {
    setEditingProduct(null);
    setSku('');
    setNama('');
    setKategori('');
    setHargaModal('');
    setHargaJual('');
    setStok('');
    setStokMinimum(
      data.profile.batasStokMenipisDefault > 0 ? String(data.profile.batasStokMenipisDefault) : ''
    );
    setSatuan('pcs');
    setIsFormOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setSku(prod.sku);
    setNama(prod.nama);
    setKategori(prod.kategori);
    setHargaModal(prod.hargaModal > 0 ? String(prod.hargaModal) : '');
    setHargaJual(prod.hargaJual > 0 ? String(prod.hargaJual) : '');
    setStok(prod.stok > 0 ? String(prod.stok) : '');
    setStokMinimum(prod.stokMinimum > 0 ? String(prod.stokMinimum) : '');
    setSatuan(prod.satuan);
    setIsFormOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      sku: sku.trim(),
      nama: nama.trim(),
      kategori: kategori.trim() || 'Umum',
      hargaModal: Math.max(0, Number(hargaModal) || 0),
      hargaJual: Math.max(0, Number(hargaJual) || 0),
      stok: Math.max(0, Math.floor(Number(stok) || 0)),
      stokMinimum: Math.max(0, Math.floor(Number(stokMinimum) || 0)),
      satuan: satuan.trim() || 'pcs',
    };

    const res = editingProduct
      ? updateProduct(editingProduct.id, payload)
      : addProduct(payload);

    if (res.ok) {
      setIsFormOpen(false);
    }
  };

  const openAdjustModal = (prod: Product) => {
    setAdjustTarget(prod);
    setAdjustNewStock(prod.stok > 0 ? String(prod.stok) : '');
    setAdjustNotes('');
  };

  const handleConfirmAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const res = adjustStock(
      adjustTarget.id,
      Math.max(0, Math.floor(Number(adjustNewStock) || 0)),
      adjustNotes
    );
    if (res.ok) {
      setAdjustTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Manajemen Produk & Stok', 'Product & Inventory Management')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Pantau harga modal, harga jual, batas stok minimum, dan riwayat keluar-masuk barang.',
              'Track cost price, selling price, minimum stock alerts, and stock movement history.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Tambah Produk', 'Add Product')}</span>
        </button>
      </div>

      {/* Dropdown Stok Menipis */}
      {lowStockProducts.length > 0 && (
        <CollapsibleCard
          title={t('Daftar Stok Menipis', 'Low Stock Items')}
          subtitle={t(
            'Klik untuk melihat produk yang perlu segera di-restok',
            'Click to inspect products needing immediate restock'
          )}
          countLabel={`${lowStockProducts.length} ${t('produk', 'items')}`}
          tone="warning"
          defaultOpen={false}
          icon={<AlertTriangle className="w-4 h-4 text-[#D97706]" />}
          headerAction={
            <button
              type="button"
              onClick={() => {
                setActiveTab('katalog');
                setOnlyLowStock((prev) => !prev);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D1FAE5] rounded-xl transition-colors whitespace-nowrap"
            >
              {onlyLowStock ? t('Tampilkan Semua', 'Show All') : t('Filter di Tabel', 'Filter Table')}
            </button>
          }
        >
          <ul className="divide-y divide-[#E6EBE8]">
            {lowStockProducts.map((prod) => (
              <li
                key={prod.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#182230] truncate">{prod.nama}</p>
                  <p className="text-xs text-[#5D677B]">
                    {prod.kategori} · {t('Batas minimum', 'Minimum limit')} {prod.stokMinimum}{' '}
                    {prod.satuan}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-mono tabular-nums font-bold ${
                      prod.stok <= 0 ? 'text-[#DC2626]' : 'text-[#B45309]'
                    }`}
                  >
                    {t('Sisa', 'Left')} {prod.stok} {prod.satuan}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAdjustModal(prod)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#182230] bg-[#F4F8F5] hover:bg-[#E8F8F0] border border-[#E6EBE8] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {t('Sesuaikan Stok', 'Adjust Stock')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </CollapsibleCard>
      )}

      {/* Tabs + Search */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start">
          <button
            type="button"
            onClick={() => setActiveTab('katalog')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'katalog'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>
              {t('Daftar Produk', 'Product Catalog')} ({data.products.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('riwayat')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'riwayat'
                ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                : 'text-[#5D677B] hover:text-[#182230]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>
              {t('Riwayat Perubahan Stok', 'Stock History')} ({data.stockHistory.length})
            </span>
          </button>
        </div>

        {activeTab === 'katalog' ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:justify-end">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-[#5D677B]/75 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Cari nama produk atau SKU...', 'Search product name or SKU...')}
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
              />
            </div>
            <SearchableSelect
              className="w-full sm:w-52"
              ariaLabel={t('Filter kategori produk', 'Filter product category')}
              value={categoryFilter}
              onChange={setCategoryFilter}
              searchPlaceholder={t('Cari kategori produk...', 'Search category...')}
              options={categories.map((cat) => ({
                value: cat,
                label: `${t('Kategori', 'Category')}: ${cat === 'Semua' ? t('Semua', 'All') : cat}`,
              }))}
            />
          </div>
        ) : (
          data.stockHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearHistory(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#EF5350] bg-[#FDECEC] border border-[#F8CACA] hover:bg-red-100 rounded-lg transition-colors self-start lg:self-auto whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('Bersihkan Semua Riwayat', 'Clear All History')}</span>
            </button>
          )
        )}
      </div>

      {/* Content */}
      {activeTab === 'katalog' ? (
        filteredProducts.length === 0 ? (
          <EmptyState
            icon={Package}
            title={t('Belum ada produk', 'No products yet')}
            description={
              data.products.length === 0
                ? t(
                    'Tambahkan produk pertama Anda lengkap dengan harga modal, harga jual, dan jumlah stok.',
                    'Add your first product with cost price, selling price, and initial stock.'
                  )
                : t(
                    'Tidak ada produk yang cocok dengan filter atau pencarian saat ini.',
                    'No products match your current filter or search.'
                  )
            }
            actionLabel={t('Tambah Produk', 'Add Product')}
            onAction={openAddModal}
          />
        ) : (
          <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                    <th className="py-3 px-4">{t('Produk & SKU', 'Product & SKU')}</th>
                    <th className="py-3 px-4">{t('Kategori', 'Category')}</th>
                    <th className="py-3 px-4 text-right">{t('Harga Modal', 'Cost Price')}</th>
                    <th className="py-3 px-4 text-right">{t('Harga Jual', 'Selling Price')}</th>
                    <th className="py-3 px-4 text-right">{t('Untung / Unit', 'Profit / Unit')}</th>
                    <th className="py-3 px-4 text-right">{t('Stok', 'Stock')}</th>
                    <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EBF2] text-sm">
                  {filteredProducts.map((prod) => {
                    const profitUnit = prod.hargaJual - prod.hargaModal;
                    const marginPct =
                      prod.hargaJual > 0 ? Math.round((profitUnit / prod.hargaJual) * 100) : 0;
                    const isOut = prod.stok <= 0;
                    const isLow = prod.stok > 0 && prod.stok <= prod.stokMinimum;

                    return (
                      <tr key={prod.id} className="hover:bg-[#F7F8FC] transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#182230]">{prod.nama}</p>
                          <p className="text-xs text-[#5D677B] font-mono">
                            {prod.sku} · {t('Satuan', 'Unit')} {prod.satuan}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-[#5D677B] whitespace-nowrap">
                          {prod.kategori}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#5D677B] whitespace-nowrap">
                          {formatIDR(prod.hargaModal)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                          {formatIDR(prod.hargaJual)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={profitUnit >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'}>
                            {formatIDR(profitUnit)}
                          </span>
                          <span className="text-xs text-[#5D677B]/75 ml-1">({marginPct}%)</span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <p
                            className={`font-mono tabular-nums font-semibold ${
                              isOut
                                ? 'text-[#EF5350]'
                                : isLow
                                ? 'text-amber-700'
                                : 'text-[#182230]'
                            }`}
                          >
                            {prod.stok} {prod.satuan}
                          </p>
                          <p className="text-[11px] text-[#5D677B]">
                            {isOut
                              ? t('Stok habis', 'Out of stock')
                              : isLow
                              ? `${t('Menipis', 'Low')} (min ${prod.stokMinimum})`
                              : `${t('Aman', 'Safe')} (min ${prod.stokMinimum})`}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(prod)}
                              title={t('Sesuaikan stok manual', 'Adjust stock manually')}
                              aria-label={`${t('Sesuaikan stok', 'Adjust stock')} ${prod.nama}`}
                              className="p-2 text-[#5D677B] hover:text-[#15803D] hover:bg-[#E8F8F0] rounded-lg transition-colors"
                            >
                              <ArrowUpDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(prod)}
                              aria-label={`Edit ${prod.nama}`}
                              className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(prod)}
                              aria-label={`${t('Hapus', 'Delete')} ${prod.nama}`}
                              className="p-2 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : data.stockHistory.length === 0 ? (
        <EmptyState
          icon={History}
          title={t('Belum ada riwayat pergerakan stok', 'No stock movement history yet')}
          description={t(
            'Riwayat stok tercatat otomatis saat ada penjualan, pembelian, atau penyesuaian manual.',
            'Stock movements are recorded automatically on sales, purchases, or manual adjustments.'
          )}
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">{t('Waktu', 'Time')}</th>
                  <th className="py-3 px-4">{t('Produk', 'Product')}</th>
                  <th className="py-3 px-4">{t('Jenis', 'Type')}</th>
                  <th className="py-3 px-4 text-right">{t('Perubahan', 'Change')}</th>
                  <th className="py-3 px-4 text-right">{t('Stok Akhir', 'Final Stock')}</th>
                  <th className="py-3 px-4">{t('Referensi & Catatan', 'Reference & Notes')}</th>
                  <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {data.stockHistory.map((h) => {
                  const tipeLabel =
                    h.tipe === 'masuk'
                      ? t('Stok Masuk', 'Stock In')
                      : h.tipe === 'keluar'
                      ? t('Penjualan', 'Sale')
                      : h.tipe === 'retur_batal'
                      ? t('Batal Jual', 'Cancelled Sale')
                      : t('Penyesuaian', 'Adjustment');
                  const delta = h.stokSesudah - h.stokSebelum;
                  return (
                    <tr key={h.id} className="hover:bg-[#F7F8FC]">
                      <td className="py-3 px-4 text-xs text-[#5D677B] whitespace-nowrap font-mono">
                        {formatDateTimeID(h.tanggal)}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#182230]">{h.productName}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            delta >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'
                          }`}
                        >
                          {tipeLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                        <span className={delta >= 0 ? 'text-[#16A36A]' : 'text-[#EF5350]'}>
                          {delta >= 0 ? `+${delta}` : delta}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#182230] whitespace-nowrap">
                        {h.stokSesudah}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5D677B]">
                        <span className="font-mono font-medium text-[#182230]">{h.referensi}</span> ·{' '}
                        {h.catatan}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingHistory(h);
                              setEditingHistoryNote(h.catatan);
                            }}
                            title={t('Edit catatan', 'Edit note')}
                            aria-label={`Edit ${h.productName}`}
                            className="p-1.5 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteHistoryTarget(h)}
                            title={t('Hapus riwayat ini', 'Delete this entry')}
                            aria-label={`${t('Hapus', 'Delete')} ${h.productName}`}
                            className="p-1.5 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Produk */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingProduct ? t('Edit Produk', 'Edit Product') : t('Tambah Produk Baru', 'Add New Product')}
        subtitle={
          editingProduct
            ? t(
                'Perbarui harga, stok, atau detail informasi produk di katalog.',
                'Update prices, stock, or product details in catalog.'
              )
            : t(
                'Lengkapi rincian produk, harga modal, harga jual, dan stok awal.',
                'Enter product details, cost price, selling price, and initial stock.'
              )
        }
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Nama Produk *', 'Product Name *')}
              </label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder={t('Contoh: Kopi Susu Gula Aren 250ml', 'e.g. Iced Palm Sugar Latte 250ml')}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Kategori', 'Category')}
              </label>
              <input
                type="text"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder={t('Minuman / Camilan / Jasa', 'Beverage / Snack / Service')}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Kode SKU (Opsional)', 'SKU Code (Optional)')}
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder={t('Otomatis jika dikosongkan', 'Auto-generated if left blank')}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Harga Modal (IDR) *', 'Cost Price (IDR) *')}
              </label>
              <input
                type="number"
                min={0}
                value={hargaModal}
                onChange={(e) => setHargaModal(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Harga Jual (IDR) *', 'Selling Price (IDR) *')}
              </label>
              <input
                type="number"
                min={0}
                required
                value={hargaJual}
                onChange={(e) => setHargaJual(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Stok Saat Ini', 'Current Stock')}
              </label>
              <input
                type="number"
                min={0}
                value={stok}
                onChange={(e) => setStok(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Batas Stok Menipis', 'Low Stock Threshold')}
              </label>
              <input
                type="number"
                min={0}
                value={stokMinimum}
                onChange={(e) => setStokMinimum(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Satuan Unit', 'Unit')}
              </label>
              <input
                type="text"
                value={satuan}
                onChange={(e) => setSatuan(e.target.value)}
                placeholder="pcs / botol / pouch / box / kg"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6EBE8] flex items-center justify-end gap-2.5">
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
              {editingProduct ? t('Simpan Perubahan', 'Save Changes') : t('Simpan Produk', 'Save Product')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Penyesuaian Stok */}
      <Modal
        isOpen={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`${t('Sesuaikan Stok', 'Adjust Stock')} · ${adjustTarget?.nama || ''}`}
        subtitle={t(
          'Gunakan penyesuaian ini untuk stok opname atau koreksi fisik.',
          'Use this adjustment for stock opname or physical count correction.'
        )}
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjust} className="space-y-4">
            <div className="text-xs text-[#5D677B] py-2.5 border-b border-[#E6EBE8] flex items-center justify-between">
              <span>{t('Stok tercatat saat ini', 'Current recorded stock')}</span>
              <span className="font-mono font-bold text-[#182230]">
                {adjustTarget.stok} {adjustTarget.satuan}
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Stok Fisik Terbaru', 'New Physical Stock')} ({adjustTarget.satuan})
              </label>
              <input
                type="number"
                min={0}
                value={adjustNewStock}
                onChange={(e) => setAdjustNewStock(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Alasan Penyesuaian', 'Reason for Adjustment')}
              </label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder={t(
                  'Contoh: Stok opname / barang rusak / bonus produksi',
                  'e.g. Stock opname / damaged goods / production bonus'
                )}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                {t('Batal', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                {t('Simpan Stok', 'Save Stock')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Konfirmasi Hapus Produk */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteProduct(deleteTarget.id);
        }}
        title={t('Hapus Produk?', 'Delete Product?')}
        description={t(
          `Produk "${deleteTarget?.nama || ''}" akan dihapus dari katalog aktif. Riwayat transaksi penjualan lama tetap tersimpan.`,
          `Product "${deleteTarget?.nama || ''}" will be removed from active catalog. Past sales history will remain preserved.`
        )}
        confirmLabel={t('Hapus Produk', 'Delete Product')}
      />

      {/* Modal Edit Catatan Riwayat Stok */}
      <Modal
        isOpen={Boolean(editingHistory)}
        onClose={() => setEditingHistory(null)}
        title={`${t('Edit Catatan Riwayat', 'Edit History Note')} · ${editingHistory?.productName || ''}`}
        maxWidthClass="max-w-md"
      >
        {editingHistory && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = updateStockHistoryNote(editingHistory.id, editingHistoryNote);
              if (res.ok) setEditingHistory(null);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                {t('Catatan Pergerakan Stok', 'Stock Movement Note')}
              </label>
              <input
                type="text"
                value={editingHistoryNote}
                onChange={(e) => setEditingHistoryNote(e.target.value)}
                placeholder={t('Tambahkan keterangan catatan stok', 'Add stock note details')}
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setEditingHistory(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                {t('Batal', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                {t('Simpan Catatan', 'Save Note')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Konfirmasi Hapus Baris Riwayat Stok */}
      <ConfirmModal
        isOpen={Boolean(deleteHistoryTarget)}
        onClose={() => setDeleteHistoryTarget(null)}
        onConfirm={() => {
          if (deleteHistoryTarget) deleteStockHistory(deleteHistoryTarget.id);
        }}
        title={t('Hapus Riwayat Stok?', 'Delete Stock History?')}
        description={t(
          `Catatan pergerakan stok "${deleteHistoryTarget?.productName || ''}" (${deleteHistoryTarget?.referensi || '-'}) akan dihapus tanpa mengubah stok produk saat ini.`,
          `Stock movement entry "${deleteHistoryTarget?.productName || ''}" (${deleteHistoryTarget?.referensi || '-'}) will be deleted without changing current stock.`
        )}
        confirmLabel={t('Hapus Riwayat', 'Delete Entry')}
      />

      {/* Konfirmasi Bersihkan Semua Riwayat Stok */}
      <ConfirmModal
        isOpen={confirmClearHistory}
        onClose={() => setConfirmClearHistory(false)}
        onConfirm={() => clearStockHistory()}
        title={t('Bersihkan Semua Riwayat Stok?', 'Clear All Stock History?')}
        description={t(
          `Seluruh ${data.stockHistory.length} catatan riwayat pergerakan stok akan dihapus permanen untuk menghemat memori. Jumlah stok produk di katalog tidak akan berubah.`,
          `All ${data.stockHistory.length} stock history entries will be permanently deleted. Current catalog stock counts will not change.`
        )}
        confirmLabel={t('Bersihkan Semua', 'Clear All')}
      />
    </div>
  );
};
