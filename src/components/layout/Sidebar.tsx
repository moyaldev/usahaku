import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Calculator,
  Users,
  Truck,
  ClipboardList,
  Wallet,
  CalendarClock,
  BarChart3,
  Settings,
  X,
  LogOut,
  KeyRound,
  StickyNote,
  Headset,
  Search,
  ChevronRight,
  Store,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { usePreferences } from '../../context/PreferencesContext';
import { PageKey } from '../../types/business';
import { formatDateID, formatIDR } from '../../utils/formatters';
import { ProfileAvatar } from '../ui/ProfileAvatar';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
}

interface NavGroup {
  labelId: string;
  labelEn: string;
  items: {
    key: PageKey;
    titleId: string;
    titleEn: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    labelId: 'NAVIGASI',
    labelEn: 'NAVIGATION',
    items: [
      { key: 'dashboard', titleId: 'Dashboard', titleEn: 'Dashboard', icon: LayoutDashboard },
      { key: 'penjualan', titleId: 'Penjualan', titleEn: 'Sales', icon: ShoppingBag },
      { key: 'produk', titleId: 'Produk', titleEn: 'Products', icon: Package },
      { key: 'pesanan', titleId: 'Pesanan', titleEn: 'Orders', icon: CalendarClock },
      { key: 'pelanggan', titleId: 'Pelanggan', titleEn: 'Customers', icon: Users },
      { key: 'pemasok', titleId: 'Pemasok', titleEn: 'Suppliers', icon: Truck },
      { key: 'pembelian', titleId: 'Pembelian', titleEn: 'Purchases', icon: ClipboardList },
      { key: 'keuangan', titleId: 'Keuangan', titleEn: 'Finance', icon: Wallet },
      { key: 'kalkulator', titleId: 'Kalkulator', titleEn: 'Pricing', icon: Calculator },
      { key: 'catatan', titleId: 'Catatan', titleEn: 'Notes', icon: StickyNote },
      { key: 'laporan', titleId: 'Laporan', titleEn: 'Reports', icon: BarChart3 },
      { key: 'bantuan', titleId: 'Bantuan', titleEn: 'Support', icon: Headset },
    ],
  },
];

interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  page: PageKey;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  collapsed,
}) => {
  const { activePage, setActivePage, data, lowStockProducts, logout, isAdmin, user } = useStore();
  const { t } = usePreferences();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pendingOrdersCount = data.orders.filter(
    (o) => o.status === 'menunggu' || o.status === 'diproses'
  ).length;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        if (searchInputRef.current && window.innerWidth >= 1024) {
          e.preventDefault();
          searchInputRef.current.focus();
          setSearchFocused(true);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleShortcut);
    };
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
          subtitle: `${formatIDR(p.hargaJual)} · ${p.stok} ${p.satuan}`,
          badge: t('Produk', 'Product'),
          page: 'produk',
        });
      }
      if (results.length >= 6) break;
    }

    for (const c of data.customers) {
      if (results.length >= 8) break;
      if (c.nama.toLowerCase().includes(q) || c.kontak.toLowerCase().includes(q)) {
        results.push({
          id: `cust_${c.id}`,
          title: c.nama,
          subtitle:
            c.totalUtang > 0
              ? `${t('Utang', 'Debt')} ${formatIDR(c.totalUtang)}`
              : c.kontak || t('Pelanggan', 'Customer'),
          badge: t('Pelanggan', 'Customer'),
          page: 'pelanggan',
        });
      }
    }

    for (const s of data.sales) {
      if (results.length >= 10) break;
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
      if (results.length >= 12) break;
      if (o.judul.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q)) {
        results.push({
          id: `ord_${o.id}`,
          title: o.judul,
          subtitle: `${o.customerName} · ${formatDateID(o.tenggatWaktu)}`,
          badge: t('Pesanan', 'Order'),
          page: 'pesanan',
        });
      }
    }

    for (const n of data.notes || []) {
      if (results.length >= 14) break;
      if (n.judul.toLowerCase().includes(q) || n.isi.toLowerCase().includes(q)) {
        results.push({
          id: `note_${n.id}`,
          title: n.judul,
          subtitle: n.isi.trim() ? n.isi.trim().slice(0, 48) : formatDateID(n.tanggal),
          badge: t('Catatan', 'Note'),
          page: 'catatan',
        });
      }
    }

    return results.slice(0, 7);
  }, [data.customers, data.notes, data.orders, data.products, data.sales, searchQuery, t]);

  const handleSelect = (page: PageKey) => {
    setActivePage(page);
    onCloseMobile();
  };

  const ownerDisplayName = data.profile.namaPemilik || data.profile.namaUsaha || 'UsahaKu';

  const renderContent = (isMobileDrawer = false) => {
    const isCompact = collapsed && !isMobileDrawer;

    const baseItems = NAV_GROUPS[0].items;

    return (
      <div
        className={`flex flex-col h-full max-h-screen bg-[#0F1711] text-white select-none transition-all duration-200 ${
          isCompact ? 'w-[80px]' : 'w-[244px]'
        }`}
      >
        {/* Top Brand Row with UsahaKu Store Logo */}
        <div
          className={`h-16 flex items-center justify-between shrink-0 ${
            isCompact ? 'px-3 justify-center' : 'px-5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] rounded-[10px]"
          >
            <span className="w-9 h-9 rounded-[11px] bg-[#F5C438] text-[#0F1711] flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(245,196,56,0.28)]">
              <Store className="w-[18px] h-[18px]" />
            </span>
            {!isCompact && (
              <span className="text-[17px] font-bold tracking-tight text-white truncate">
                UsahaKu
              </span>
            )}
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={t('Tutup menu', 'Close menu')}
              className="lg:hidden p-2 -mr-1 text-white/70 hover:text-white hover:bg-white/10 rounded-[10px]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Workspace Card + Search Bar */}
        {!isCompact && (
          <div className="px-4 space-y-2.5 pb-3 shrink-0">
            <button
              type="button"
              onClick={() => handleSelect('pengaturan')}
              className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[14px] bg-[#17221A] hover:bg-[#1D2B21] border border-[#243228] transition-colors text-left group"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-medium text-white/45 leading-tight">
                  Workspace
                </p>
                <p className="text-xs font-semibold text-white truncate mt-0.5">
                  {data.profile.namaUsaha}
                </p>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-white/40 group-hover:text-white/75 shrink-0" />
            </button>

            {/* Dark Integrated Search Box */}
            <div ref={searchBoxRef} className="relative">
              <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={!isMobileDrawer ? searchInputRef : undefined}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={t('Cari...', 'Search for...')}
                aria-label={t('Pencarian cepat', 'Quick search')}
                className="w-full pl-8 pr-8 py-2 text-xs bg-[#162019] border border-[#243228] rounded-[11px] text-white placeholder:text-white/40 focus:outline-none focus:border-[#22C55E]/60 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Hapus pencarian', 'Clear search')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-2 bg-[#162019] border border-[#2A3A2E] rounded-[14px] shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden z-50">
                  <div className="px-3 py-2 border-b border-[#243228] text-[10px] font-semibold text-white/55">
                    {t('Hasil', 'Results')} ({searchResults.length})
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="p-3.5 text-xs text-center text-white/55">
                      {t('Tidak ada hasil.', 'No matches.')}
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#243228] max-h-64 overflow-y-auto">
                      {searchResults.map((res) => (
                        <li key={res.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setActivePage(res.page);
                              setSearchFocused(false);
                              setSearchQuery('');
                              onCloseMobile();
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-[#1E2C22] transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-white truncate">
                                {res.title}
                              </p>
                              <p className="text-[10px] text-white/55 truncate mt-0.5">
                                {res.subtitle}
                              </p>
                            </div>
                            <span className="px-1.5 py-0.5 text-[9px] font-semibold rounded bg-[#22C55E]/20 text-[#4ADE80] shrink-0">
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
          </div>
        )}

        {/* Scrollable Navigation Links */}
        <nav
          className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-3.5 py-1 space-y-1"
          aria-label={t('Menu utama', 'Main menu')}
        >
          {!isCompact && (
            <p className="px-2 pb-1 text-[10px] font-semibold text-white/40 uppercase tracking-[0.12em]">
              {t('NAVIGASI', 'NAVIGATION')}
            </p>
          )}

          <ul className="space-y-1">
            {baseItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.key;
              const badgeCount =
                item.key === 'produk'
                  ? lowStockProducts.length
                  : item.key === 'pesanan'
                  ? pendingOrdersCount
                  : 0;
              const itemTitle = t(item.titleId, item.titleEn);

              return (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item.key)}
                    title={isCompact ? itemTitle : undefined}
                    className={`relative w-full flex items-center justify-between gap-2.5 rounded-[12px] text-[13px] transition-all min-h-[40px] ${
                      isCompact ? 'justify-center px-0' : 'px-2.5 py-1.5'
                    } ${
                      isActive
                        ? 'bg-[#1B261E] border border-[#2B3B2F] text-white font-semibold'
                        : 'text-white/60 hover:text-white hover:bg-white/[0.05] border border-transparent font-medium'
                    }`}
                  >
                    <span
                      className={`flex items-center gap-2.5 min-w-0 ${
                        isCompact ? 'justify-center' : ''
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 transition-colors ${
                          isActive
                            ? 'bg-white text-[#0F1711] shadow-xs'
                            : 'text-white/60'
                        }`}
                      >
                        <Icon className="w-[16px] h-[16px]" />
                      </span>
                      {!isCompact && (
                        <span className="truncate whitespace-nowrap">{itemTitle}</span>
                      )}
                    </span>

                    {!isCompact && badgeCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#22C55E] text-[#08120A] text-[10px] font-mono tabular-nums font-bold flex items-center justify-center shrink-0">
                        {badgeCount}
                      </span>
                    )}
                    {isCompact && badgeCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#22C55E]"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom Settings + User Account Footer */}
        <div className="px-3.5 pt-2 pb-3.5 border-t border-[#1C2820] space-y-2 shrink-0">
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleSelect('pengaturan')}
              title={isCompact ? t('Pengaturan', 'Settings') : undefined}
              className={`w-full flex items-center gap-2.5 rounded-[11px] text-[13px] min-h-[38px] transition-colors ${
                isCompact ? 'justify-center px-0' : 'px-2.5 py-1.5'
              } ${
                activePage === 'pengaturan'
                  ? 'bg-[#1B261E] border border-[#2B3B2F] text-white font-semibold'
                  : 'text-white/60 hover:text-white hover:bg-white/[0.05] border border-transparent font-medium'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                  activePage === 'pengaturan' ? 'bg-white text-[#0F1711]' : 'text-white/60'
                }`}
              >
                <Settings className="w-4 h-4" />
              </span>
              {!isCompact && <span>{t('Pengaturan', 'Settings')}</span>}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSelect('lisensi')}
                title={isCompact ? t('Lisensi', 'Licenses') : undefined}
                className={`w-full flex items-center gap-2.5 rounded-[11px] text-[13px] min-h-[38px] transition-colors ${
                  isCompact ? 'justify-center px-0' : 'px-2.5 py-1.5'
                } ${
                  activePage === 'lisensi'
                    ? 'bg-[#1B261E] border border-[#2B3B2F] text-white font-semibold'
                    : 'text-[#4ADE80] hover:bg-white/[0.05] border border-transparent font-medium'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                    activePage === 'lisensi' ? 'bg-white text-[#0F1711]' : 'text-[#4ADE80]'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                </span>
                {!isCompact && <span>{t('Lisensi', 'Licenses')}</span>}
              </button>
            )}
          </div>

          {!isCompact && (
            <p className="px-2 pt-1 text-[10px] font-semibold text-white/40 uppercase tracking-[0.12em]">
              {t('AKUN PENGGUNA', 'USER ACCOUNT')}
            </p>
          )}

          <div
            className={`flex items-center gap-2.5 pt-0.5 ${
              isCompact ? 'justify-center' : 'justify-between px-1.5'
            }`}
          >
            {!isCompact && (
              <button
                type="button"
                onClick={() => handleSelect('pengaturan')}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
              >
                <ProfileAvatar
                  avatarUrl={data.profile.avatarUrl}
                  name={ownerDisplayName}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-white truncate group-hover:text-[#4ADE80] transition-colors">
                    {ownerDisplayName}
                  </p>
                  <p className="text-[10px] font-mono text-white/45 truncate">
                    {user?.registrationId || 'UK'}
                  </p>
                </div>
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              title={t('Keluar', 'Sign Out')}
              aria-label={t('Keluar', 'Sign Out')}
              className="p-2 text-white/50 hover:text-[#F87171] hover:bg-white/[0.06] rounded-[10px] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:h-screen shrink-0">
        {renderContent(false)}
      </aside>
      {/* Spacer matching current sidebar width */}
      <div
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[80px]' : 'w-[244px]'
        }`}
        aria-hidden="true"
      />

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#070C09]/65 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
};
