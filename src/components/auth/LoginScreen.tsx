import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  Smartphone,
  Store,
  UserPlus,
  X,
} from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import { AuthPublicStatus, RememberedLoginEntry } from '../../types/business';
import { normalizeRegistrationId } from '../../utils/licenseUtils';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeLanguageControls } from '../ui/ThemeLanguageControls';
import { LoginSupportWidget } from '../support/LoginSupportWidget';

type LoginMode = 'login' | 'register' | 'admin_setup';

interface LoginScreenProps {
  authStatus: AuthPublicStatus;
  recentLogins: RememberedLoginEntry[];
  onRemoveRecentLogin: (registrationId: string) => void;
  onLogin: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; message?: string }>;
  onRegister: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; message?: string }>;
  onAdminSetup: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<{ ok: boolean; message?: string }>;
  onClearError: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  authStatus,
  recentLogins,
  onRemoveRecentLogin,
  onLogin,
  onRegister,
  onAdminSetup,
  onClearError,
  isLoading,
  errorMessage,
}) => {
  const { t, language } = usePreferences();
  const [mode, setMode] = useState<LoginMode>('login');
  const [registrationId, setRegistrationId] = useState(() => recentLogins[0]?.registrationId || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (mode === 'admin_setup' && authStatus.adminConfigured) {
      setMode('login');
      setRegistrationId(recentLogins[0]?.registrationId || '');
    }
  }, [authStatus.adminConfigured, mode, recentLogins]);

  const switchMode = (nextMode: LoginMode) => {
    setMode(nextMode);
    setPassword('');
    onClearError();
    if (nextMode === 'admin_setup') {
      setRegistrationId(authStatus.adminIdHint || 'ADMIN');
    } else if (registrationId === (authStatus.adminIdHint || 'ADMIN') && nextMode === 'register') {
      setRegistrationId('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') {
      await onLogin(registrationId, password, rememberMe);
    } else if (mode === 'register') {
      await onRegister(registrationId, password, rememberMe);
    } else {
      await onAdminSetup(registrationId || authStatus.adminIdHint || 'ADMIN', password, rememberMe);
    }
  };

  const handleSelectRecentLogin = (id: string) => {
    setRegistrationId(id);
    onClearError();
    window.setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 30);
  };

  const formatLastLogin = (iso: string) => {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString(language === 'en' ? 'en-US' : 'id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const isSetupMode = mode === 'admin_setup' && !authStatus.adminConfigured;
  const isRegisterMode = mode === 'register';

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
                'Catatan usaha tersimpan aman dengan Nomor Registrasi pribadi Anda.',
                'Your business records kept private with your personal Registration ID.'
              )}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              {t(
                'Masuk menggunakan Nomor Registrasi dari 081997525144 dan password yang Anda buat sendiri. Tanpa login pihak ketiga, tanpa data pribadi yang terbuka.',
                'Sign in using your Registration ID from 081997525144 and your own password. Zero third-party popups and zero exposed credentials.'
              )}
            </p>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-3.5 max-w-md">
          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <KeyRound className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('1 Nomor Registrasi = 1 Password Pribadi', '1 Registration ID = 1 Personal Password')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Pelanggan menerima ID Registrasi dari 081997525144 lalu membuat password sendiri saat aktivasi pertama.',
                  'Customers receive a Registration ID from 081997525144 and create their own password on first activation.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <Cloud className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('Tersimpan Otomatis di Cloud', 'Automatically Saved to Cloud')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Riwayat penjualan, stok produk, dan keuangan tersimpan aman serta dapat dibuka dari perangkat mana saja.',
                  'Sales history, inventory, and cashflow stay safely synced across any of your devices.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-[14px] bg-white/10 border border-white/15 backdrop-blur-xs">
            <Smartphone className="w-5 h-5 text-[#DDF7EC] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-white">
                {t('Privasi & Keamanan Server-Side', 'Server-Side Privacy & Isolation')}
              </p>
              <p className="text-xs text-white/75 mt-0.5">
                {t(
                  'Setiap ID Registrasi hanya dapat membuka ruang kerja dan data usahanya sendiri.',
                  'Each Registration ID can strictly access only its own isolated business workspace.'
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

        <div className="w-full max-w-md bg-white border border-[#E8EBF2] rounded-[18px] p-7 sm:p-9 shadow-[0_8px_28px_rgba(15,61,46,0.08)] space-y-5">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-[#E8F8F0] text-[#15803D] text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('Manajemen UMKM · Akses Terproteksi', 'MSME Management · Protected Access')}</span>
            </span>
            <h2 className="text-xl font-bold text-[#182230] pt-1">
              {isSetupMode
                ? t('Aktivasi Admin Pertama Kali', 'First-Time Admin Setup')
                : isRegisterMode
                ? t('Buat Password Baru', 'Create Your Password')
                : t('Masuk ke UsahaKu', 'Sign in to UsahaKu')}
            </h2>
            <p className="text-sm text-[#5D677B]">
              {isSetupMode
                ? t(
                    `Buat password untuk akun Admin (${authStatus.adminIdHint}) agar Anda dapat menerbitkan ID Registrasi pelanggan.`,
                    `Create a password for Admin (${authStatus.adminIdHint}) so you can issue customer Registration IDs.`
                  )
                : isRegisterMode
                ? t(
                    'Masukkan ID Registrasi yang diberikan 081997525144, lalu tentukan password pribadi Anda.',
                    'Enter the Registration ID provided by 081997525144, then set your personal password.'
                  )
                : t(
                    'Masukkan ID Registrasi dan password Anda untuk membuka catatan usaha.',
                    'Enter your Registration ID and password to access your business workspace.'
                  )}
            </p>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label={t('Mode autentikasi', 'Authentication mode')}
            className={`grid gap-1.5 p-1 rounded-[12px] bg-[#F2F4FA] border border-[#E8EBF2] ${
              !authStatus.adminConfigured ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`px-3 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[#15803D] shadow-xs border border-[#DCE5DF]'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              {t('Masuk', 'Sign In')}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => switchMode('register')}
              className={`px-3 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-[#15803D] shadow-xs border border-[#DCE5DF]'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              {t('Buat Password', 'New Password')}
            </button>

            {!authStatus.adminConfigured && (
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'admin_setup'}
                onClick={() => switchMode('admin_setup')}
                className={`px-3 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
                  mode === 'admin_setup'
                    ? 'bg-white text-[#15803D] shadow-xs border border-[#DCE5DF]'
                    : 'text-[#5D677B] hover:text-[#182230]'
                }`}
              >
                {t('Setup Admin', 'Admin Setup')}
              </button>
            )}
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-[12px] bg-[#FDECEC] border border-[#F8CACA] text-xs text-[#B91C1C] leading-relaxed">
              {errorMessage}
            </div>
          )}

          {mode === 'login' && recentLogins.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#5D677B]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>{t('Riwayat Login Terdeteksi', 'Detected Login History')}</span>
                </span>
                <span className="text-[11px] font-normal">
                  {t('Ketuk untuk mengisi ID', 'Tap to fill ID')}
                </span>
              </div>
              <div className="space-y-1.5">
                {recentLogins.map((entry) => {
                  const isSelected =
                    normalizeRegistrationId(registrationId) === entry.registrationId;
                  return (
                    <div
                      key={entry.registrationId}
                      className={`flex items-center justify-between gap-2 rounded-[12px] border px-3 py-2 transition-colors ${
                        isSelected
                          ? 'bg-[#E8F8F0] border-[#15803D]/50'
                          : 'bg-[#F8FBF9] border-[#DCE5DF] hover:border-[#15803D]/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectRecentLogin(entry.registrationId)}
                        className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#182230] truncate">
                            {entry.displayName}
                          </p>
                          <p className="text-[11px] font-mono text-[#15803D] truncate">
                            {entry.registrationId}
                          </p>
                        </div>
                        {entry.lastLoginAt && (
                          <span className="text-[11px] text-[#5D677B] shrink-0">
                            {formatLastLogin(entry.lastLoginAt)}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecentLogin(entry.registrationId)}
                        aria-label={t(
                          `Hapus riwayat ${entry.registrationId}`,
                          `Remove ${entry.registrationId} from history`
                        )}
                        className="p-1 text-[#5D677B] hover:text-[#DC2626] rounded-md shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2-Box Registration ID + Password Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="reg-id-input"
                className="block text-xs font-semibold text-[#182230] mb-1.5"
              >
                {t('ID Registrasi', 'Registration ID')}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#5D677B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reg-id-input"
                  type="text"
                  required
                  readOnly={isSetupMode}
                  autoComplete="username"
                  maxLength={64}
                  value={isSetupMode ? authStatus.adminIdHint || 'ADMIN' : registrationId}
                  onChange={(e) => {
                    if (isSetupMode) return;
                    setRegistrationId(normalizeRegistrationId(e.target.value));
                  }}
                  placeholder={
                    isRegisterMode
                      ? 'REG-XXXX-XXXX-XXXX'
                      : t('Contoh: REG-XXXX-XXXX-XXXX', 'E.g.: REG-XXXX-XXXX-XXXX')
                  }
                  className={`w-full pl-10 pr-3.5 py-2.5 text-sm font-mono uppercase border border-[#DCE5DF] rounded-[12px] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] min-h-[46px] ${
                    isSetupMode ? 'bg-[#F4F8F5] text-[#5D677B]' : 'bg-white text-[#182230]'
                  }`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-password-input"
                className="block text-xs font-semibold text-[#182230] mb-1.5"
              >
                {isSetupMode
                  ? t('Buat Password Admin', 'Create Admin Password')
                  : isRegisterMode
                  ? t('Buat Password Pribadi (Min. 8 Karakter)', 'Create Personal Password (Min. 8 Chars)')
                  : t('Password', 'Password')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5D677B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={passwordInputRef}
                  id="reg-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  maxLength={128}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === 'login'
                      ? t('Masukkan password Anda', 'Enter your password')
                      : t('Minimal 8 karakter', 'Minimum 8 characters')
                  }
                  className="w-full pl-10 pr-11 py-2.5 text-sm border border-[#DCE5DF] rounded-[12px] bg-white text-[#182230] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] min-h-[46px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? t('Sembunyikan password', 'Hide password')
                      : t('Lihat password', 'Show password')
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5D677B] hover:text-[#182230] rounded-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'login' && (
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowForgotHelp((prev) => !prev)}
                    aria-expanded={showForgotHelp}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{t('Lupa password?', 'Forgot password?')}</span>
                  </button>
                </div>
              )}
            </div>

            {mode === 'login' && showForgotHelp && (
              <div className="p-3.5 rounded-[12px] bg-[#F8FBF9] border border-[#DCE5DF] text-xs text-[#5D677B] space-y-2 leading-relaxed">
                <p className="font-bold text-[#182230]">
                  {t('Panduan Pemulihan Password:', 'Password Recovery Guide:')}
                </p>
                <p>
                  {t(
                    'Hubungi 081997525144 untuk meminta Reset Password pada nomor registrasi Anda. Setelah direset, buka tab "Buat Password" dan masukkan ID Registrasi Anda yang sama untuk menentukan password baru — seluruh data usaha lama Anda tetap aman dan otomatis terhubung.',
                    'Contact 081997525144 to request a password reset for your Registration ID. Once reset, open the "New Password" tab and enter your exact same Registration ID to set a new password — all your existing business data stays safe and automatically linked.'
                  )}
                </p>
              </div>
            )}

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#DCE5DF] text-[#15803D] accent-[#15803D] focus:ring-[#15803D]"
              />
              <span className="text-xs text-[#182230] leading-snug">
                <span className="font-semibold block">
                  {t('Ingat login di perangkat ini', 'Remember login on this device')}
                </span>
                <span className="text-[11px] text-[#5D677B] block mt-0.5">
                  {t(
                    'Otomatis masuk kembali saat aplikasi dibuka tanpa mengetik ulang ID & password.',
                    'Automatically sign back in when opening the app without retyping your credentials.'
                  )}
                </span>
              </span>
            </label>

            <button
              type="submit"
              disabled={isLoading || (!isSetupMode && !registrationId.trim()) || !password}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-[12px] transition-colors shadow-[0_6px_16px_rgba(21,128,61,0.22)] disabled:opacity-60 disabled:cursor-not-allowed min-h-[48px]"
            >
              {isSetupMode ? (
                <ShieldCheck className="w-4 h-4 shrink-0" />
              ) : isRegisterMode ? (
                <UserPlus className="w-4 h-4 shrink-0" />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isLoading
                  ? t('Memproses...', 'Processing...')
                  : isSetupMode
                  ? t('Aktifkan Akun Admin', 'Activate Admin Account')
                  : isRegisterMode
                  ? t('Simpan Password & Aktifkan Akun', 'Save Password & Activate Account')
                  : t('Masuk ke UsahaKu', 'Sign In to UsahaKu')}
              </span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#E8EBF2] space-y-2 text-xs text-[#5D677B]">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
              <span>
                {isRegisterMode
                  ? t(
                      'Password Anda hanya perlu dibuat satu kali saat mengaktifkan ID Registrasi baru.',
                      'Your password only needs to be created once when activating a new Registration ID.'
                    )
                  : t(
                      'Baru menerima ID Registrasi dari 081997525144? Pilih tab "Buat Password" di atas untuk mengaktifkan akun Anda.',
                      'Just received a Registration ID from 081997525144? Switch to the "New Password" tab above to activate.'
                    )}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
              <span>
                {t(
                  'Ekspor backup JSON (dapat dipindah ke akun lain) & ekspor laporan XLSX tersedia di dalam aplikasi.',
                  'JSON backup export (portable across accounts) & XLSX report export are built in.'
                )}
              </span>
            </div>
          </div>

          <div className="pt-1 flex justify-center">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </div>

      <LoginSupportWidget />
    </div>
  );
};
