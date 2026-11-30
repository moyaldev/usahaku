import React from 'react';
import {
  LayoutDashboard,
  Menu,
  Package,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { PageKey } from '../../types/business';

interface MobileBottomNavProps {
  onOpenDrawer: () => void;
}

const MOBILE_ITEMS: { key: PageKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { key: 'penjualan', label: 'Jual', icon: ShoppingBag },
  { key: 'produk', label: 'Produk', icon: Package },
  { key: 'keuangan', label: 'Keuangan', icon: Wallet },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenDrawer }) => {
  const { activePage, setActivePage } = useStore();

  return (
    <nav
      aria-label="Navigasi cepat seluler"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-t border-[#E8EBF2] grid grid-cols-5 px-1"
    >
      {MOBILE_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activePage === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => setActivePage(item.key)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              isActive ? 'text-[#15803D] font-semibold' : 'text-[#5D677B]'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" />
            <span>{item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenDrawer}
        className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#5D677B] hover:text-[#182230]"
      >
        <Menu className="w-[18px] h-[18px]" />
        <span>Lainnya</span>
      </button>
    </nav>
  );
};
