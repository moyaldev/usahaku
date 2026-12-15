import React from 'react';
import { Languages, Moon, Sun } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ThemeLanguageControlsProps {
  variant?: 'header' | 'auth' | 'card' | 'profile';
}

export const ThemeLanguageControls: React.FC<ThemeLanguageControlsProps> = ({
  variant = 'header',
}) => {
  const { theme, language, setTheme, toggleTheme, setLanguage, toggleLanguage, t } =
    usePreferences();

  if (variant === 'profile') {
    return (
      <div className="p-2.5 rounded-[12px] bg-[#F8F9FA] border border-[#E9ECEF] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280]">
            <Languages className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            <span>{t('Bahasa', 'Language')}</span>
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E9ECEF]">
            <button
              type="button"
              onClick={() => setLanguage('id')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                language === 'id'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                language === 'en'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E9ECEF] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280]">
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            )}
            <span>{t('Tema', 'Theme')}</span>
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-white border border-[#E9ECEF]">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                theme === 'light'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Sun className="w-3 h-3 shrink-0" />
              <span>{t('Terang', 'Light')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                theme === 'dark'
                  ? 'bg-[#111827] text-white'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Moon className="w-3 h-3 shrink-0" />
              <span>{t('Gelap', 'Dark')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className="space-y-4">
        {/* Theme Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              {t('Tema Tampilan', 'Display Theme')}
            </p>
            <p className="text-[11px] text-[#6B7280]">
              {t('Pilih mode terang atau gelap sesuai kenyamanan mata.', 'Choose light or dark mode.')}
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-[12px] bg-[#F1F3F5] border border-[#E9ECEF] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
                theme === 'light'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{t('Terang', 'Light')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
                theme === 'dark'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{t('Gelap', 'Dark')}</span>
            </button>
          </div>
        </div>

        {/* Language Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[#E9ECEF]">
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              {t('Bahasa Antarmuka', 'Interface Language')}
            </p>
            <p className="text-[11px] text-[#6B7280]">
              {t('Alihkan bahasa menu dan tampilan aplikasi.', 'Switch app menus and interface language.')}
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-[12px] bg-[#F1F3F5] border border-[#E9ECEF] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setLanguage('id')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
                language === 'id'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Indonesia (ID)
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
                language === 'en'
                  ? 'bg-[#111827] text-white shadow-xs'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {/* Language Switcher */}
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={t('Alihkan bahasa ke Inggris', 'Switch language to Indonesian')}
        title={t('Alih Bahasa (Indonesia / English)', 'Switch Language (ID / EN)')}
        className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-[10px] border transition-colors min-h-[38px] ${
          variant === 'auth'
            ? 'bg-white border-[#E9ECEF] text-[#111827] hover:bg-[#F1F3F5]'
            : 'bg-[#F8F9FA] border-[#E9ECEF] text-[#111827] hover:bg-[#DCFCE7] hover:border-[#16A34A]/30'
        }`}
      >
        <Languages className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
        <span className="font-mono tracking-wide uppercase">{language === 'id' ? 'ID' : 'EN'}</span>
      </button>

      {/* Dark / Light Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={
          theme === 'dark'
            ? t('Ubah ke mode terang', 'Switch to light mode')
            : t('Ubah ke mode gelap', 'Switch to dark mode')
        }
        title={
          theme === 'dark'
            ? t('Mode Gelap aktif — klik untuk mode terang', 'Dark mode on — click for light mode')
            : t('Mode Terang aktif — klik untuk mode gelap', 'Light mode on — click for dark mode')
        }
        className={`inline-flex items-center justify-center p-2 rounded-[10px] border transition-colors min-w-[38px] min-h-[38px] ${
          variant === 'auth'
            ? 'bg-white border-[#E9ECEF] text-[#111827] hover:bg-[#F1F3F5]'
            : 'bg-[#F8F9FA] border-[#E9ECEF] text-[#6B7280] hover:text-[#111827] hover:bg-[#DCFCE7] hover:border-[#16A34A]/30'
        }`}
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4 text-[#FBBF24]" />
        ) : (
          <Moon className="w-4 h-4 text-[#6B7280]" />
        )}
      </button>
    </div>
  );
};
