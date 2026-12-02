import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit2, Eye, Plus, RotateCcw, Search, ShoppingBag, Trash2, TrendingUp } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PaymentMethod, Sale } from '../types/business';
import { formatDateTimeID, formatIDR, toISODateLocal } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { SmartDateInput } from '../components/ui/SmartDateInput';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { usePreferences } from '../context/PreferencesContext';

interface SalesPageProps {
  externalOpenNew?: boolean;
  onResetExternalOpen?: () => void;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Tunai',
  'QRIS',
  'Transfer Bank',
  'E-Wallet',
  'Utang / Kasbon',
];

export const SalesPage: React.FC<SalesPageProps> = ({
  externalOpenNew = false,
  onResetExternalOpen,
}) => {
  const {
    data,
    createSale,
    updateSale,
    cancelSale,
    deleteSale,
    deleteCancelledSales,
    setActivePage,
  } = useStore();
  const { t } = usePreferences();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | 'selesai' | 'dibatalkan'>('semua');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);
  const [saleToCancel, setSaleToCancel] = useState<Sale | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);
  const [confirmClearCancelled, setConfirmClearCancelled] = useState(false);

  // State form transaksi baru / edit
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [manualCustomerName, setManualCustomerName] = useState('Pelanggan Umum');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [saleDate, setSaleDate] = useState(() => toISODateLocal(new Date()));
  const [notes, setNotes] = useState('');
  const [cartItems, setCartItems] = useState<{ productId: string; qty: string }[]>([]);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('1');

  const modalOpen = isNewModalOpen || externalOpenNew;

  const resetForm = () => {
    setEditingSale(null);
    setSelectedCustomerId('');
    setManualCustomerName('Pelanggan Umum');
    setPaymentMethod('Tunai');
    setSaleDate(toISODateLocal(new Date()));
    setNotes('');
    setCartItems([]);
    setPickProductId('');
    setPickQty('1');
  };

  const closeNewModal = () => {
    setIsNewModalOpen(false);
    resetForm();
    onResetExternalOpen?.();
  };

  const openNewModal = () => {
    resetForm();
    setIsNewModalOpen(true);
  };

  const openEditModal = (sale: Sale) => {
    setEditingSale(sale);
    setSelectedCustomerId(sale.customerId || '');
    setManualCustomerName(sale.customerName || 'Pelanggan Umum');
    setPaymentMethod(sale.metodePembayaran);
    setSaleDate(sale.tanggal ? sale.tanggal.slice(0, 10) : toISODateLocal(new Date()));
    setNotes(sale.catatan || '');
    setCartItems(sale.items.map((i) => ({ productId: i.productId, qty: String(i.qty) })));
    setPickProductId('');
    setPickQty('1');
    setIsNewOpenModalSafely();
  };

  function setIsNewOpenModalSafely() {
    setIsNewModalOpen(true);
  }

  const oldQtyByProdForEdit = useMemo(() => {
    const map = new Map<string, number>();
    if (!editingSale) return map;
    for (const it of editingSale.items) {
      map.set(it.productId, (map.get(it.productId) || 0) + it.qty);
    }
    return map;
  }, [editingSale]);

  const availableProducts = useMemo(
    () =>
      data.products.filter(
        (p) => p.stok + (oldQtyByProdForEdit.get(p.id) || 0) > 0
      ),
    [data.products, oldQtyByProdForEdit]
  );

  const handleAddToCart = () => {
    const qtyNum = Math.floor(Number(pickQty) || 0);
    if (!pickProductId || qtyNum <= 0) return;
    const prod = data.products.find((p) => p.id === pickProductId);
    if (!prod) return;
    const maxAllowed = prod.stok + (oldQtyByProdForEdit.get(prod.id) || 0);

    setCartItems((prev) => {
      const existing = prev.find((i) => i.productId === pickProductId);
      const currentQty = Math.floor(Number(existing?.qty) || 0);
      const nextQty = currentQty + qtyNum;
      const clampedQty = Math.min(nextQty, maxAllowed);
      if (existing) {
        return prev.map((i) =>
          i.productId === pickProductId ? { ...i, qty: String(clampedQty) } : i
        );
      }
      return [...prev, { productId: pickProductId, qty: String(clampedQty) }];
    });
    setPickProductId('');
    setPickQty('1');
  };

  const updateCartQty = (productId: string, rawQty: string) => {
    if (rawQty === '') {
      setCartItems((prev) =>
        prev.map((i) => (i.productId === productId ? { ...i, qty: '' } : i))
      );
      return;
    }
    const parsed = Math.floor(Number(rawQty) || 0);
    if (parsed <= 0) {
      setCartItems((prev) =>
        prev.map((i) => (i.productId === productId ? { ...i, qty: '' } : i))
      );
      return;
    }
    const prod = data.products.find((p) => p.id === productId);
    const maxAllowed = prod
      ? prod.stok + (oldQtyByProdForEdit.get(productId) || 0)
      : parsed;
    setCartItems((prev) =>
      prev.map((i) =>
        i.productId === productId ? { ...i, qty: String(Math.min(parsed, maxAllowed)) } : i
      )
    );
  };

  const removeCartItem = (productId: string) => {
    setCartItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const cartSummary = useMemo(() => {
    let totalHarga = 0;
    let totalModal = 0;
    const resolved = cartItems
      .map((item) => {
        const prod = data.products.find((p) => p.id === item.productId);
        const oldItem = editingSale?.items.find((i) => i.productId === item.productId);
        if (!prod && !oldItem) return null;

        const qtyNum = Math.max(0, Math.floor(Number(item.qty) || 0));
        const hargaJual = oldItem ? oldItem.hargaJual : prod!.hargaJual;
        const hargaModal = oldItem ? oldItem.hargaModal : prod!.hargaModal;
        const nama = prod ? prod.nama : oldItem!.productName;
        const satuan = prod ? prod.satuan : oldItem!.satuan;
        const maxStok = prod
          ? prod.stok + (oldQtyByProdForEdit.get(prod.id) || 0)
          : qtyNum;

        const subtotal = hargaJual * qtyNum;
        const modal = hargaModal * qtyNum;
        totalHarga += subtotal;
        totalModal += modal;
        return {
          ...item,
          nama,
          satuan,
          hargaJual,
          maxStok,
          subtotal,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      items: resolved,
      totalHarga,
      estimasiKeuntungan: totalHarga - totalModal,
    };
  }, [cartItems, data.products, editingSale, oldQtyByProdForEdit]);

  const handleSubmitSale = (e: React.FormEvent) => {
    e.preventDefault();
    const timeSuffix = editingSale?.tanggal?.slice(10) || `T${new Date().toTimeString().slice(0, 8)}`;
    const normalizedItems = cartItems
      .map((i) => ({ productId: i.productId, qty: Math.floor(Number(i.qty) || 0) }))
      .filter((i) => i.qty > 0);
    const payload = {
      customerId: selectedCustomerId || undefined,
      customerName: selectedCustomerId ? undefined : manualCustomerName,
      metodePembayaran: paymentMethod,
      catatan: notes,
      tanggal: `${saleDate}${timeSuffix.startsWith('T') ? timeSuffix : `T${new Date().toTimeString().slice(0, 8)}`}`,
      items: normalizedItems,
    };
    const res = editingSale
      ? updateSale(editingSale.id, payload)
      : createSale(payload);
    if (res.ok) {
      closeNewModal();
    }
  };

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.sales.filter((s) => {
      if (statusFilter !== 'semua' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.nomorInvoice.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });
  }, [data.sales, search, statusFilter]);

  const summaryStats = useMemo(() => {
    const selesai = data.sales.filter((s) => s.status === 'selesai');
    const cancelledCount = data.sales.filter((s) => s.status === 'dibatalkan').length;
    return {
      count: selesai.length,
      cancelledCount,
      omzet: selesai.reduce((sum, s) => sum + s.totalHarga, 0),
      profit: selesai.reduce((sum, s) => sum + s.totalKeuntungan, 0),
    };
  }, [data.sales]);

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#182230]">
            {t('Riwayat & Pencatatan Penjualan', 'Sales History & Recording')}
          </h2>
          <p className="text-sm text-[#5D677B] mt-0.5">
            {t(
              'Setiap transaksi otomatis mengurangi stok barang dan mencatat pemasukan usaha.',
              'Each transaction automatically deducts product stock and records business income.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {summaryStats.cancelledCount > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearCancelled(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#EF5350] bg-[#FDECEC] border border-[#F8CACA] hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {t('Hapus yg Dibatalkan', 'Clear Cancelled')} ({summaryStats.cancelledCount})
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Tambah Penjualan', 'Add Sale')}</span>
          </button>
        </div>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Transaksi Selesai', 'Completed Transactions')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {summaryStats.count}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">{t('Total Omzet', 'Total Revenue')}</p>
            <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#182230] tracking-tight mt-2.5">
            {formatIDR(summaryStats.omzet)}
          </p>
        </div>
        <div className="bg-white border border-[#E6EBE8] rounded-2xl p-5 shadow-[0_2px_10px_rgba(15,61,46,0.035)] hover:shadow-[0_6px_18px_rgba(15,61,46,0.06)] transition-all">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#5D677B]">
              {t('Estimasi Laba Kotor', 'Est. Gross Profit')}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#DDF7EC] text-[#0E5A3C] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#16A36A] tracking-tight mt-2.5">
            {formatIDR(summaryStats.profit)}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#E6EBE8] rounded-2xl p-4 shadow-[0_2px_10px_rgba(15,61,46,0.035)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#5D677B]/75 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Cari nomor invoice, pelanggan, atau nama produk...',
              'Search invoice number, customer, or product...'
            )}
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#E8EBF2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#15803D]/25 focus:border-[#15803D]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] self-start md:self-auto">
          {(['semua', 'selesai', 'dibatalkan'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-[#15803D] font-semibold shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              {st === 'semua'
                ? t('Semua', 'All')
                : st === 'selesai'
                ? t('Selesai', 'Completed')
                : t('Dibatalkan', 'Cancelled')}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filteredSales.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={t('Belum ada data penjualan yang sesuai', 'No matching sales found')}
          description={
            data.sales.length === 0
              ? t(
                  'Catat penjualan pertama Anda untuk melacak omzet, laba, dan pengurangan stok secara otomatis.',
                  'Record your first sale to automatically track revenue, profit, and stock deductions.'
                )
              : t(
                  'Coba ubah kata kunci pencarian atau filter status transaksi.',
                  'Try changing your search keywords or status filter.'
                )
          }
          actionLabel={t('Tambah Penjualan', 'Add Sale')}
          onAction={openNewModal}
        />
      ) : (
        <div className="bg-white border border-[#E6EBE8] rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(15,61,46,0.035)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6EBE8] bg-[#F6F9F7] text-xs font-semibold text-[#5D677B]">
                  <th className="py-3 px-4">{t('Invoice & Tanggal', 'Invoice & Date')}</th>
                  <th className="py-3 px-4">{t('Pelanggan', 'Customer')}</th>
                  <th className="py-3 px-4">{t('Produk', 'Products')}</th>
                  <th className="py-3 px-4">{t('Pembayaran', 'Payment')}</th>
                  <th className="py-3 px-4 text-right">{t('Total', 'Total')}</th>
                  <th className="py-3 px-4 text-right">{t('Untung', 'Profit')}</th>
                  <th className="py-3 px-4">{t('Status', 'Status')}</th>
                  <th className="py-3 px-4 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] text-sm">
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-[#F7F8FC] transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-[#182230]">
                        {sale.nomorInvoice}
                      </p>
                      <p className="text-xs text-[#5D677B]">{formatDateTimeID(sale.tanggal)}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#182230]">{sale.customerName}</p>
                    </td>
                    <td className="py-3 px-4 max-w-[240px]">
                      <p className="text-[#182230] truncate">
                        {sale.items.map((i) => `${i.qty}x ${i.productName}`).join(', ')}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-[#5D677B] whitespace-nowrap">
                      {sale.metodePembayaran}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#182230] whitespace-nowrap">
                      {formatIDR(sale.totalHarga)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#16A36A] whitespace-nowrap">
                      {sale.status === 'dibatalkan' ? '-' : formatIDR(sale.totalKeuntungan)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          sale.status === 'selesai' ? 'text-[#16A36A]' : 'text-[#EF5350]'
                        }`}
                      >
                        {sale.status === 'selesai'
                          ? t('Selesai', 'Completed')
                          : t('Dibatalkan', 'Cancelled')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailSale(sale)}
                          title="Lihat detail"
                          aria-label={`Lihat detail ${sale.nomorInvoice}`}
                          className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {sale.status === 'selesai' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(sale)}
                              title="Edit transaksi"
                              aria-label={`Edit ${sale.nomorInvoice}`}
                              className="p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] border border-[#E8EBF2] rounded-[10px] transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSaleToCancel(sale)}
                              aria-label={`Batalkan ${sale.nomorInvoice}`}
                              title="Batalkan transaksi & kembalikan stok"
                              className="p-2 text-[#5D677B] hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setSaleToDelete(sale)}
                          title="Hapus permanen"
                          aria-label={`Hapus ${sale.nomorInvoice}`}
                          className="p-2 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-lg transition-colors"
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

      {/* Modal Tambah / Edit Penjualan */}
      <Modal
        isOpen={modalOpen}
        onClose={closeNewModal}
        title={
          editingSale
            ? `${t('Edit Transaksi', 'Edit Transaction')} ${editingSale.nomorInvoice}`
            : t('Catat Transaksi Penjualan', 'Record Sales Transaction')
        }
        subtitle={
          editingSale
            ? t(
                'Perubahan item, metode bayar, atau pelanggan akan otomatis menyesuaikan stok dan kas.',
                'Item, payment method, or customer changes will automatically adjust stock and cash.'
              )
            : t(
                'Stok produk akan berkurang otomatis setelah transaksi disimpan.',
                'Product stock will be deducted automatically after saving.'
              )
        }
        maxWidthClass="max-w-2xl"
      >
        {data.products.length === 0 && !editingSale ? (
          <div className="text-center py-6">
            <p className="text-sm text-[#5D677B]">
              {t(
                'Anda belum memiliki produk di katalog. Tambahkan produk terlebih dahulu sebelum mencatat penjualan.',
                'You have no products in your catalog yet. Please add a product before recording a sale.'
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                closeNewModal();
                setActivePage('produk');
              }}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
            >
              {t('Ke Halaman Produk', 'Go to Products')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitSale} className="space-y-5">
            {/* Pilih Produk */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#182230]">
                {t('Tambah Produk ke Transaksi', 'Add Product to Transaction')}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <SearchableSelect
                  className="flex-1"
                  ariaLabel={t('Pilih produk tersedia', 'Select available product')}
                  value={pickProductId}
                  onChange={setPickProductId}
                  placeholder={t('Pilih produk tersedia', 'Select available product')}
                  searchPlaceholder={t('Cari nama produk atau SKU...', 'Search product name or SKU...')}
                  emptyText={t('Produk tidak ditemukan atau stok habis.', 'Product not found or out of stock.')}
                  options={[
                    { value: '', label: t('Pilih produk tersedia', 'Select available product') },
                    ...availableProducts.map((p) => ({
                      value: p.id,
                      label: p.nama,
                      sublabel: `${formatIDR(p.hargaJual)} · ${t('Stok', 'Stock')}: ${
                        p.stok + (oldQtyByProdForEdit.get(p.id) || 0)
                      } ${p.satuan}`,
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
                  className="w-full sm:w-24 px-3.5 py-2.5 text-sm font-mono border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                  aria-label={t('Jumlah produk', 'Product quantity')}
                />
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!pickProductId || Math.floor(Number(pickQty) || 0) <= 0}
                  className="px-4 py-2.5 text-sm font-semibold text-[#15803D] bg-[#E8F8F0] border border-[#15803D]/20 hover:bg-[#D1FAE5] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  {t('+ Tambah', '+ Add')}
                </button>
              </div>
            </div>

            {/* Daftar Item */}
            <div className="border border-[#E6EBE8] rounded-xl overflow-hidden bg-[#FAFDFB]">
              {cartSummary.items.length === 0 ? (
                <p className="text-xs text-[#5D677B] text-center py-6">
                  {t(
                    'Belum ada produk yang dipilih. Pilih produk di atas lalu klik + Tambah.',
                    'No products selected yet. Choose a product above and click + Add.'
                  )}
                </p>
              ) : (
                <div className="divide-y divide-[#E8EBF2]">
                  {cartSummary.items.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#182230] truncate">{item.nama}</p>
                        <p className="text-xs text-[#5D677B] font-mono">
                          {formatIDR(item.hargaJual)} / {item.satuan} · {t('Maks', 'Max')} {item.maxStok}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={1}
                          max={item.maxStok}
                          value={item.qty}
                          onChange={(e) => updateCartQty(item.productId, e.target.value)}
                          placeholder="0"
                          className="w-16 px-2 py-1 text-sm text-center font-mono border border-[#E8EBF2] rounded-md"
                        />
                        <span className="w-28 text-right font-mono tabular-nums font-semibold text-[#182230]">
                          {formatIDR(item.subtotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.productId)}
                          aria-label={`${t('Hapus', 'Remove')} ${item.nama}`}
                          className="p-1.5 text-[#5D677B]/75 hover:text-[#EF5350] rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pelanggan & Pembayaran */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Pelanggan', 'Customer')}
                </label>
                <SearchableSelect
                  ariaLabel={t('Pilih pelanggan', 'Select customer')}
                  value={selectedCustomerId}
                  onChange={setSelectedCustomerId}
                  placeholder={t('Pelanggan Umum (Non-Member)', 'Walk-in Customer')}
                  searchPlaceholder={t('Cari nama atau kontak pelanggan...', 'Search customer name or contact...')}
                  emptyText={t('Pelanggan tidak ditemukan.', 'Customer not found.')}
                  options={[
                    {
                      value: '',
                      label: t('Pelanggan Umum (Non-Member)', 'Walk-in Customer'),
                      sublabel: t('Input manual atau pembeli umum', 'Manual entry or general buyer'),
                    },
                    ...data.customers.map((c) => ({
                      value: c.id,
                      label: c.nama,
                      sublabel:
                        c.kontak ||
                        (c.totalUtang > 0
                          ? `${t('Utang', 'Debt')}: ${formatIDR(c.totalUtang)}`
                          : t('Pelanggan terdaftar', 'Registered customer')),
                      keywords: `${c.kontak || ''} ${c.alamat || ''}`,
                    })),
                  ]}
                />
                {!selectedCustomerId && (
                  <input
                    type="text"
                    value={manualCustomerName}
                    onChange={(e) => setManualCustomerName(e.target.value)}
                    placeholder={t('Nama pembeli (opsional)', 'Buyer name (optional)')}
                    className="mt-2 w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Metode Pembayaran', 'Payment Method')}
                </label>
                <SearchableSelect
                  ariaLabel={t('Metode Pembayaran', 'Payment Method')}
                  value={paymentMethod}
                  onChange={(val) => setPaymentMethod(val as PaymentMethod)}
                  searchPlaceholder={t('Cari metode pembayaran...', 'Search payment method...')}
                  options={PAYMENT_METHODS.map((m) => ({
                    value: m,
                    label: m,
                  }))}
                />
                {paymentMethod === 'Utang / Kasbon' && !selectedCustomerId && (
                  <p className="text-xs text-amber-700 mt-1.5">
                    {t(
                      'Pilih pelanggan terdaftar di sebelah kiri untuk mencatat Kasbon / Utang.',
                      'Select a registered customer on the left to record credit / debt.'
                    )}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Tanggal Transaksi', 'Transaction Date')}
                </label>
                <SmartDateInput
                  ariaLabel={t('Tanggal Transaksi', 'Transaction Date')}
                  required
                  value={saleDate}
                  onChange={setSaleDate}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182230] mb-1.5">
                  {t('Catatan (Opsional)', 'Notes (Optional)')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('Contoh: Pesanan COD atau tanpa gula', 'e.g. COD order or less sugar')}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCE5DF] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
                />
              </div>
            </div>

            {/* Total Ringkasan */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E6EBE8]">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Total Pembayaran', 'Total Payment')}</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#182230]">
                  {formatIDR(cartSummary.totalHarga)}
                </p>
                <p className="text-xs text-[#16A36A] font-mono tabular-nums">
                  {t('Estimasi untung', 'Est. profit')}: {formatIDR(cartSummary.estimasiKeuntungan)}
                </p>
              </div>
              <div className="flex items-center gap-2.5 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={closeNewModal}
                  className="px-4 py-2.5 text-sm font-medium text-[#182230] bg-white border border-[#DCE5DF] hover:bg-[#F4F8F5] rounded-xl transition-colors"
                >
                  {t('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={cartSummary.items.length === 0}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors whitespace-nowrap shrink-0"
                >
                  {editingSale ? t('Simpan Perubahan', 'Save Changes') : t('Simpan Transaksi', 'Save Transaction')}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Detail Transaksi */}
      <Modal
        isOpen={Boolean(detailSale)}
        onClose={() => setDetailSale(null)}
        title={`${t('Detail Transaksi', 'Transaction Details')} ${detailSale?.nomorInvoice || ''}`}
        subtitle={detailSale ? formatDateTimeID(detailSale.tanggal) : undefined}
      >
        {detailSale && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm pb-3 border-b border-[#E8EBF2]">
              <div>
                <p className="text-xs text-[#5D677B]">{t('Pelanggan', 'Customer')}</p>
                <p className="font-semibold text-[#182230]">{detailSale.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Metode Pembayaran', 'Payment Method')}</p>
                <p className="font-semibold text-[#182230]">{detailSale.metodePembayaran}</p>
              </div>
              <div>
                <p className="text-xs text-[#5D677B]">{t('Status', 'Status')}</p>
                <p
                  className={`font-semibold ${
                    detailSale.status === 'selesai' ? 'text-[#16A36A]' : 'text-[#EF5350]'
                  }`}
                >
                  {detailSale.status === 'selesai'
                    ? t('Selesai', 'Completed')
                    : t('Dibatalkan', 'Cancelled')}
                </p>
              </div>
              {detailSale.catatan && (
                <div>
                  <p className="text-xs text-[#5D677B]">{t('Catatan', 'Notes')}</p>
                  <p className="text-[#182230]">{detailSale.catatan}</p>
                </div>
              )}
            </div>

            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-[#5D677B] border-b border-[#E8EBF2]">
                  <th className="py-2 text-left">{t('Produk', 'Product')}</th>
                  <th className="py-2 text-right">{t('Qty', 'Qty')}</th>
                  <th className="py-2 text-right">{t('Harga', 'Price')}</th>
                  <th className="py-2 text-right">{t('Subtotal', 'Subtotal')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2]">
                {detailSale.items.map((item, idx) => (
                  <tr key={`${item.productId}_${idx}`}>
                    <td className="py-2.5 text-[#182230]">{item.productName}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {item.qty} {item.satuan}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {formatIDR(item.hargaJual)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                      {formatIDR(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-3 border-t border-[#E8EBF2] space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Total Harga', 'Total Price')}</span>
                <span className="font-mono tabular-nums font-bold text-[#182230]">
                  {formatIDR(detailSale.totalHarga)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Total Modal', 'Total Cost')}</span>
                <span className="font-mono tabular-nums text-[#182230]">
                  {formatIDR(detailSale.totalModal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5D677B]">{t('Keuntungan Kotor', 'Gross Profit')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#16A36A]">
                  {formatIDR(detailSale.totalKeuntungan)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Konfirmasi Batalkan Transaksi */}
      <ConfirmModal
        isOpen={Boolean(saleToCancel)}
        onClose={() => setSaleToCancel(null)}
        onConfirm={() => {
          if (saleToCancel) cancelSale(saleToCancel.id);
        }}
        title={t('Batalkan Transaksi Penjualan?', 'Cancel Sales Transaction?')}
        description={t(
          `Transaksi ${saleToCancel?.nomorInvoice || ''} senilai ${formatIDR(
            saleToCancel?.totalHarga || 0
          )} akan dibatalkan. Stok produk akan otomatis dikembalikan dan catatan pemasukan/kasbon terkait akan disesuaikan.`,
          `Transaction ${saleToCancel?.nomorInvoice || ''} worth ${formatIDR(
            saleToCancel?.totalHarga || 0
          )} will be cancelled. Product stock will be restored and related income/debt records adjusted.`
        )}
        confirmLabel={t('Ya, Batalkan & Kembalikan Stok', 'Yes, Cancel & Restore Stock')}
        tone="warning"
      />

      {/* Konfirmasi Hapus Permanen Penjualan */}
      <ConfirmModal
        isOpen={Boolean(saleToDelete)}
        onClose={() => setSaleToDelete(null)}
        onConfirm={() => {
          if (saleToDelete) deleteSale(saleToDelete.id);
        }}
        title={t('Hapus Transaksi Penjualan?', 'Delete Sales Transaction?')}
        description={
          saleToDelete?.status === 'selesai'
            ? t(
                `Data penjualan ${saleToDelete.nomorInvoice} (${formatIDR(
                  saleToDelete.totalHarga
                )}) akan dihapus permanen. Stok produk akan dikembalikan dan catatan keuangan/kasbon terkait ikut dihapus.`,
                `Sale ${saleToDelete.nomorInvoice} (${formatIDR(
                  saleToDelete.totalHarga
                )}) will be permanently deleted. Stock will be restored and linked cash/debt entries removed.`
              )
            : t(
                `Riwayat transaksi dibatalkan ${saleToDelete?.nomorInvoice || ''} akan dihapus permanen untuk menghemat ruang penyimpanan.`,
                `Cancelled transaction record ${saleToDelete?.nomorInvoice || ''} will be permanently deleted to save storage space.`
              )
        }
        confirmLabel={t('Hapus Permanen', 'Delete Permanently')}
      />

      {/* Konfirmasi Bersihkan Semua yg Dibatalkan */}
      <ConfirmModal
        isOpen={confirmClearCancelled}
        onClose={() => setConfirmClearCancelled(false)}
        onConfirm={() => deleteCancelledSales()}
        title={t('Hapus Semua Transaksi Dibatalkan?', 'Clear All Cancelled Transactions?')}
        description={t(
          `${summaryStats.cancelledCount} transaksi berstatus "Dibatalkan" akan dihapus permanen dari daftar penjualan untuk menjaga memori tetap ringan.`,
          `${summaryStats.cancelledCount} cancelled transactions will be permanently removed from your sales list.`
        )}
        confirmLabel={t('Hapus Semua Dibatalkan', 'Clear All Cancelled')}
      />
    </div>
  );
};

