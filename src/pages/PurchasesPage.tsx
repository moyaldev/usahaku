import React, { useMemo, useState } from 'react';
import { ClipboardList, Edit2, Eye, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Purchase } from '../types/business';
import { formatDateTimeID, formatIDR, toISODateLocal } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { usePreferences } from '../context/PreferencesContext';

export const PurchasesPage: React.FC = () => {
  const { data, createPurchase, updatePurchase, deletePurchase, setActivePage } = useStore();
  const { t } = usePreferences();
  const [search, setSearch] = useState('');
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [detailPurchase, setDetailPurchase] = useState<Purchase | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Purchase | null>(null);

  // Form pembelian baru / edit
  const [supplierId, setSupplierId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank');
  const [purchaseDate, setPurchaseDate] = useState(() => toISODateLocal(new Date()));
  const [updateHargaModal, setUpdateHargaModal] = useState(true);
  const [catatan, setCatatan] = useState('');
  const [items, setItems] = useState<
    { productId: string; qty: string; hargaBeliSatuan: number }[]
  >([]);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('');
  const [pickCost, setPickCost] = useState('');

  const openAdd = () => {
    setEditingPurchase(null);
    setSupplierId('');
    setPaymentMethod('Transfer Bank');
    setPurchaseDate(toISODateLocal(new Date()));
    setUpdateHargaModal(true);
    setCatatan('');
    setItems([]);
    setPickProductId('');
    setPickQty('');
    setPickCost('');
    setIsNewOpen(true);
  };

  const openEdit = (po: Purchase) => {
    setEditingPurchase(po);
    setSupplierId(po.supplierId);
    setPaymentMethod(po.metodePembayaran || 'Transfer Bank');
    setPurchaseDate(po.tanggal ? po.tanggal.slice(0, 10) : toISODateLocal(new Date()));
    setUpdateHargaModal(true);
    setCatatan(po.catatan || '');
    setItems(
      po.items.map((i) => ({
        productId: i.productId,
        qty: String(i.qty),
        hargaBeliSatuan: i.hargaBeliSatuan,
      }))
    );
    setPickProductId('');
    setPickQty('');
    setPickCost('');
    setIsNewOpen(true);
  };

  const handleSelectPickProduct = (productId: string) => {
    setPickProductId(productId);
    const prod = data.products.find((p) => p.id === productId);
    if (prod) setPickCost(prod.hargaModal > 0 ? String(prod.hargaModal) : '');
  };

  const handleAddItem = () => {
    const qtyNum = Math.floor(Number(pickQty) || 0);
    const costNum = Math.max(0, Number(pickCost) || 0);
    if (!pickProductId || qtyNum <= 0) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === pickProductId);
      if (existing) {
        const currentQty = Math.floor(Number(existing.qty) || 0);
        return prev.map((i) =>
          i.productId === pickProductId
            ? { ...i, qty: String(currentQty + qtyNum), hargaBeliSatuan: costNum }
            : i
        );
      }
      return [...prev, { productId: pickProductId, qty: String(qtyNum), hargaBeliSatuan: costNum }];
    });
    setPickProductId('');
    setPickQty('');
    setPickCost('');
  };

  const totalBiayaForm = useMemo(
    () =>
      items.reduce(
        (sum, i) => sum + Math.max(0, Math.floor(Number(i.qty) || 0)) * i.hargaBeliSatuan,
        0
      ),
    [items]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const suffix = editingPurchase?.tanggal?.slice(10) || `T${new Date().toTimeString().slice(0, 8)}`;
    const normalizedItems = items
      .map((i) => ({
        productId: i.productId,
        qty: Math.floor(Number(i.qty) || 0),
        hargaBeliSatuan: i.hargaBeliSatuan,
      }))
      .filter((i) => i.qty > 0);
    const payload = {
      supplierId,
      metodePembayaran: paymentMethod,
      catatan,
      tanggal: `${purchaseDate}${suffix.startsWith('T') ? suffix : `T${new Date().toTimeString().slice(0, 8)}`}`,
      updateHargaModal,
      items: normalizedItems,
    };
    const res = editingPurchase
      ? updatePurchase(editingPurchase.id, payload)
      : createPurchase(payload);
    if (res.ok) {
      setIsNewOpen(false);
      setEditingPurchase(null);
      setSupplierId('');
      setItems([]);
      setCatatan('');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.purchases;
    return data.purchases.filter(
      (p) =>
        p.nomorPO.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        p.items.some((i) => i.productName.toLowerCase().includes(q))
    );
  }, [data.purchases, search]);

  const totalPengeluaranPembelian = useMemo(
    () => data.purchases.reduce((sum, p) => sum + p.totalBiaya, 0),
    [data.purchases]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Manajemen Pembelian Stok', 'Stock Purchase Management')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Catat kulakan barang dari pemasok. Stok produk bertambah dan pengeluaran keuangan tercatat otomatis.',
              'Record supplier restock orders. Product stock increases and expenses are logged automatically.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Catat Pembelian', 'Record Purchase')}</span>
        </button>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Total Order Pembelian', 'Total Purchase Orders')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {data.purchases.length} PO
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Total Biaya Pembelian Stok', 'Total Stock Purchase Cost')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {formatIDR(totalPengeluaranPembelian)}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#5D677B]/75 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Cari nomor PO, pemasok, atau nama barang...',
              'Search PO number, supplier, or item name...'
            )}
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={t('Belum ada riwayat pembelian', 'No purchase history yet')}
          description={t(
            'Catat pembelian barang dari pemasok untuk menambah stok produk Anda secara otomatis.',
            'Record supplier purchases to automatically replenish your product stock.'
          )}
          actionLabel={t('Catat Pembelian', 'Record Purchase')}
          onAction={openAdd}
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">{t('Nomor PO & Tanggal', 'PO Number & Date')}</th>
                  <th className="py-3 px-4">{t('Pemasok', 'Supplier')}</th>
                  <th className="py-3 px-4">{t('Barang Dibeli', 'Purchased Items')}</th>
                  <th className="py-3 px-4">{t('Pembayaran', 'Payment')}</th>
                  <th className="py-3 px-4 text-right">{t('Total Biaya', 'Total Cost')}</th>
                  <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F7F8FC]">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-[#182230]">{po.nomorPO}</p>
                      <p className="text-xs text-[#5D677B]">{formatDateTimeID(po.tanggal)}</p>
                    </td>
                    <td className="py-3 px-4 font-medium text-[#182230]">{po.supplierName}</td>
                    <td className="py-3 px-4 max-w-xs truncate text-[#182230]">
                      {po.items.map((i) => `${i.qty}x ${i.productName}`).join(', ')}
                    </td>
                    <td className="py-3 px-4 text-[#5D677B] whitespace-nowrap">
                      {po.metodePembayaran}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                      {formatIDR(po.totalBiaya)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailPurchase(po)}
                          title={t('Lihat detail', 'View details')}
                          aria-label={`${t('Lihat detail', 'View details')} ${po.nomorPO}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px]"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(po)}
                          title={t('Edit pembelian', 'Edit purchase')}
                          aria-label={`Edit ${po.nomorPO}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(po)}
                          title={t('Hapus pembelian', 'Delete purchase')}
                          aria-label={`${t('Hapus', 'Delete')} ${po.nomorPO}`}
                          className="p-2 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg"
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
        </div>
      )}

      {/* Modal Tambah / Edit Pembelian */}
      <Modal
        isOpen={isNewOpen}
        onClose={() => {
          setIsNewOpen(false);
          setEditingPurchase(null);
        }}
        title={
          editingPurchase
            ? `${t('Edit Pembelian', 'Edit Purchase')} ${editingPurchase.nomorPO}`
            : t('Catat Pembelian Barang', 'Record Stock Purchase')
        }
        subtitle={
          editingPurchase
            ? t(
                'Stok barang dan catatan pengeluaran di buku kas akan otomatis disesuaikan.',
                'Product stock and cashbook expense entries will adjust automatically.'
              )
            : t(
                'Stok barang akan bertambah dan pengeluaran otomatis masuk ke buku kas.',
                'Product stock will increase and expense is logged to cashbook.'
              )
        }
        maxWidthClass="max-w-2xl"
      >
        {(data.suppliers.length === 0 || data.products.length === 0) && !editingPurchase ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-sm text-[#5D677B]">
              {t(
                'Pastikan minimal ada 1 data pemasok dan 1 produk di katalog sebelum mencatat pembelian stok.',
                'Ensure you have at least 1 supplier and 1 product before recording a purchase.'
              )}
            </p>
            <div className="flex justify-center gap-2">
              {data.suppliers.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsNewOpen(false);
                    setActivePage('pemasok');
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#15803D] rounded-lg"
                >
                  {t('Tambah Pemasok', 'Add Supplier')}
                </button>
              )}
              {data.products.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsNewOpen(false);
                    setActivePage('produk');
                  }}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#15803D] rounded-lg"
                >
                  {t('Tambah Produk', 'Add Product')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Pilih Pemasok *', 'Select Supplier *')}
                </label>
                <SearchableSelect
                  required
                  ariaLabel={t('Pilih Pemasok', 'Select Supplier')}
                  value={supplierId}
                  onChange={setSupplierId}
                  placeholder={t('-- Pilih pemasok --', '-- Select supplier --')}
                  searchPlaceholder={t('Cari nama atau kontak pemasok...', 'Search supplier name or contact...')}
                  emptyText={t('Pemasok tidak ditemukan.', 'Supplier not found.')}
                  options={[
                    { value: '', label: t('-- Pilih pemasok --', '-- Select supplier --') },
                    ...data.suppliers.map((s) => ({
                      value: s.id,
                      label: s.nama,
                      sublabel: s.kontak || undefined,
                      keywords: `${s.kontak || ''} ${s.alamat || ''} ${s.produkDisediakan.join(' ')}`,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Tanggal Pembelian', 'Purchase Date')}
                </label>
                <SmartDateInput
                  ariaLabel={t('Tanggal Pembelian', 'Purchase Date')}
                  required
                  value={purchaseDate}
                  onChange={setPurchaseDate}
                />
              </div>
            </div>

            {/* Pilih Barang */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#182230]">
                {t('Tambah Barang yang Dibeli', 'Add Purchased Items')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <SearchableSelect
                  className="sm:col-span-5"
                  ariaLabel={t('Pilih produk pembelian', 'Select purchase product')}
                  value={pickProductId}
                  onChange={handleSelectPickProduct}
                  placeholder={t('-- Pilih produk --', '-- Select product --')}
                  searchPlaceholder={t('Cari nama produk atau SKU...', 'Search product or SKU...')}
                  emptyText={t('Produk tidak ditemukan.', 'Product not found.')}
                  options={[
                    { value: '', label: t('-- Pilih produk --', '-- Select product --') },
                    ...data.products.map((p) => ({
                      value: p.id,
                      label: p.nama,
                      sublabel: `${t('Stok', 'Stock')}: ${p.stok} ${p.satuan} · ${t('Modal', 'Cost')}: ${formatIDR(p.hargaModal)}`,
                      keywords: `${p.sku || ''} ${p.kategori || ''}`,
                    })),
                  ]}
                />
                <input
                  type="number"
                  min={1}
                  value={pickQty}
                  onChange={(e) => setPickQty(e.target.value)}
                  placeholder="0"
                  aria-label={t('Jumlah beli', 'Purchase quantity')}
                  className="sm:col-span-2 px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                />
                <input
                  type="number"
                  min={0}
                  value={pickCost}
                  onChange={(e) => setPickCost(e.target.value)}
                  placeholder="0"
                  aria-label={t('Harga beli satuan', 'Unit purchase cost')}
                  className="sm:col-span-3 px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                />
                <button
                  type="button"
                  onClick={handleAddItem}
                  disabled={!pickProductId || Math.floor(Number(pickQty) || 0) <= 0}
                  className="sm:col-span-2 px-3 py-2.5 text-sm font-semibold text-[#15803D] bg-[#E8F8F0] border border-[#15803D]/20 hover:bg-[#D1FAE5] disabled:opacity-50 rounded-xl transition-colors"
                >
                  {t('+ Item', '+ Add')}
                </button>
              </div>
            </div>

            {/* Daftar Item Pembelian */}
            <div className="border border-[#E6EBE8] rounded-xl overflow-hidden bg-[#FAFDFB]">
              {items.length === 0 ? (
                <p className="text-xs text-[#5D677B] text-center py-5">
                  {t(
                    'Belum ada barang ditambahkan ke daftar pembelian.',
                    'No items added to this purchase yet.'
                  )}
                </p>
              ) : (
                <div className="divide-y divide-[#E6EBE8]">
                  {items.map((item) => {
                    const prod = data.products.find((p) => p.id === item.productId);
                    const oldIt = editingPurchase?.items.find((i) => i.productId === item.productId);
                    const nama = prod?.nama || oldIt?.productName || t('Produk', 'Product');
                    const satuan = prod?.satuan || oldIt?.satuan || 'pcs';
                    const qtyNum = Math.max(0, Math.floor(Number(item.qty) || 0));
                    return (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-[#182230] truncate">{nama}</p>
                          <p className="text-xs text-[#5D677B] font-mono">
                            {qtyNum} {satuan} × {formatIDR(item.hargaBeliSatuan)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) => {
                              setItems((prev) =>
                                prev.map((i) =>
                                  i.productId === item.productId ? { ...i, qty: e.target.value } : i
                                )
                              );
                            }}
                            placeholder="0"
                            className="w-16 px-2 py-1 text-xs text-center font-mono border border-[#DCE5DF] rounded-lg bg-white"
                            aria-label={`Qty ${nama}`}
                          />
                          <span className="font-mono font-semibold text-[#182230] w-24 text-right">
                            {formatIDR(qtyNum * item.hargaBeliSatuan)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((i) => i.productId !== item.productId)
                              )
                            }
                            aria-label={`${t('Hapus', 'Remove')} ${nama}`}
                            className="p-1 text-[#5D677B]/75 hover:text-[#EF5350]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Metode Pembayaran', 'Payment Method')}
                </label>
                <SearchableSelect
                  ariaLabel={t('Metode Pembayaran Pembelian', 'Purchase Payment Method')}
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  searchPlaceholder={t('Cari metode pembayaran...', 'Search payment method...')}
                  options={[
                    { value: 'Transfer Bank', label: 'Transfer Bank' },
                    { value: 'Tunai', label: 'Tunai' },
                    { value: 'E-Wallet', label: 'E-Wallet' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Catatan', 'Notes')}
                </label>
                <input
                  type="text"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder={t('Contoh: Restok akhir pekan', 'e.g. Weekend restock')}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#182230] cursor-pointer">
              <input
                type="checkbox"
                checked={updateHargaModal}
                onChange={(e) => setUpdateHargaModal(e.target.checked)}
                className="rounded border-slate-300 text-[#16A36A] focus:ring-[#15803D]/25 focus:border-[#15803D]"
              />
              <span>
                {t(
                  'Perbarui harga modal produk sesuai harga beli terbaru di atas',
                  'Update product cost price using the latest purchase prices above'
                )}
              </span>
            </label>

            <div className="pt-4 border-t border-[#E6EBE8] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Total Biaya Pembelian', 'Total Purchase Cost')}</p>
                <p className="text-xl font-bold font-mono tabular-nums text-[#182230]">
                  {formatIDR(totalBiayaForm)}
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewOpen(false);
                    setEditingPurchase(null);
                  }}
                  className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
                >
                  {t('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={items.length === 0 || !supplierId}
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
                >
                  {editingPurchase ? t('Simpan Perubahan', 'Save Changes') : t('Simpan Pembelian', 'Save Purchase')}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Detail Pembelian */}
      <Modal
        isOpen={Boolean(detailPurchase)}
        onClose={() => setDetailPurchase(null)}
        title={`${t('Detail Pembelian', 'Purchase Details')} ${detailPurchase?.nomorPO || ''}`}
        subtitle={detailPurchase ? formatDateTimeID(detailPurchase.tanggal) : undefined}
      >
        {detailPurchase && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm pb-3 border-b border-[#E8EBF2]">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Pemasok', 'Supplier')}</p>
                <p className="font-semibold text-[#182230]">{detailPurchase.supplierName}</p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Metode Pembayaran', 'Payment Method')}</p>
                <p className="font-semibold text-[#182230]">{detailPurchase.metodePembayaran}</p>
              </div>
              {detailPurchase.catatan && (
                <div className="col-span-2">
                  <p className="text-xs text-[#5D677B]">{t('Catatan', 'Notes')}</p>
                  <p className="text-[#182230]">{detailPurchase.catatan}</p>
                </div>
              )}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-[#5D677B] border-b border-[#E8EBF2]">
                  <th className="py-2 text-left">{t('Barang', 'Item')}</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">{t('Harga Beli', 'Unit Cost')}</th>
                  <th className="py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2]">
                {detailPurchase.items.map((i, idx) => (
                  <tr key={`${i.productId}_${idx}`}>
                    <td className="py-2 text-[#182230]">{i.productName}</td>
                    <td className="py-2 text-right font-mono">
                      {i.qty} {i.satuan}
                    </td>
                    <td className="py-2 text-right font-mono">{formatIDR(i.hargaBeliSatuan)}</td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {formatIDR(i.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pt-3 border-t border-[#E8EBF2] flex justify-between text-sm">
              <span className="text-[#5D677B]">{t('Total Biaya', 'Total Cost')}</span>
              <span className="font-mono font-bold text-[#182230]">
                {formatIDR(detailPurchase.totalBiaya)}
              </span>
            </div>
          </div>
        )}
      </Modal>

      {/* Konfirmasi Hapus Pembelian */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deletePurchase(deleteTarget.id);
        }}
        title={t('Hapus Riwayat Pembelian?', 'Delete Purchase Record?')}
        description={t(
          `Pembelian ${deleteTarget?.nomorPO || ''} senilai ${formatIDR(
            deleteTarget?.totalBiaya || 0
          )} akan dihapus. Tambahan stok dari PO ini akan dikurangi kembali dan catatan pengeluaran di buku kas akan dihapus.`,
          `Purchase ${deleteTarget?.nomorPO || ''} worth ${formatIDR(
            deleteTarget?.totalBiaya || 0
          )} will be deleted. Added stock will be reverted and linked cash expense removed.`
        )}
        confirmLabel={t('Hapus Pembelian', 'Delete Purchase')}
      />
    </div>
  );
};

