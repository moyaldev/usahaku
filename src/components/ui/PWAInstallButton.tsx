import React, { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { usePreferences } from '../../context/PreferencesContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { canInstall, isInstalled, isIOS, hasNativePrompt, promptInstall } = usePWAInstall();
  const { t } = usePreferences();
  const [showIOSModal, setShowIOSModal] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#E8F8F0] text-[#15803D] text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t('Aplikasi Sudah Terpasang di Perangkat', 'App Installed on Device')}</span>
        </div>
      );
    }
    return null;
  }

  if (!canInstall && variant === 'header') {
    return null;
  }

  const handleClick = async () => {
    if (hasNativePrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSModal(true);
    } else {
      setShowIOSModal(true);
    }
  };

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          title={t('Pasang Aplikasi UsahaKu', 'Install UsahaKu App')}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] border border-[#15803D]/20 rounded-[10px] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{t('Pasang App', 'Install App')}</span>
        </button>
      )}

      {variant === 'compact' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#E8F8F0] hover:bg-[#D4F3E4] border border-[#15803D]/20 rounded-xl transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>{t('Pasang Aplikasi (HP / Laptop)', 'Install App (Mobile / Desktop)')}</span>
        </button>
      )}

      {variant === 'card' && (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_4px_12px_rgba(21,128,61,0.2)] transition-colors"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>{t('Pasang UsahaKu sebagai Aplikasi', 'Install UsahaKu as an App')}</span>
        </button>
      )}

      {showIOSModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F3D2E]/50 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white border border-[#E6EBE8] rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#182230]">
                    {t('Pasang UsahaKu ke Layar Utama', 'Add UsahaKu to Home Screen')}
                  </h3>
                  <p className="text-[11px] text-[#5D677B]">
                    {t('Akses cepat seperti aplikasi kasir asli', 'Quick access like a native POS app')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                aria-label={t('Tutup panduan instalasi', 'Close install guide')}
                className="p-1.5 text-[#5D677B] hover:text-[#182230] rounded-lg hover:bg-[#F2F4FA]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-[#182230] bg-[#F8FBF9] border border-[#E6EBE8] rounded-xl p-4">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#15803D] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    {t('Ketuk ikon', 'Tap the')}{' '}
                    <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#15803D]" />{' '}
                    <strong>{t('Bagikan (Share)', 'Share')}</strong>{' '}
                    {t('di bar bawah Safari.', 'in Safari’s bottom bar.')}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#15803D] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    {t(
                      'Gulir ke bawah dan pilih Tambahkan ke Layar Utama.',
                      'Scroll down and select Add to Home Screen.'
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#15803D] text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    {t(
                      'Ketuk Tambah di kanan atas untuk memasang UsahaKu.',
                      'Tap Add in the top right to install UsahaKu.'
                    )}
                  </span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2 text-xs text-[#182230] bg-[#F8FBF9] border border-[#E6EBE8] rounded-xl p-4 leading-relaxed">
                <p>
                  {t(
                    'Buka menu browser Anda (ikon titik tiga di pojok kanan atas Chrome/Edge), lalu pilih Install app atau Tambahkan ke Layar Utama.',
                    'Open your browser menu (three dots in the top-right of Chrome/Edge) and select Install app or Add to Home Screen.'
                  )}
                </p>
                <p className="text-[11px] text-[#5D677B]">
                  {t(
                    'Catatan: Pastikan aplikasi dibuka langsung melalui tab browser utama (bukan browser bawaan WhatsApp/Instagram).',
                    'Note: Open the app directly in your main browser tab (not inside WhatsApp/Instagram in-app browsers).'
                  )}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl transition-colors"
            >
              {t('Mengerti', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
