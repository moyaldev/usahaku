import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  LogOut,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { usePreferences } from '../../context/PreferencesContext';
import { normalizeLicenseCode } from '../../utils/licenseUtils';
import { PWAInstallButton } from '../ui/PWAInstallButton';
import { ThemeLanguageControls } from '../ui/ThemeLanguageControls';
import { sanitizeSafeUrl } from '../../utils/security';

export const LicenseGateScreen: React.FC = () => {
  const { user, accessGrant, activateLicenseCode, logout, notify } = useStore();
  const { t } = usePreferences();
  const [codeInput, setCodeInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const isRevoked = accessGrant?.status === 'revoked';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = normalizeLicenseCode(codeInput);
    if (cleaned.length < 6) {
      setErrorMsg('Masukkan kode lisensi yang valid (contoh: USK-XXXX-XXXX-XXXX).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await activateLicenseCode(cleaned);
      if (!res.ok) {
        setErrorMsg(res.message || 'Kode lisensi tidak valid.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyEmail = async () => {
    if (!user?.email) return;
    try {
      await navigator.clipboard.writeText(user.email);
      setCopiedEmail(true);
      notify('info', 'Email disalin', user.email);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FC] flex flex-col lg:flex-row">
      {/* Left Brand & Guide Panel */}
      <div className="lg:w-[44%] bg-gradient-to-br from-[#0F3D2E] via-[#14532D] to-[#15803D] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-[12px] bg-white/15 border border-white/20 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </span>
            <div>
              <span className="block text-xl font-bold tracking-tight text-white leading-none">
                UsahaKu
              </span>
              <span className="block text-xs text-white/75 mt-1">
                {t('Akses Eksklusif Pembeli Resmi', 'Exclusive Official Buyer Access')}
              </span>
            </div>
          </div>

          <div className="mt-10 space-y-3 max-w-md">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/15 border border-white/20 text-xs font-semibold text-[#DDF7EC]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('Lisensi 1 Kode = 1 Akun Google', 'License 1 Code = 1 Google Account')}</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug text-white">
              {t(
                'Aktifkan lisensi Anda untuk mulai mencatat usaha.',
                'Activate your license to start managing your business.'
              )}
            </h1>
            <p className="text-sm text-white/80 leading-relaxed">
              {t(
                'Setiap kode lisensi dari Lynk.id terikat secara eksklusif ke satu akun Google agar tidak bisa disalahgunakan atau disebarluaskan.',
                'Each Lynk.id license key is exclusively bound to one Google account to prevent unauthorized sharing.'
              )}
            </p>
          </div>
        </div>

        <div className="mt-8 space-y-3 max-w-md">
          <div className="p-4 rounded-2xl bg-white/10 border border-white/15 space-y-2.5">
            <p className="text-xs font-bold text-[#DDF7EC] uppercase tracking-wider">
              {t('Cara Aktivasi Pembeli Lynk.id', 'Lynk.id Buyer Activation Steps')}
            </p>
            <ol className="space-y-2 text-xs text-white/85 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-md bg-white/20 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <span>
                  {t(
                    'Buka email / halaman produk digital Anda di Lynk.id dan salin Kode Lisensi (contoh: USK-XXXX-XXXX-XXXX).',
                    'Open your Lynk.id purchase email/digital product page and copy your License Key (e.g., USK-XXXX-XXXX-XXXX).'
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-md bg-white/20 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <span>
                  {t(
                    'Tempelkan kode pada formulir di samping lalu klik Aktifkan Lisensi.',
                    'Paste the code into the form and click Activate License.'
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-md bg-white/20 font-bold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </span>
                <span>
                  {t(
                    'Jika penjual mendaftarkan email Google Anda ke whitelist, cukup masuk ulang atau hubungi penjual dengan menyalin email Anda.',
                    'If the seller whitelisted your Google email, simply sign in again or contact the seller with your email.'
                  )}
                </span>
              </li>
            </ol>
          </div>
        </div>
      </div>

      {/* Right Activation Card */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md flex justify-end mb-3">
          <ThemeLanguageControls variant="auth" />
        </div>
        <div className="w-full max-w-md bg-white border border-[#DCE5DF] rounded-2xl p-7 sm:p-9 shadow-[0_8px_28px_rgba(15,61,46,0.08)] space-y-6">
          {/* Active Google Account */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8FBF9] border border-[#E6EBE8]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#15803D] text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                {sanitizeSafeUrl(user?.photoURL, '') ? (
                  <img
                    src={sanitizeSafeUrl(user?.photoURL, '')}
                    alt={user?.displayName || 'Pengguna'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{(user?.displayName || user?.email || 'U').slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#182230] truncate">
                  {user?.displayName || 'Akun Google'}
                </p>
                <p className="text-[11px] text-[#5D677B] truncate">{user?.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyEmail()}
                title="Salin email akun ini"
                className="p-2 text-[#5D677B] hover:text-[#15803D] hover:bg-[#E8F8F0] rounded-lg transition-colors"
              >
                {copiedEmail ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                title="Ganti akun Google"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#5D677B] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('Ganti', 'Switch')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#E8F8F0] text-[#15803D] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#182230]">
                  {t('Aktivasi Lisensi UsahaKu', 'Activate UsahaKu License')}
                </h2>
                <p className="text-xs text-[#5D677B]">
                  {t(
                    'Masukkan kode lisensi pembelian Anda dari Lynk.id.',
                    'Enter your purchase license key from Lynk.id.'
                  )}
                </p>
              </div>
            </div>
          </div>

          {isRevoked && (
            <div className="p-3.5 rounded-xl bg-[#FEF5E7] border border-[#F5A623]/40 text-xs text-[#92400E] flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
              <span>
                {t(
                  'Akses lisensi sebelumnya pada akun ini sedang dinonaktifkan oleh penjual. Anda dapat memasukkan kode lisensi baru atau menghubungi penjual.',
                  'The previous license on this account has been revoked by the seller. Enter a new license key or contact the seller.'
                )}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] leading-relaxed">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="license-code-input"
                className="block text-xs font-semibold text-[#182230] mb-1.5"
              >
                {t('Kode Lisensi Resmi', 'Official License Key')}
              </label>
              <input
                id="license-code-input"
                type="text"
                maxLength={64}
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="USK-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-3 text-sm font-mono font-semibold tracking-wider uppercase border border-[#DCE5DF] rounded-xl bg-[#F8FBF9] text-[#182230] placeholder:text-[#5D677B]/50 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#15803D]/20 focus:border-[#15803D] transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || codeInput.trim().length < 6}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl shadow-[0_6px_16px_rgba(21,128,61,0.24)] transition-colors disabled:opacity-55 disabled:cursor-not-allowed min-h-[46px]"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {submitting
                  ? t('Memverifikasi Lisensi...', 'Verifying License...')
                  : t('Aktifkan Lisensi Sekarang', 'Activate License Now')}
              </span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#E6EBE8] space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-[#5D677B]">
              <MailCheck className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {t(
                  'Membeli via pendaftaran email di Lynk.id? Pastikan akun Google yang login di atas sama persis dengan email saat checkout.',
                  'Purchased via email registration on Lynk.id? Make sure the Google account signed in above matches your checkout email.'
                )}
              </p>
            </div>
            <div className="flex justify-center pt-1">
              <PWAInstallButton variant="compact" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
