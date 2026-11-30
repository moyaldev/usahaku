import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePreferences } from '../../context/PreferencesContext';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { t } = usePreferences();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-[#FEF5E7] border-b border-[#F5A623]/40 text-[#92400E] px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
      <span>
        {t(
          'Anda sedang offline. Aplikasi tetap terbuka; perubahan akan tersinkronkan otomatis saat internet tersambung kembali.',
          'You are offline. The app stays open; changes will sync automatically once reconnected.'
        )}
      </span>
    </div>
  );
};
