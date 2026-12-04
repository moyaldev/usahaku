import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  LogOut,
  Menu,
  Package,
  PanelLeft,
  Plus,
  Search,
  Settings,
  ShoppingBag,
  StickyNote,
  Users,
  X,
  KeyRound,
  Headset,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { usePreferences } from '../../context/PreferencesContext';
import { PageKey } from '../../types/business';
import { formatDateID, formatIDR } from '../../utils/formatters';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeLanguageControls } from '../ui/ThemeLanguageControls';
import { ProfileAvatar } from '../ui/ProfileAvatar';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  onToggleCollapse: () => void;
  onQuickSale: () => void;
}

const PAGE_META: Record<
  PageKey,
  { titleId: string; titleEn: string; groupId: string; groupEn: string }
> = {
  dashboard: { titleId: 'Dashboard', titleEn: 'Dashboard', groupId: 'OVERVIEW', groupEn: 'OVERVIEW' },
  penjualan: { titleId: 'Manajemen Penjualan', titleEn: 'Sales Management', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  produk: { titleId: 'Produk & Stok', titleEn: 'Products & Stock', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  pesanan: { titleId: 'Pesanan & Agenda', titleEn: 'Orders & Schedule', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  catatan: { titleId: 'Catatan Usaha', titleEn: 'Business Notes', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  pelanggan: { titleId: 'Pelanggan & Utang', titleEn: 'Customers & Credit', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  pemasok: { titleId: 'Pemasok', titleEn: 'Suppliers', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  pembelian: { titleId: 'Pembelian Stok', titleEn: 'Stock Purchases', groupId: 'MANAJEMEN USAHA', groupEn: 'OPERATIONS' },
  keuangan: { titleId: 'Keuangan & Arus Kas', titleEn: 'Finance & Cashflow', groupId: 'KEUANGAN', groupEn: 'FINANCE' },
  kalkulator: { titleId: 'Kalkulator Harga', titleEn: 'Pricing Calculator', groupId: 'KEUANGAN', groupEn: 'FINANCE' },
  laporan: { titleId: 'Laporan & Analisis', titleEn: 'Reports & Analytics', groupId: 'ANALITIK', groupEn: 'ANALYTICS' },
  bantuan: { titleId: 'Layanan & Bantuan', titleEn: 'Help & Support', groupId: 'LAINNYA', groupEn: 'OTHER' },
  pengaturan: { titleId: 'Pengaturan Usaha', titleEn: 'Business Settings', groupId: 'LAINNYA', groupEn: 'OTHER' },
  lisensi: { titleId: 'Nomor Registrasi', titleEn: 'Registration IDs', groupId: 'ADMIN SISTEM', groupEn: 'SYSTEM ADMIN' },
};

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  page: PageKey;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  onOpenMobileMenu,
  onToggleCollapse,
  onQuickSale,
}) => {
  const {
    activePage,
    setActivePage,
    data,
    lowStockProducts,
    user,
    logout,
    isSyncingWrite,
    isAdmin,
  } = useStore();
  const { t } = usePreferences();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo<SearchResultItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: SearchResultItem[] = [];

    for (const p of data.products) {
      if (p.nama.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) {
        results.push({
          id: `prd_${p.id}`,
          title: p.nama,
          subtitle: `${formatIDR(p.hargaJual)} · ${t('Stok', 'Stock')} ${p.stok} ${p.satuan}`,
          badge: t('Produk', 'Product'),
          page: 'produk',
        });
      }
      if (results.length >= 8) break;
    }

    for (const c of data.customers) {
      if (results.length >= 10) break;
      if (c.nama.toLowerCase().includes(q) || c.kontak.toLowerCase().includes(q)) {
        results.push({
          id: `cust_${c.id}`,
          title: c.nama,
          subtitle: c.totalUtang > 0 ? `${t('Utang', 'Debt')} ${formatIDR(c.totalUtang)}` : c.kontak || t('Pelanggan', 'Customer'),
          badge: t('Pelanggan', 'Customer'),
          page: 'pelanggan',
        });
      }
    }

    for (const s of data.sales) {
      if (results.length >= 12) break;
      if (
        s.nomorInvoice.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q)
      ) {
        results.push({
          id: `sale_${s.id}`,
          title: `${s.nomorInvoice} · ${s.customerName}`,
          subtitle: `${formatIDR(s.totalHarga)} · ${s.metodePembayaran}`,
          badge: t('Penjualan', 'Sale'),
          page: 'penjualan',
        });
      }
    }

    for (const o of data.orders) {
      if (results.length >= 14) break;
      if (o.judul.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        results.push({
          id: `ord_${o.id}`,
          title: o.judul,
          subtitle: `${o.customerName} · ${t('Tenggat', 'Due')} ${formatDateID(o.tenggatWaktu)}`,
          badge: t('Pesanan', 'Order'),
          page: 'pesanan',
        });
      }
    }

    for (const n of data.notes || []) {
      if (results.length >= 16) break;
      if (n.judul.toLowerCase().includes(q) || n.isi.toLowerCase().includes(q)) {
        results.push({
          id: `note_${n.id}`,
          title: n.judul,
          subtitle: n.isi.trim() ? n.isi.trim().slice(0, 60) : formatDateID(n.tanggal),
          badge: t('Catatan', 'Note'),
          page: 'catatan',
        });
      }
    }

    return results.slice(0, 8);
  }, [data.customers, data.notes, data.orders, data.products, data.sales, searchQuery, t]);

  const pendingOrders = useMemo(
    () =>
      data.orders.filter((o) => o.status === 'menunggu' || o.status === 'diproses'),
    [data.orders]
  );

  const totalNotifCount = lowStockProducts.length + pendingOrders.length;
  const pageInfo = PAGE_META[activePage];

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E8EBF2] px-4 lg:px-6 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Toggle + Breadcrumb/Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 -ml-1 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] rounded-[10px] min-w-[40px] min-h-[40px] flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Perkecil atau perluas sidebar"
          title="Perkecil / perluas sidebar"
          className="hidden lg:flex p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] rounded-[10px] items-center justify-center transition-colors"
        >
          <PanelLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-[#5D677B] tracking-[0.04em]">
            <span>{t(pageInfo.groupId, pageInfo.groupEn)}</span>
            <span>/</span>
            <span className="text-[#15803D] truncate">{t(pageInfo.titleId, pageInfo.titleEn)}</span>
          </div>
          <h1 className="text-[16px] lg:text-[17px] font-bold text-[#182230] truncate whitespace-nowrap leading-tight">
            {t(pageInfo.titleId, pageInfo.titleEn)}
          </h1>
        </div>
      </div>

      {/* Center / Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block">
          <Search className="w-4 h-4 text-[#5D677B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder={t('Cari produk, pelanggan, transaksi...', 'Search products, customers, sales...')}
            aria-label={t('Pencarian cepat', 'Quick search')}
            className="w-52 xl:w-72 pl-9 pr-8 py-2 text-xs bg-[#F7F8FC] border border-[#E8EBF2] rounded-[10px] text-[#182230] placeholder:text-[#5D677B]/70 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#15803D]/15 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('Hapus pencarian', 'Clear search')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5D677B] hover:text-[#182230]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchFocused && searchQuery.trim().length > 0 && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-[#DCE5DF] rounded-2xl shadow-[0_16px_40px_rgba(15,61,46,0.14)] overflow-hidden z-50">
              <div className="px-3.5 py-2.5 bg-[#F8FBF9] border-b border-[#E6EBE8] text-[11px] font-semibold text-[#5D677B]">
                {t('Hasil Pencarian', 'Search Results')} ({searchResults.length})
              </div>
              {searchResults.length === 0 ? (
                <div className="p-4 text-xs text-center text-[#5D677B]">
                  {t('Tidak ditemukan data yang cocok dengan', 'No matching records found for')} &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <ul className="divide-y divide-[#E8EBF2] max-h-72 overflow-y-auto">
                  {searchResults.map((res) => (
                    <li key={res.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePage(res.page);
                          setSearchFocused(false);
                          setSearchQuery('');
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F7F8FC] transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#182230] truncate">
                            {res.title}
                          </p>
                          <p className="text-[11px] text-[#5D677B] truncate mt-0.5">
                            {res.subtitle}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-[6px] bg-[#E8F8F0] text-[#15803D] shrink-0">
                          {res.badge}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* PWA Install Action */}
        <PWAInstallButton variant="header" />

        {/* Notifications Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifikasi usaha"
            className="relative p-2 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] rounded-[10px] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <Bell className="w-[18px] h-[18px]" />
            {totalNotifCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF5350] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                {totalNotifCount > 9 ? '9+' : totalNotifCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white border border-[#DCE5DF] rounded-2xl shadow-[0_16px_40px_rgba(15,61,46,0.14)] overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#F8FBF9] border-b border-[#E6EBE8] flex items-center justify-between">
                <span className="text-xs font-bold text-[#182230]">
                  {t('Notifikasi Usaha', 'Business Notifications')}
                </span>
                <span className="text-[11px] font-medium text-[#5D677B]">
                  {totalNotifCount} {t('perhatian', 'alerts')}
                </span>
              </div>

              {totalNotifCount === 0 ? (
                <div className="p-6 text-center text-xs text-[#5D677B]">
                  {t(
                    'Semua stok aman dan tidak ada pesanan tertunda saat ini.',
                    'All stock levels are healthy and no pending orders right now.'
                  )}
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E8EBF2]">
                  {lowStockProducts.slice(0, 4).map((p) => (
                    <button
                      key={`low_${p.id}`}
                      type="button"
                      onClick={() => {
                        setActivePage('produk');
                        setNotifOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-[#F7F8FC] flex items-start gap-2.5 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-[8px] bg-[#FEF5E7] text-[#F5A623] flex items-center justify-center shrink-0 mt-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#182230] truncate">
                          {t('Stok Menipis', 'Low Stock')}: {p.nama}
                        </p>
                        <p className="text-[11px] text-[#5D677B] mt-0.5">
                          {t('Tersisa', 'Remaining')} {p.stok} {p.satuan} ({t('batas min', 'min')} {p.stokMinimum})
                        </p>
                      </div>
                    </button>
                  ))}
                  {pendingOrders.slice(0, 4).map((o) => (
                    <button
                      key={`ord_${o.id}`}
                      type="button"
                      onClick={() => {
                        setActivePage('pesanan');
                        setNotifOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-[#F7F8FC] flex items-start gap-2.5 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-[8px] bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0 mt-0.5">
                        <CalendarClock className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#182230] truncate">
                          {o.judul}
                        </p>
                        <p className="text-[11px] text-[#5D677B] mt-0.5">
                          {o.customerName} · {t('Tenggat', 'Due')} {formatDateID(o.tenggatWaktu)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onQuickSale}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-[10px] shadow-[0_4px_12px_rgba(21,128,61,0.22)] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{t('Tambah Penjualan', 'New Sale')}</span>
          <span className="sm:hidden">{t('Jual', 'Sell')}</span>
        </button>

        {/* User Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label={t('Menu akun pengguna', 'User account menu')}
            className="flex items-center gap-2 p-1 rounded-[10px] hover:bg-[#F2F4FA] transition-colors"
          >
            <ProfileAvatar
              avatarUrl={data.profile.avatarUrl}
              name={data.profile.namaPemilik || data.profile.namaUsaha}
              size="sm"
            />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white border border-[#DCE5DF] rounded-2xl shadow-[0_16px_40px_rgba(15,61,46,0.14)] overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#F8FBF9] border-b border-[#E6EBE8] flex items-center gap-3">
                <ProfileAvatar
                  avatarUrl={data.profile.avatarUrl}
                  name={data.profile.namaPemilik || data.profile.namaUsaha}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#182230] truncate">
                    {data.profile.namaPemilik}
                  </p>
                  <p className="text-[11px] font-mono text-[#15803D] font-semibold truncate">
                    ID: {user?.registrationId || '-'}
                  </p>
                  <p className="text-[10px] font-medium text-[#16A36A] mt-0.5">
                    {isSyncingWrite
                      ? t('Menyinkronkan ke cloud...', 'Syncing to cloud...')
                      : t('Terhubung ke Cloud', 'Connected to Cloud')}
                  </p>
                </div>
              </div>
              <div className="px-2.5 pt-2.5">
                <ThemeLanguageControls variant="profile" />
              </div>
              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('pengaturan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <Settings className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Pengaturan & Backup', 'Settings & Backup')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('pelanggan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <Users className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Pelanggan & Utang', 'Customers & Credit')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('produk');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <Package className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Produk & Stok', 'Products & Stock')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('penjualan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <ShoppingBag className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Riwayat Penjualan', 'Sales History')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('catatan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <StickyNote className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Catatan Usaha', 'Business Notes')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('bantuan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#182230] hover:bg-[#F2F4FA] rounded-[8px] transition-colors"
                >
                  <Headset className="w-4 h-4 text-[#5D677B]" />
                  <span>{t('Layanan & Bantuan', 'Help & Support')}</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('lisensi');
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-[#E8F8F0] rounded-[8px] transition-colors"
                  >
                    <KeyRound className="w-4 h-4 text-[#15803D]" />
                    <span>{t('Nomor Registrasi', 'Registration IDs')}</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#E8EBF2]" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#EF5350] hover:bg-[#FDECEC] rounded-[8px] transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('Keluar Akun', 'Sign Out')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
