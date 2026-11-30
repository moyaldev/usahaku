import React from 'react';
import { Languages, Moon, Sun } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';

interface ThemeLanguageControlsProps {
  variant?: 'header' | 'auth' | 'card';
}

export const ThemeLanguageControls: React.FC<ThemeLanguageControlsProps> = ({
  variant = 'header',
}) => {
  const { theme, language, setTheme, toggleTheme, setLanguage, toggleLanguage, t } =
    usePreferences();

  if (variant === 'card') {
    return (
      <div className="space-y-4">
        {/* Theme Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <p className="text-xs font-semibold text-[#182230]">
              {t('Tema Tampilan', 'Display Theme')}
            </p>
            <p className="text-[11px] text-[#5D677B]">
              {t('Pilih mode terang atau gelap sesuai kenyamanan mata.', 'Choose light or dark mode.')}
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F4F8F5] border border-[#DCE5DF] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                theme === 'light'
                  ? 'bg-white text-[#15803D] shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{t('Terang', 'Light')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                theme === 'dark'
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{t('Gelap', 'Dark')}</span>
            </button>
          </div>
        </div>

        {/* Language Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[#E6EBE8]">
          <div>
            <p className="text-xs font-semibold text-[#182230]">
              {t('Bahasa Antarmuka', 'Interface Language')}
            </p>
            <p className="text-[11px] text-[#5D677B]">
              {t('Alihkan bahasa menu dan tampilan aplikasi.', 'Switch app menus and interface language.')}
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-[#F4F8F5] border border-[#DCE5DF] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setLanguage('id')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                language === 'id'
                  ? 'bg-white text-[#15803D] shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
              }`}
            >
              Indonesia (ID)
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                language === 'en'
                  ? 'bg-[#15803D] text-white shadow-xs'
                  : 'text-[#5D677B] hover:text-[#182230]'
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
            ? 'bg-white border-[#DCE5DF] text-[#182230] hover:bg-[#F4F8F5]'
            : 'bg-[#F7F8FC] border-[#E8EBF2] text-[#182230] hover:bg-[#E8F8F0] hover:border-[#15803D]/30'
        }`}
      >
        <Languages className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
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
            ? 'bg-white border-[#DCE5DF] text-[#182230] hover:bg-[#F4F8F5]'
            : 'bg-[#F7F8FC] border-[#E8EBF2] text-[#5D677B] hover:text-[#182230] hover:bg-[#E8F8F0] hover:border-[#15803D]/30'
        }`}
      >
        {theme === 'dark' ? (
          <Sun className="w-4 h-4 text-[#FBBF24]" />
        ) : (
          <Moon className="w-4 h-4 text-[#5D677B]" />
        )}
      </button>
    </div>
  );
};
