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
  Settings,
  ShoppingBag,
  StickyNote,
  Users,
  KeyRound,
  Headset,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { usePreferences } from '../../context/PreferencesContext';
import { PageKey } from '../../types/business';
import { formatDateID } from '../../utils/formatters';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeLanguageControls } from '../ui/ThemeLanguageControls';
import { ProfileAvatar } from '../ui/ProfileAvatar';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  onToggleCollapse: () => void;
  onQuickSale: () => void;
}

const PAGE_META: Record<PageKey, { titleId: string; titleEn: string }> = {
  dashboard: { titleId: 'Dashboard', titleEn: 'Dashboard' },
  penjualan: { titleId: 'Penjualan', titleEn: 'Sales' },
  produk: { titleId: 'Produk & Stok', titleEn: 'Products' },
  pesanan: { titleId: 'Pesanan', titleEn: 'Orders' },
  catatan: { titleId: 'Catatan', titleEn: 'Notes' },
  pelanggan: { titleId: 'Pelanggan', titleEn: 'Customers' },
  pemasok: { titleId: 'Pemasok', titleEn: 'Suppliers' },
  pembelian: { titleId: 'Pembelian', titleEn: 'Purchases' },
  keuangan: { titleId: 'Keuangan', titleEn: 'Finance' },
  kalkulator: { titleId: 'Kalkulator', titleEn: 'Pricing' },
  laporan: { titleId: 'Laporan', titleEn: 'Reports' },
  bantuan: { titleId: 'Bantuan', titleEn: 'Support' },
  pengaturan: { titleId: 'Pengaturan', titleEn: 'Settings' },
  lisensi: { titleId: 'Lisensi', titleEn: 'Licenses' },
};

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

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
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

  const pendingOrders = useMemo(
    () =>
      data.orders.filter((o) => o.status === 'menunggu' || o.status === 'diproses'),
    [data.orders]
  );

  const totalNotifCount = lowStockProducts.length + pendingOrders.length;
  const pageInfo = PAGE_META[activePage];
  const ownerDisplayName = data.profile.namaPemilik || data.profile.namaUsaha || 'UsahaKu';

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#F8F9FA]/90 backdrop-blur-md px-4 lg:px-7 flex items-center justify-between gap-3 shrink-0 lg:rounded-t-[24px]">
      {/* Left: Drawer / Collapse Trigger + Crisp Page Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('Buka menu', 'Open menu')}
          className="lg:hidden p-2 -ml-1 text-[#6B7280] hover:text-[#111827] hover:bg-white rounded-[10px] min-w-[40px] min-h-[40px] flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={t('Perkecil sidebar', 'Toggle sidebar')}
          title={t('Perkecil / perluas sidebar', 'Toggle sidebar')}
          className="hidden lg:flex p-2 -ml-1 text-[#6B7280] hover:text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] items-center justify-center transition-colors shrink-0"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <h1 className="text-[20px] sm:text-[22px] font-bold text-[#111827] tracking-tight truncate">
          {t(pageInfo.titleId, pageInfo.titleEn)}
        </h1>
      </div>

      {/* Right: Circular Bell + Profile Menu Card + Dark Primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton variant="header" />

        {/* Notifications Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label={t('Notifikasi', 'Notifications')}
            className="relative w-9 h-9 rounded-full bg-[#F1F3F5] hover:bg-[#E5E7EB] text-[#111827] transition-colors flex items-center justify-center"
          >
            <Bell className="w-4 h-4" />
            {totalNotifCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                {totalNotifCount > 9 ? '9+' : totalNotifCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-76 sm:w-80 bg-white border border-[#E9ECEF] rounded-[18px] shadow-[0_18px_44px_rgba(15,23,17,0.14)] overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#E9ECEF] flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">
                  {t('Notifikasi', 'Notifications')}
                </span>
                <span className="text-[11px] font-mono font-semibold text-[#6B7280]">
                  {totalNotifCount}
                </span>
              </div>

              {totalNotifCount === 0 ? (
                <div className="p-5 text-center text-xs text-[#6B7280]">
                  {t('Tidak ada notifikasi baru.', 'No new alerts.')}
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E9ECEF]">
                  {lowStockProducts.slice(0, 4).map((p) => (
                    <button
                      key={`low_${p.id}`}
                      type="button"
                      onClick={() => {
                        setActivePage('produk');
                        setNotifOpen(false);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-[#F8F9FA] flex items-start gap-2.5 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-[9px] bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0 mt-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#111827] truncate">
                          {p.nama}
                        </p>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {t('Sisa', 'Left')} {p.stok} {p.satuan}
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
                      className="w-full px-4 py-3 text-left hover:bg-[#F8F9FA] flex items-start gap-2.5 transition-colors"
                    >
                      <span className="w-7 h-7 rounded-[9px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0 mt-0.5">
                        <CalendarClock className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#111827] truncate">
                          {o.judul}
                        </p>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {o.customerName} · {formatDateID(o.tenggatWaktu)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User Profile Dropdown (contains Theme + Language switcher card) */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label={t('Menu akun', 'Account menu')}
            className="flex items-center gap-2 p-1 rounded-full hover:bg-[#F1F3F5] transition-colors"
          >
            <ProfileAvatar
              avatarUrl={data.profile.avatarUrl}
              name={ownerDisplayName}
              size="sm"
            />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-white border border-[#E9ECEF] rounded-[18px] shadow-[0_18px_44px_rgba(15,23,17,0.14)] overflow-hidden z-50">
              <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#E9ECEF] flex items-center gap-3">
                <ProfileAvatar
                  avatarUrl={data.profile.avatarUrl}
                  name={ownerDisplayName}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#111827] truncate">
                    {ownerDisplayName}
                  </p>
                  <p className="text-[11px] font-mono text-[#16A34A] font-semibold truncate">
                    ID: {user?.registrationId || '-'}
                  </p>
                  <p className="text-[10px] font-medium text-[#6B7280] mt-0.5">
                    {isSyncingWrite ? t('Menyimpan...', 'Syncing...') : 'Cloud Sync'}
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
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <Settings className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Pengaturan', 'Settings')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('pelanggan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <Users className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Pelanggan', 'Customers')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('produk');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <Package className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Produk', 'Products')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('penjualan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <ShoppingBag className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Penjualan', 'Sales')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('catatan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <StickyNote className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Catatan', 'Notes')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage('bantuan');
                    setProfileOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#111827] hover:bg-[#F1F3F5] rounded-[10px] transition-colors"
                >
                  <Headset className="w-4 h-4 text-[#6B7280]" />
                  <span>{t('Bantuan', 'Support')}</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('lisensi');
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] rounded-[10px] transition-colors"
                  >
                    <KeyRound className="w-4 h-4 text-[#15803D]" />
                    <span>{t('Lisensi', 'Licenses')}</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#E9ECEF]" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#C25943] hover:bg-[#FCEAE6] rounded-[10px] transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('Keluar', 'Sign Out')}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Obsidian Dark Primary CTA */}
        <button
          type="button"
          onClick={onQuickSale}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[10px] transition-colors whitespace-nowrap shrink-0 h-9"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{t('Catat Penjualan', 'New Sale')}</span>
          <span className="sm:hidden">{t('Jual', 'Sell')}</span>
        </button>
      </div>
    </header>
  );
};
