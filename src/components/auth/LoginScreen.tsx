import React from 'react';
import { Cloud, CheckCircle2, ShieldCheck, Smartphone, Store } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeLanguageControls } from '../ui/ThemeLanguageControls';

interface LoginScreenProps {
  onLogin: () => Promise<void>;
  isLoading: boolean;
  errorMessage: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  isLoading,
  errorMessage,
}) => {
  const { t } = usePreferences();

  return (
    <div className="min-h-screen bg-[#F7F8FC] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-gradient-to-br from-[#0F3D2E] via-[#14532D] to-[#15803D] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-[12px] bg-white/15 backdrop-blur-xs border border-white/20 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </span>
            <div>
              <span className="block text-xl font-bold tracking-tight text-white leading-none">
                UsahaKu
              </span>
              <span className="block text-xs text-white/75 mt-1">
                {t('Kelola Usaha Lebih Mudah', 'Manage Your Business Easier')}
              </span>
            </div>
          </div>

          <div className="mt-12 space-y-4 max-w-md">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-white">
              {t(
                'Catatan usaha tersimpan aman dan bisa dibuka dari mana saja.',
                'Your business records saved safely and accessible from anywhere.'
              )}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              {t(
                'Masuk dengan akun Google untuk menyinkronkan penjualan, stok produk, piutang pelanggan, dan arus kas secara otomatis ke cloud.',
                'Sign in with Google to automatically sync sales, product inventory, customer receivables, and cashflow to the cloud.'
              )}
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-3.5 max-w-md">
          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <Cloud className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('Tersimpan Otomatis di Cloud', 'Automatically Saved to Cloud')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Riwayat transaksi dan stok tidak hilang saat browser dibersihkan atau berganti perangkat.',
                  'Transaction history and inventory stay safe even when clearing browser data or switching devices.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <Smartphone className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('Akses Multi-Perangkat Real-Time', 'Real-Time Multi-Device Access')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Buka pencatatan usaha yang sama dari laptop toko, tablet kasir, maupun ponsel Anda.',
                  'Open the same business workspace from your store laptop, POS tablet, or phone.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <ShieldCheck className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('Data Terpisah Per Akun', 'Isolated Data Per Account')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Setiap akun Google hanya dapat mengakses catatan usaha miliknya sendiri.',
                  'Each Google account can only access its own private business records.'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 relative">
        <div className="w-full max-w-md flex justify-end mb-3">
          <ThemeLanguageControls variant="auth" />
        </div>

        <div className="w-full max-w-md bg-white border border-[#E8EBF2] rounded-[18px] p-7 sm:p-9 shadow-[0_8px_28px_rgba(15,61,46,0.08)] space-y-6">
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-2.5 py-1 rounded-[8px] bg-[#E8F8F0] text-[#15803D] text-xs font-semibold">
              {t('Manajemen UMKM · Cloud Sync', 'MSME Management · Cloud Sync')}
            </span>
            <h2 className="text-xl font-bold text-[#182230] pt-1">
              {t('Masuk ke UsahaKu', 'Sign in to UsahaKu')}
            </h2>
            <p className="text-sm text-[#5D677B]">
              {t(
                'Gunakan akun Google Anda untuk mulai mencatat atau melanjutkan riwayat usaha Anda.',
                'Use your Google account to start recording or continue managing your business.'
              )}
            </p>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-[12px] bg-[#FDECEC] border border-[#F8CACA] text-xs text-[#B91C1C] leading-relaxed">
              {errorMessage}
            </div>
          )}

          <button
            type="button"
            onClick={onLogin}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-[#182230] bg-white border border-[#E8EBF2] hover:border-[#15803D]/50 hover:bg-[#F7F8FC] rounded-[12px] transition-colors shadow-xs disabled:opacity-60 disabled:cursor-not-allowed min-h-[48px]"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>
              {isLoading
                ? t('Menghubungkan ke Google...', 'Connecting to Google...')
                : t('Masuk dengan Google', 'Sign in with Google')}
            </span>
          </button>

          <div className="pt-4 border-t border-[#E8EBF2] space-y-2 text-xs text-[#5D677B]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
              <span>
                {t(
                  'Ekspor backup JSON (dapat diimpor ke akun lain) & ekspor laporan XLSX',
                  'JSON backup export (importable to other accounts) & XLSX report export'
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
              <span>
                {t(
                  'Dilindungi sistem lisensi eksklusif per akun Google pembeli',
                  'Protected by exclusive licensing per buyer Google account'
                )}
              </span>
            </div>
          </div>

          <div className="pt-1 flex justify-center">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </div>
    </div>
  );
};
