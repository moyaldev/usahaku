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
    setStok('0');
    setStokMinimum(String(data.profile.batasStokMenipisDefault));
    setSatuan('pcs');
    setIsFormOpen(true);
  };

  const openEditModal = (prod: Product) => {
    setEditingProduct(prod);
    setSku(prod.sku);
    setNama(prod.nama);
    setKategori(prod.kategori);
    setHargaModal(String(prod.hargaModal));
    setHargaJual(String(prod.hargaJual));
    setStok(String(prod.stok));
    setStokMinimum(String(prod.stokMinimum));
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
    setAdjustNewStock(String(prod.stok));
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
          <h2 className="text-xl font-bold text-[#182230]">Manajemen Produk &amp; Stok</h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            Pantau harga modal, harga jual, batas stok minimum, dan riwayat keluar-masuk barang.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Produk</span>
        </button>
      </div>

      {/* Dropdown Stok Menipis (gaya list dropdown, bukan box alert) */}
      {lowStockProducts.length > 0 && (
        <CollapsibleCard
          title="Daftar Stok Menipis"
          subtitle="Klik untuk melihat produk yang perlu segera di-restok"
          countLabel={`${lowStockProducts.length} produk`}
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
              {onlyLowStock ? 'Tampilkan Semua' : 'Filter di Tabel'}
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
                    {prod.kategori} · Batas minimum {prod.stokMinimum} {prod.satuan}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-mono tabular-nums font-bold ${
                      prod.stok <= 0 ? 'text-[#DC2626]' : 'text-[#B45309]'
                    }`}
                  >
                    Sisa {prod.stok} {prod.satuan}
                  </span>
                  <button
                    type="button"
                    onClick={() => openAdjustModal(prod)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#182230] bg-[#F4F8F5] hover:bg-[#E8F8F0] border border-[#E6EBE8] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Sesuaikan Stok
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
              <span>Daftar Produk ({data.products.length})</span>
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
              <span>Riwayat Perubahan Stok ({data.stockHistory.length})</span>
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
                  placeholder="Cari nama produk atau SKU..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
                />
              </div>
              <SearchableSelect
                className="w-full sm:w-52"
                ariaLabel="Filter kategori produk"
                value={categoryFilter}
                onChange={setCategoryFilter}
                searchPlaceholder="Cari kategori produk..."
                options={categories.map((cat) => ({
                  value: cat,
                  label: `Kategori: ${cat}`,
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
              <span>Bersihkan Semua Riwayat</span>
            </button>
          )
        )}
      </div>

      {/* Content */}
      {activeTab === 'katalog' ? (
        filteredProducts.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Belum ada produk"
            description={
              data.products.length === 0
                ? 'Tambahkan produk pertama Anda lengkap dengan harga modal, harga jual, dan jumlah stok.'
                : 'Tidak ada produk yang cocok dengan filter atau pencarian saat ini.'
            }
            actionLabel="Tambah Produk"
            onAction={openAddModal}
          />
        ) : (
          <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                    <th className="py-3 px-4">Produk &amp; SKU</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4 text-right">Harga Modal</th>
                    <th className="py-3 px-4 text-right">Harga Jual</th>
                    <th className="py-3 px-4 text-right">Untung / Unit</th>
                    <th className="py-3 px-4 text-right">Stok</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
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
                            {prod.sku} · Satuan {prod.satuan}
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
                              ? 'Stok habis'
                              : isLow
                              ? `Menipis (min ${prod.stokMinimum})`
                              : `Aman (min ${prod.stokMinimum})`}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(prod)}
                              title="Sesuaikan stok manual"
                              aria-label={`Sesuaikan stok ${prod.nama}`}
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
                              aria-label={`Hapus ${prod.nama}`}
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
          title="Belum ada riwayat pergerakan stok"
          description="Riwayat stok tercatat otomatis saat ada penjualan, pembelian, atau penyesuaian manual."
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Produk</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Perubahan</th>
                  <th className="py-3 px-4 text-right">Stok Akhir</th>
                  <th className="py-3 px-4">Referensi &amp; Catatan</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {data.stockHistory.map((h) => {
                  const tipeLabel =
                    h.tipe === 'masuk'
                      ? 'Stok Masuk'
                      : h.tipe === 'keluar'
                      ? 'Penjualan'
                      : h.tipe === 'retur_batal'
                      ? 'Batal Jual'
                      : 'Penyesuaian';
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
                            title="Edit catatan"
                            aria-label={`Edit catatan riwayat ${h.productName}`}
                            className="p-1.5 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteHistoryTarget(h)}
                            title="Hapus riwayat ini"
                            aria-label={`Hapus riwayat ${h.productName}`}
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
        title={editingProduct ? 'Edit Produk' : 'Tambah Produk Baru'}
        subtitle={
          editingProduct
            ? 'Perbarui harga, stok, atau detail informasi produk di katalog.'
            : 'Lengkapi rincian produk, harga modal, harga jual, dan stok awal.'
        }
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Nama Produk *
              </label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Kopi Susu Gula Aren 250ml"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Kategori
              </label>
              <input
                type="text"
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                placeholder="Minuman / Camilan / Jasa"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Kode SKU (Opsional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Otomatis jika dikosongkan"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Harga Modal (IDR) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={hargaModal}
                onChange={(e) => setHargaModal(e.target.value)}
                placeholder="10000"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Harga Jual (IDR) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={hargaJual}
                onChange={(e) => setHargaJual(e.target.value)}
                placeholder="18000"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Stok Saat Ini *
              </label>
              <input
                type="number"
                min={0}
                required
                value={stok}
                onChange={(e) => setStok(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Batas Stok Menipis
              </label>
              <input
                type="number"
                min={0}
                value={stokMinimum}
                onChange={(e) => setStokMinimum(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Satuan Unit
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
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
            >
              {editingProduct ? 'Simpan Perubahan' : 'Simpan Produk'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Penyesuaian Stok */}
      <Modal
        isOpen={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Sesuaikan Stok · ${adjustTarget?.nama || ''}`}
        subtitle="Gunakan penyesuaian ini untuk stok opname atau koreksi fisik."
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleConfirmAdjust} className="space-y-4">
            <div className="text-xs text-[#5D677B] py-2.5 border-b border-[#E6EBE8] flex items-center justify-between">
              <span>Stok tercatat saat ini</span>
              <span className="font-mono font-bold text-[#182230]">
                {adjustTarget.stok} {adjustTarget.satuan}
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Stok Fisik Terbaru ({adjustTarget.satuan})
              </label>
              <input
                type="number"
                min={0}
                required
                value={adjustNewStock}
                onChange={(e) => setAdjustNewStock(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                Alasan Penyesuaian
              </label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="Contoh: Stok opname / barang rusak / bonus produksi"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                Simpan Stok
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
        title="Hapus Produk?"
        description={`Produk "${deleteTarget?.nama || ''}" akan dihapus dari katalog aktif. Riwayat transaksi penjualan lama tetap tersimpan.`}
        confirmLabel="Hapus Produk"
      />

      {/* Modal Edit Catatan Riwayat Stok */}
      <Modal
        isOpen={Boolean(editingHistory)}
        onClose={() => setEditingHistory(null)}
        title={`Edit Catatan Riwayat · ${editingHistory?.productName || ''}`}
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
                Catatan Pergerakan Stok
              </label>
              <input
                type="text"
                value={editingHistoryNote}
                onChange={(e) => setEditingHistoryNote(e.target.value)}
                placeholder="Tambahkan keterangan catatan stok"
                className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-4 border-t border-[#E6EBE8]">
              <button
                type="button"
                onClick={() => setEditingHistory(null)}
                className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
              >
                Simpan Catatan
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
        title="Hapus Riwayat Stok?"
        description={`Catatan pergerakan stok "${deleteHistoryTarget?.productName || ''}" (${deleteHistoryTarget?.referensi || '-'}) akan dihapus tanpa mengubah stok produk saat ini.`}
        confirmLabel="Hapus Riwayat"
      />

      {/* Konfirmasi Bersihkan Semua Riwayat Stok */}
      <ConfirmModal
        isOpen={confirmClearHistory}
        onClose={() => setConfirmClearHistory(false)}
        onConfirm={() => clearStockHistory()}
        title="Bersihkan Semua Riwayat Stok?"
        description={`Seluruh ${data.stockHistory.length} catatan riwayat pergerakan stok akan dihapus permanen untuk menghemat memori. Jumlah stok produk di katalog tidak akan berubah.`}
        confirmLabel="Bersihkan Semua"
      />
    </div>
  );
};
