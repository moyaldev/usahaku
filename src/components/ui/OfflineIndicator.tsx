import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FEF5E7] border-b border-[#F5A623]/40 text-[#92400E] px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
      <span>
        Anda sedang offline. Aplikasi tetap terbuka; perubahan akan tersinkronkan otomatis saat internet tersambung kembali.
      </span>
    </div>
  );
};
