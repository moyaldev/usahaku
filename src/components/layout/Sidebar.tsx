import React from 'react';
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
  Store,
  X,
  LogOut,
  ChevronRight,
  KeyRound,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { PageKey } from '../../types/business';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed: boolean;
}

interface NavGroup {
  label: string;
  items: { key: PageKey; title: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [{ key: 'dashboard', title: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'MANAJEMEN USAHA',
    items: [
      { key: 'penjualan', title: 'Penjualan', icon: ShoppingBag },
      { key: 'produk', title: 'Produk & Stok', icon: Package },
      { key: 'pesanan', title: 'Pesanan & Agenda', icon: CalendarClock },
      { key: 'pelanggan', title: 'Pelanggan & Utang', icon: Users },
      { key: 'pemasok', title: 'Pemasok', icon: Truck },
      { key: 'pembelian', title: 'Pembelian Stok', icon: ClipboardList },
    ],
  },
  {
    label: 'KEUANGAN',
    items: [
      { key: 'keuangan', title: 'Keuangan', icon: Wallet },
      { key: 'kalkulator', title: 'Kalkulator Harga', icon: Calculator },
    ],
  },
  {
    label: 'ANALITIK',
    items: [{ key: 'laporan', title: 'Laporan & Ekspor', icon: BarChart3 }],
  },
  {
    label: 'LAINNYA',
    items: [{ key: 'pengaturan', title: 'Pengaturan', icon: Settings }],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  collapsed,
}) => {
  const { activePage, setActivePage, data, lowStockProducts, logout, isAdmin } = useStore();
  const pendingOrdersCount = data.orders.filter(
    (o) => o.status === 'menunggu' || o.status === 'diproses'
  ).length;

  const handleSelect = (page: PageKey) => {
    setActivePage(page);
    onCloseMobile();
  };

  const renderContent = (isMobileDrawer = false) => {
    const isCompact = collapsed && !isMobileDrawer;

    return (
      <div
        className={`flex flex-col h-full max-h-screen bg-white border-r border-[#E8EBF2] text-[#182230] select-none transition-all duration-200 ${
          isCompact ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        {/* Brand Header */}
        <div
          className={`h-16 flex items-center justify-between border-b border-[#E8EBF2] shrink-0 ${
            isCompact ? 'px-3 justify-center' : 'px-5'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] rounded-[10px]"
          >
            <span className="w-9 h-9 rounded-[10px] bg-[#15803D] text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(21,128,61,0.28)]">
              <Store className="w-5 h-5" />
            </span>
            {!isCompact && (
              <div className="min-w-0">
                <span className="block text-[17px] font-bold tracking-tight text-[#0F3D2E] leading-tight">
                  UsahaKu
                </span>
                <span className="block text-[11px] font-medium text-[#5D677B] leading-tight truncate">
                  Kelola Usaha Lebih Mudah
                </span>
              </div>
            )}
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu navigasi"
              className="lg:hidden p-2 -mr-1 text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] rounded-[10px]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav
          className="flex-1 min-h-0 overflow-y-auto sidebar-scroll py-4 px-3 space-y-5"
          aria-label="Menu utama"
        >
          {(isAdmin
            ? [
                ...NAV_GROUPS,
                {
                  label: 'ADMIN LYNK.ID',
                  items: [{ key: 'lisensi' as PageKey, title: 'Kelola Lisensi', icon: KeyRound }],
                },
              ]
            : NAV_GROUPS
          ).map((group) => (
            <div key={group.label}>
              {!isCompact && (
                <p className="px-3 mb-2 text-[11px] font-bold text-[#5D677B] uppercase tracking-[0.06em]">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.key;
                  const badgeCount =
                    item.key === 'produk'
                      ? lowStockProducts.length
                      : item.key === 'pesanan'
                      ? pendingOrdersCount
                      : 0;

                  return (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.key)}
                        title={isCompact ? item.title : undefined}
                        className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[10px] text-[13px] transition-colors min-h-[42px] lg:min-h-[38px] ${
                          isCompact ? 'justify-center px-0' : ''
                        } ${
                          isActive
                            ? 'bg-[#E8F8F0] text-[#15803D] font-semibold'
                            : 'text-[#5D677B] hover:text-[#182230] hover:bg-[#F2F4FA] font-medium'
                        }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#15803D]"
                          />
                        )}
                        <span
                          className={`flex items-center gap-2.5 min-w-0 ${
                            isCompact ? 'justify-center' : ''
                          }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              isActive ? 'text-[#15803D]' : 'text-[#5D677B]'
                            }`}
                          />
                          {!isCompact && (
                            <span className="truncate whitespace-nowrap">{item.title}</span>
                          )}
                        </span>
                        {!isCompact && badgeCount > 0 && (
                          <span
                            className={`text-[11px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-[6px] ${
                              item.key === 'produk'
                                ? 'bg-[#FEF5E7] text-[#B45309]'
                                : 'bg-[#E8F8F0] text-[#15803D]'
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Business Profile Footer */}
        <div className="p-3 border-t border-[#E8EBF2] shrink-0 bg-white">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelect('pengaturan')}
              title={data.profile.namaUsaha}
              className={`flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-[12px] bg-[#F7F8FC] hover:bg-[#E8F8F0] border border-[#E8EBF2] transition-colors text-left ${
                isCompact ? 'justify-center px-1.5' : ''
              }`}
            >
              <div className="w-8 h-8 rounded-[8px] bg-[#0F3D2E] text-white overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold">
                {data.profile.namaUsaha.slice(0, 2).toUpperCase()}
              </div>
              {!isCompact && (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#182230] truncate">
                      {data.profile.namaUsaha}
                    </p>
                    <p className="text-[11px] text-[#5D677B] truncate">
                      {data.profile.kategoriUsaha || 'UMKM'} · IDR
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#5D677B] shrink-0" />
                </>
              )}
            </button>

            {!isCompact && (
              <button
                type="button"
                onClick={() => void logout()}
                title="Keluar dari akun"
                aria-label="Keluar dari akun"
                className="p-2.5 text-[#5D677B] hover:text-[#EF5350] hover:bg-[#FDECEC] rounded-[10px] transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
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
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
        aria-hidden="true"
      />

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F3D2E]/45 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
};
