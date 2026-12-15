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
    <div className="min-h-screen lg:h-dvh lg:overflow-hidden bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[45%] xl:w-[46%] lg:h-full bg-[#0F1711] text-white p-6 sm:p-8 lg:px-9 lg:py-7 xl:px-12 xl:py-9 flex flex-col justify-between gap-6 lg:gap-4 relative overflow-hidden">
        <div className="flex items-center gap-3 shrink-0 relative z-10">
          <span className="w-10 h-10 rounded-[13px] bg-[#F5C438] text-[#0F1711] flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(245,196,56,0.28)]">
            <Store className="w-5 h-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-white">
            UsahaKu
          </span>
        </div>

        <div className="space-y-2.5 max-w-md relative z-10">
          <h1 className="text-2xl lg:text-[26px] xl:text-3xl font-bold tracking-tight leading-snug text-white [text-wrap:balance]">
            {t(
              'Kelola usaha lebih rapi dan aman.',
              'Manage your business cleanly and securely.'
            )}
          </h1>
          <p className="text-xs xl:text-sm text-white/65">
            {t(
              'Masuk dengan ID Registrasi dan password pribadi Anda.',
              'Sign in with your Registration ID and personal password.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 max-w-md shrink-0 relative z-10">
          <div className="flex items-center gap-3 p-3 rounded-[14px] bg-[#17221A] border border-[#243228]">
            <KeyRound className="w-4 h-4 text-[#22C55E] shrink-0" />
            <p className="text-xs font-medium text-white/90">
              {t('1 ID Registrasi = 1 Password Pribadi', '1 Registration ID = 1 Personal Password')}
            </p>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-[14px] bg-[#17221A] border border-[#243228]">
            <Cloud className="w-4 h-4 text-[#22C55E] shrink-0" />
            <p className="text-xs font-medium text-white/90">
              {t('Sinkronisasi Cloud Otomatis', 'Automatic Cloud Sync')}
            </p>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-[14px] bg-[#17221A] border border-[#243228]">
            <Smartphone className="w-4 h-4 text-[#22C55E] shrink-0" />
            <p className="text-xs font-medium text-white/90">
              {t('Data Terisolasi per Akun', 'Isolated Workspace per Account')}
            </p>
          </div>
        </div>
      </div>

      {/* Right Sign-In Card */}
      <div className="flex-1 lg:h-full lg:overflow-y-auto flex flex-col items-center justify-center p-5 pb-20 sm:p-8 sm:pb-20 lg:px-8 lg:py-4 xl:py-6 relative">
        <div className="w-full max-w-[432px] my-auto">
          <div className="flex justify-end mb-2">
            <ThemeLanguageControls variant="auth" />
          </div>

          <div className="w-full bg-white border border-[#E9ECEF] rounded-[22px] p-5 sm:p-6 lg:px-7 lg:py-5 xl:py-6 shadow-[0_12px_36px_rgba(15,23,17,0.06)] space-y-3 xl:space-y-3.5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#16A34A]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{t('Akses Terproteksi', 'Protected Access')}</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#111827]">
                {isSetupMode
                  ? t('Aktivasi Admin', 'Admin Setup')
                  : isRegisterMode
                  ? t('Buat Password', 'Create Password')
                  : t('Masuk ke UsahaKu', 'Sign in to UsahaKu')}
              </h2>
              <p className="text-xs text-[#6B7280] leading-snug">
                {isSetupMode
                  ? t(
                      `Buat password Admin (${authStatus.adminIdHint}).`,
                      `Set Admin password (${authStatus.adminIdHint}).`
                    )
                  : isRegisterMode
                  ? t(
                      'Masukkan ID Registrasi & buat password baru.',
                      'Enter Registration ID & set a new password.'
                    )
                  : t(
                      'Masukkan ID Registrasi & password Anda.',
                      'Enter your Registration ID & password.'
                    )}
              </p>
            </div>

            {/* Mode Tabs */}
            <div
              role="tablist"
              aria-label={t('Mode autentikasi', 'Authentication mode')}
              className={`grid gap-1.5 p-1 rounded-[12px] bg-[#F1F3F5] border border-[#E9ECEF] ${
                !authStatus.adminConfigured ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-xs border border-[#E9ECEF]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {t('Masuk', 'Sign In')}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'register'
                    ? 'bg-white text-[#111827] shadow-xs border border-[#E9ECEF]'
                    : 'text-[#6B7280] hover:text-[#111827]'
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
                  className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'admin_setup'
                      ? 'bg-white text-[#111827] shadow-xs border border-[#E9ECEF]'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {t('Setup Admin', 'Admin Setup')}
                </button>
              )}
            </div>

            {errorMessage && (
              <div className="p-3 rounded-[10px] bg-[#FDECEC] border border-[#F8CACA] text-xs text-[#B91C1C] leading-snug">
                {errorMessage}
              </div>
            )}

            {mode === 'login' && recentLogins.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#6B7280]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>{t('Riwayat Login Terdeteksi', 'Detected Login History')}</span>
                  </span>
                  <span className="font-normal">
                    {t('Ketuk untuk mengisi ID', 'Tap to fill ID')}
                  </span>
                </div>
                <div className="space-y-1.5 lg:max-h-[96px] lg:overflow-y-auto">
                  {recentLogins.map((entry) => {
                    const isSelected =
                      normalizeRegistrationId(registrationId) === entry.registrationId;
                    return (
                      <div
                        key={entry.registrationId}
                        className={`flex items-center justify-between gap-2 rounded-[10px] border px-2.5 py-1.5 transition-colors ${
                          isSelected
                            ? 'bg-[#DCFCE7] border-[#16A34A]/50'
                            : 'bg-[#F8F9FA] border-[#E9ECEF] hover:border-[#16A34A]/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectRecentLogin(entry.registrationId)}
                          className="flex-1 min-w-0 text-left flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111827] truncate">
                              {entry.displayName}
                            </p>
                            <p className="text-[11px] font-mono text-[#15803D] truncate">
                              {entry.registrationId}
                            </p>
                          </div>
                          {entry.lastLoginAt && (
                            <span className="text-[11px] text-[#6B7280] shrink-0">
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
                          className="p-1 text-[#6B7280] hover:text-[#DC2626] rounded-md shrink-0"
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
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <div>
                <label
                  htmlFor="reg-id-input"
                  className="block text-xs font-semibold text-[#111827] mb-1"
                >
                  {t('ID Registrasi', 'Registration ID')}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className={`w-full pl-10 pr-3.5 py-2 text-sm font-mono uppercase border border-[#E9ECEF] rounded-[11px] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] min-h-[42px] ${
                      isSetupMode ? 'bg-[#F1F3F5] text-[#6B7280]' : 'bg-white text-[#111827]'
                    }`}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="reg-password-input"
                    className="block text-xs font-semibold text-[#111827]"
                  >
                    {isSetupMode
                      ? t('Buat Password Admin', 'Create Admin Password')
                      : isRegisterMode
                      ? t('Buat Password Pribadi (Min. 8 Karakter)', 'Create Personal Password (Min. 8 Chars)')
                      : t('Password', 'Password')}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp((prev) => !prev)}
                      aria-expanded={showForgotHelp}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] hover:underline whitespace-nowrap shrink-0"
                    >
                      <HelpCircle className="w-3 h-3" />
                      <span>{t('Lupa password?', 'Forgot password?')}</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    className="w-full pl-10 pr-11 py-2 text-sm border border-[#E9ECEF] rounded-[11px] bg-white text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A] min-h-[42px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? t('Sembunyikan password', 'Hide password')
                        : t('Lihat password', 'Show password')
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7280] hover:text-[#111827] rounded-lg"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'login' && showForgotHelp && (
                <div className="p-3 rounded-[10px] bg-[#F8F9FA] border border-[#E9ECEF] text-xs text-[#6B7280] space-y-1 leading-snug">
                  <p className="font-bold text-[#111827]">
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
                  className="mt-0.5 w-4 h-4 rounded border-[#E9ECEF] text-[#16A34A] accent-[#16A34A] focus:ring-[#22C55E]"
                />
                <span className="text-xs text-[#111827] leading-snug">
                  <span className="font-semibold block">
                    {t('Ingat login di perangkat ini', 'Remember login on this device')}
                  </span>
                  <span className="text-[11px] text-[#6B7280] block">
                    {t(
                      'Otomatis masuk kembali saat aplikasi dibuka tanpa mengetik ulang.',
                      'Automatically sign back in when opening the app without retyping credentials.'
                    )}
                  </span>
                </span>
              </label>

              <button
                type="submit"
                disabled={isLoading || (!isSetupMode && !registrationId.trim()) || !password}
                className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors shadow-[0_6px_16px_rgba(17,24,39,0.18)] disabled:opacity-60 disabled:cursor-not-allowed min-h-[44px]"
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

            <div className="pt-2.5 border-t border-[#E9ECEF] space-y-1.5 text-[11px] text-[#6B7280]">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
                <span>
                  {isRegisterMode
                    ? t(
                        'Password Anda hanya perlu dibuat satu kali saat mengaktifkan ID Registrasi baru.',
                        'Your password only needs to be created once when activating a new Registration ID.'
                      )
                    : t(
                        'Baru menerima ID Registrasi dari 081997525144? Pilih tab "Buat Password" di atas untuk mengaktifkan akun.',
                        'Just received a Registration ID from 081997525144? Switch to "New Password" above to activate.'
                      )}
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A36A] shrink-0 mt-0.5" />
                <span>
                  {t(
                    'Ekspor backup JSON (portabel antar akun) & ekspor laporan XLSX tersedia di dalam aplikasi.',
                    'JSON backup export (portable across accounts) & XLSX report export are built in.'
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </div>
      </div>

      <LoginSupportWidget />
    </div>
  );
};
