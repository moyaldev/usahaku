import React, { useMemo, useState } from 'react';
import { Edit2, Eye, Plus, Search, Trash2, Truck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Supplier } from '../types/business';
import { formatDateTimeID, formatIDR } from '../utils/formatters';
import { Modal } from '../components/ui/Modal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { CollapsibleCard } from '../components/ui/CollapsibleCard';
import { usePreferences } from '../context/PreferencesContext';

export const SuppliersPage: React.FC = () => {
  const { data, addSupplier, updateSupplier, deleteSupplier } = useStore();
  const { t } = usePreferences();
  const [search, setSearch] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [nama, setNama] = useState('');
  const [kontak, setKontak] = useState('');
  const [alamat, setAlamat] = useState('');
  const [produkText, setProdukText] = useState('');
  const [catatan, setCatatan] = useState('');

  const [detailSupplier, setDetailSupplier] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.suppliers;
    return data.suppliers.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.kontak.toLowerCase().includes(q) ||
        s.produkDisediakan.some((p) => p.toLowerCase().includes(q))
    );
  }, [data.suppliers, search]);

  const openAdd = () => {
    setEditing(null);
    setNama('');
    setKontak('');
    setAlamat('');
    setProdukText('');
    setCatatan('');
    setIsFormOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setNama(s.nama);
    setKontak(s.kontak);
    setAlamat(s.alamat);
    setProdukText(s.produkDisediakan.join(', '));
    setCatatan(s.catatan);
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const produkDisediakan = produkText
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);

    const payload = {
      nama: nama.trim(),
      kontak: kontak.trim(),
      alamat: alamat.trim(),
      produkDisediakan,
      catatan: catatan.trim(),
    };

    const res = editing ? updateSupplier(editing.id, payload) : addSupplier(payload);
    if (res.ok) setIsFormOpen(false);
  };

  const getPurchaseStats = (supplierId: string) => {
    const list = data.purchases.filter((p) => p.supplierId === supplierId);
    return {
      count: list.length,
      total: list.reduce((sum, p) => sum + p.totalBiaya, 0),
      list,
    };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#111827] tracking-tight">
            {t('Pemasok', 'Suppliers')}
          </h2>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[12px] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Tambah Pemasok', 'Add Supplier')}</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white border border-[#E9ECEF] rounded-[20px] p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              'Cari nama pemasok, kontak, atau produk pasokan...',
              'Search supplier name, contact, or supplied goods...'
            )}
            className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={t('Belum ada data pemasok', 'No suppliers yet')}
          description={t(
            'Catat daftar pemasok atau distributor barang Anda agar proses restok lebih teratur.',
            'Record your suppliers or distributors so restocking stays organized.'
          )}
          actionLabel={t('Tambah Pemasok', 'Add Supplier')}
          onAction={openAdd}
        />
      ) : (
        <div className="bg-white border border-[#E9ECEF] rounded-[20px] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E9ECEF] bg-[#F8F9FA] text-[11px] font-medium text-[#9CA3AF]">
                  <th className="py-3.5 px-5">{t('Nama Pemasok', 'Supplier Name')}</th>
                  <th className="py-3.5 px-4">{t('Kontak', 'Contact')}</th>
                  <th className="py-3.5 px-4">{t('Produk yang Disediakan', 'Supplied Products')}</th>
                  <th className="py-3.5 px-4 text-right">{t('Pembelian', 'Purchases')}</th>
                  <th className="py-3.5 px-5 text-right">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F3F5] text-sm">
                {filtered.map((sup) => {
                  const stats = getPurchaseStats(sup.id);
                  return (
                    <tr key={sup.id} className="hover:bg-[#F8F9FA] transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[#111827]">{sup.nama}</p>
                        {sup.catatan && (
                          <p className="text-xs text-[#6B7280] truncate max-w-xs">{sup.catatan}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#6B7280] whitespace-nowrap">
                        {sup.kontak || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#111827] max-w-xs">
                        {sup.produkDisediakan.length > 0
                          ? sup.produkDisediakan.join(' · ')
                          : t('Belum dicatat', 'Not listed')}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-[#111827]">
                          {formatIDR(stats.total)}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          {stats.count} {t('kali order', 'orders')}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDetailSupplier(sup)}
                            aria-label={`Detail ${sup.nama}`}
                            className="p-2 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[10px] transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(sup)}
                            aria-label={`Edit ${sup.nama}`}
                            className="p-2 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[10px] transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sup)}
                            aria-label={`${t('Hapus', 'Delete')} ${sup.nama}`}
                            className="p-2 text-[#6B7280] hover:text-[#EF4444] hover:bg-[#FEE2E2] rounded-[10px] transition-colors"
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

      {/* Modal Form Pemasok */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editing ? t('Edit Pemasok', 'Edit Supplier') : t('Tambah Pemasok Baru', 'Add New Supplier')}
        subtitle={t(
          'Catat informasi kontak dan daftar barang yang disediakan pemasok.',
          'Record supplier contact info and the goods they supply.'
        )}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t('Nama Pemasok *', 'Supplier Name *')}
            </label>
            <input
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder={t('Contoh: UD Sumber Kopi Nusantara', 'e.g. Nusantara Coffee Wholesale')}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t('Nomor Kontak / WhatsApp', 'Phone / WhatsApp Number')}
            </label>
            <input
              type="text"
              value={kontak}
              onChange={(e) => setKontak(e.target.value)}
              placeholder="0811-xxxx-xxxx"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t('Alamat', 'Address')}
            </label>
            <input
              type="text"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder={t('Alamat gudang atau toko pemasok', 'Supplier store or warehouse address')}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t(
                'Produk yang Disediakan (pisahkan dengan koma)',
                'Supplied Products (comma-separated)'
              )}
            </label>
            <input
              type="text"
              value={produkText}
              onChange={(e) => setProdukText(e.target.value)}
              placeholder={t(
                'Biji Kopi Robusta, Gula Aren Cair, Kemasan Botol',
                'Robusta Coffee Beans, Palm Sugar Syrup, Bottles'
              )}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#111827] mb-1.5">
              {t('Catatan Pemasok', 'Supplier Notes')}
            </label>
            <textarea
              rows={2}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder={t(
                'Jadwal kirim, minimal order, atau syarat diskon',
                'Delivery schedule, MOQ, or discount terms'
              )}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] transition-all"
            />
          </div>
          <div className="pt-4 border-t border-[#E9ECEF] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2.5 text-sm font-medium text-[#111827] bg-white border border-[#E9ECEF] hover:bg-[#F1F3F5] rounded-[11px] transition-colors"
            >
              {t('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors"
            >
              {t('Simpan Pemasok', 'Save Supplier')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Pemasok */}
      <Modal
        isOpen={Boolean(detailSupplier)}
        onClose={() => setDetailSupplier(null)}
        title={detailSupplier?.nama || ''}
        subtitle={`${detailSupplier?.kontak || '-'} · ${detailSupplier?.alamat || '-'}`}
        maxWidthClass="max-w-xl"
      >
        {detailSupplier && (
          <div className="space-y-4">
            <div className="text-sm">
              <p className="text-xs font-semibold text-[#6B7280]">
                {t('Produk yang Disediakan', 'Supplied Products')}
              </p>
              <p className="text-[#111827] mt-1">
                {detailSupplier.produkDisediakan.length > 0
                  ? detailSupplier.produkDisediakan.join(' · ')
                  : '-'}
              </p>
            </div>
            {detailSupplier.catatan && (
              <div className="text-sm">
                <p className="text-xs font-semibold text-[#6B7280]">{t('Catatan', 'Notes')}</p>
                <p className="text-[#111827] mt-1">{detailSupplier.catatan}</p>
              </div>
            )}
            <CollapsibleCard
              title={t('Riwayat Pembelian dari Pemasok Ini', 'Purchase History from This Supplier')}
              countLabel={`${getPurchaseStats(detailSupplier.id).list.length} ${t('order', 'orders')}`}
              defaultOpen={getPurchaseStats(detailSupplier.id).list.length > 0}
            >
              {getPurchaseStats(detailSupplier.id).list.length === 0 ? (
                <p className="py-3 text-xs text-[#6B7280]">
                  {t('Belum ada riwayat pembelian tercatat.', 'No purchase history recorded.')}
                </p>
              ) : (
                <ul className="divide-y divide-[#F1F3F5]">
                  {getPurchaseStats(detailSupplier.id).list.map((po) => (
                    <li key={po.id} className="py-2.5 flex justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#111827]">
                          {po.nomorPO}
                        </span>{' '}
                        · <span className="text-[#6B7280]">{formatDateTimeID(po.tanggal)}</span>
                        <p className="text-[#6B7280] mt-0.5">
                          {po.items.map((i) => `${i.qty}x ${i.productName}`).join(', ')}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-[#111827] shrink-0">
                        {formatIDR(po.totalBiaya)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CollapsibleCard>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteSupplier(deleteTarget.id);
        }}
        title={t('Hapus Data Pemasok?', 'Delete Supplier?')}
        description={t(
          `Pemasok "${deleteTarget?.nama || ''}" akan dihapus dari daftar pemasok aktif.`,
          `Supplier "${deleteTarget?.nama || ''}" will be removed from active suppliers.`
        )}
        confirmLabel={t('Hapus Pemasok', 'Delete Supplier')}
      />
    </div>
  );
};
