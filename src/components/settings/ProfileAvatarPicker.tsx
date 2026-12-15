import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  ImagePlus,
  Link2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import {
  AVATAR_CHARACTERS,
  AVATAR_THEMES,
  AvatarCharacterId,
  AvatarThemeId,
  buildCharacterAvatar,
  compressImageToAvatarDataUrl,
  getCharacterOption,
  parseCharacterAvatar,
} from '../../utils/avatarCharacters';
import { sanitizeSafeUrl } from '../../utils/security';
import { ProfileAvatar } from '../ui/ProfileAvatar';

type AvatarTab = 'upload' | 'link' | 'character';

interface ProfileAvatarPickerProps {
  currentAvatarUrl: string;
  ownerName: string;
  onChangeAvatar: (nextAvatarUrl: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
  onDone?: () => void;
}

export const ProfileAvatarPicker: React.FC<ProfileAvatarPickerProps> = ({
  currentAvatarUrl,
  ownerName,
  onChangeAvatar,
  onNotify,
  onDone,
}) => {
  const { t } = usePreferences();
  const safeCurrent = sanitizeSafeUrl(currentAvatarUrl, '');
  const parsedChar = parseCharacterAvatar(safeCurrent);

  const [tab, setTab] = useState<AvatarTab>(() => {
    if (parsedChar) return 'character';
    if (/^https:\/\//i.test(safeCurrent)) return 'link';
    return 'upload';
  });

  const [linkInput, setLinkInput] = useState(() =>
    /^https:\/\//i.test(safeCurrent) ? safeCurrent : ''
  );
  const [selectedTheme, setSelectedTheme] = useState<AvatarThemeId>(
    parsedChar?.themeId || 'emerald'
  );
  const [selectedChar, setSelectedChar] = useState<AvatarCharacterId>(
    parsedChar?.charId || 'cat'
  );
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (parsedChar) {
      setSelectedChar(parsedChar.charId);
      setSelectedTheme(parsedChar.themeId);
    } else if (/^https:\/\//i.test(safeCurrent)) {
      setLinkInput(safeCurrent);
    }
  }, [parsedChar, safeCurrent]);

  const handleProcessBlob = async (blob: Blob) => {
    setBusy(true);
    try {
      const compressed = await compressImageToAvatarDataUrl(blob);
      onChangeAvatar(compressed);
      onNotify(
        'success',
        t('Foto profil diperbarui', 'Profile photo updated'),
        t(
          'Foto baru Anda otomatis tersambung ke ikon profil di kanan atas.',
          'Your new photo is synced with the top-right profile icon.'
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t('Gagal memproses gambar.', 'Failed to process image.');
      onNotify('error', t('Gagal Mengunggah Foto', 'Photo Upload Failed'), msg);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleProcessBlob(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleProcessBlob(file);
    }
  };

  const handlePasteEvent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          void handleProcessBlob(blob);
          return;
        }
      }
    }
  };

  const handlePasteFromClipboardButton = async () => {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      onNotify(
        'info',
        t('Gunakan Ctrl+V / Tempel langsung', 'Use Ctrl+V / Paste directly'),
        t(
          'Klik area kotak unggah lalu tekan Ctrl+V (atau Cmd+V) untuk menempel gambar.',
          'Click the upload box and press Ctrl+V (or Cmd+V) to paste an image.'
        )
      );
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imgType = item.types.find((type) => type.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          await handleProcessBlob(blob);
          return;
        }
      }
      onNotify(
        'warning',
        t('Tidak ada gambar di clipboard', 'No image found in clipboard'),
        t('Salin gambar terlebih dahulu, lalu coba tempel lagi.', 'Copy an image first, then paste again.')
      );
    } catch {
      onNotify(
        'info',
        t('Klik kotak unggah lalu tekan Ctrl+V', 'Click the upload box and press Ctrl+V'),
        t(
          'Browser membatasi tombol baca clipboard; tempel langsung dengan Ctrl+V di area unggah.',
          'Browser blocked clipboard read button; paste directly using Ctrl+V in the upload area.'
        )
      );
    }
  };

  const handleApplyLink = async () => {
    const trimmed = linkInput.trim();
    const safeUrl = sanitizeSafeUrl(trimmed, '');
    if (!safeUrl || !/^https:\/\//i.test(safeUrl)) {
      onNotify(
        'error',
        t('Link gambar tidak valid', 'Invalid image link'),
        t(
          'Masukkan URL gambar publik yang valid dan diawali https://.',
          'Enter a valid public image URL starting with https://.'
        )
      );
      return;
    }

    setBusy(true);
    try {
      await new Promise<void>((resolve, reject) => {
        const probe = new Image();
        const timer = window.setTimeout(() => {
          probe.onload = null;
          probe.onerror = null;
          reject(new Error('load_timeout'));
        }, 10_000);
        probe.referrerPolicy = 'no-referrer';
        probe.onload = () => {
          window.clearTimeout(timer);
          resolve();
        };
        probe.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('load_failed'));
        };
        probe.src = safeUrl;
      });
      onChangeAvatar(safeUrl);
      onNotify(
        'success',
        t('Link foto profil disimpan', 'Profile photo link saved'),
        t(
          'Foto dari tautan kini tampil di ikon profil kanan atas.',
          'The linked photo now appears on the top-right profile icon.'
        )
      );
    } catch {
      onNotify(
        'error',
        t('Gambar dari link gagal dimuat', 'Could not load image from link'),
        t(
          'Pastikan tautan https:// mengarah langsung ke file gambar (PNG/JPG/WEBP) dan dapat diakses publik.',
          'Ensure the https:// URL points directly to a publicly accessible image file (PNG/JPG/WEBP).'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSelectCharacter = (charId: AvatarCharacterId, themeId: AvatarThemeId) => {
    setSelectedChar(charId);
    setSelectedTheme(themeId);
    onChangeAvatar(buildCharacterAvatar(charId, themeId));
  };

  const currentTypeLabel = parsedChar
    ? `${t('Karakter', 'Character')}: ${t(
        getCharacterOption(parsedChar.charId).labelId,
        getCharacterOption(parsedChar.charId).labelEn
      )}`
    : safeCurrent.startsWith('data:image/')
    ? t('Foto Unggahan (Tersimpan di Cloud)', 'Uploaded Photo (Cloud Synced)')
    : /^https:\/\//i.test(safeCurrent)
    ? t('Foto dari Link URL', 'Photo from URL Link')
    : t('Belum ada foto (Menampilkan Inisial)', 'No photo set (Showing Initials)');

  return (
    <div className="space-y-4">
      {/* Preview Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-[14px] bg-[#F8F9FA] border border-[#E9ECEF]">
        <div className="flex items-center gap-3.5 min-w-0">
          <ProfileAvatar avatarUrl={safeCurrent} name={ownerName} size="xl" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#111827]">
              {t('Foto Profil Akun', 'Account Profile Photo')}
            </p>
            <p className="text-xs text-[#16A34A] font-semibold mt-0.5 truncate">
              {currentTypeLabel}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              {t(
                'Foto atau karakter yang dipilih langsung terhubung ke ikon profil di kanan atas.',
                'Selected photo or character syncs directly with your top-right profile icon.'
              )}
            </p>
          </div>
        </div>

        {safeCurrent && (
          <button
            type="button"
            onClick={() => {
              onChangeAvatar('');
              setLinkInput('');
              onNotify('info', t('Foto profil dihapus', 'Profile photo removed'));
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#EF4444] bg-white hover:bg-[#FEE2E2] border border-[#FECACA] rounded-[11px] transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('Hapus Foto', 'Remove Photo')}</span>
          </button>
        )}
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label={t('Pilih sumber foto profil', 'Choose profile photo source')}
        className="grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-[#F1F3F5] border border-[#E9ECEF]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'upload'}
          onClick={() => setTab('upload')}
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
            tab === 'upload'
              ? 'bg-[#111827] text-white shadow-xs'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('File / Gambar', 'File / Image')}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'link'}
          onClick={() => setTab('link')}
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
            tab === 'link'
              ? 'bg-[#111827] text-white shadow-xs'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Link2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('Link URL', 'Image Link')}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'character'}
          onClick={() => setTab('character')}
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
            tab === 'character'
              ? 'bg-[#111827] text-white shadow-xs'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{t('Karakter', 'Characters')}</span>
        </button>
      </div>

      {/* Tab 1: Upload File / Drag & Drop / Paste Image */}
      {tab === 'upload' && (
        <div
          tabIndex={0}
          onPaste={handlePasteEvent}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`p-4 rounded-[14px] border-2 border-dashed transition-colors text-center space-y-3 focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 ${
            dragOver
              ? 'border-[#16A34A] bg-[#DCFCE7]/50'
              : 'border-[#E9ECEF] bg-white'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="mx-auto w-10 h-10 rounded-[11px] bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
            <ImagePlus className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#111827]">
              {t(
                'Pilih file, seret gambar ke sini, atau tempel gambar (Ctrl+V)',
                'Choose a file, drop an image here, or paste an image (Ctrl+V)'
              )}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              {t(
                'Mendukung PNG, JPG, WEBP, atau GIF · Otomatis dipotong rapi dan dikompresi.',
                'Supports PNG, JPG, WEBP, or GIF · Automatically cropped & compressed.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{busy ? t('Memproses...', 'Processing...') : t('Pilih File Gambar', 'Choose Image File')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePasteFromClipboardButton()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white hover:bg-[#F1F3F5] border border-[#E9ECEF] rounded-[11px] transition-colors disabled:opacity-50"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#16A34A]" />
              <span>{t('Tempel Gambar', 'Paste Image')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Link URL */}
      {tab === 'link' && (
        <div className="p-4 rounded-[14px] bg-white border border-[#E9ECEF] space-y-3">
          <div>
            <label
              htmlFor="avatar-link-input"
              className="block text-xs font-semibold text-[#111827] mb-1.5"
            >
              {t('Masukkan Link Gambar (URL)', 'Enter Image URL Link')}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="avatar-link-input"
                type="url"
                maxLength={500}
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://contoh.com/logo-usaha.png"
                className="flex-1 px-3.5 py-2 text-xs border border-[#E9ECEF] rounded-[11px] bg-white focus:outline-none focus:ring-2 focus:ring-[#22C55E]/20 focus:border-[#16A34A]"
              />
              <button
                type="button"
                disabled={busy || !linkInput.trim()}
                onClick={() => void handleApplyLink()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors disabled:opacity-50 shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{busy ? t('Memeriksa...', 'Checking...') : t('Gunakan Link', 'Use Link')}</span>
              </button>
            </div>
          </div>
          <p className="text-[11px] text-[#6B7280]">
            {t(
              'Gunakan tautan gambar langsung (https://...) agar foto dapat tampil lancar di semua perangkat.',
              'Use a direct image URL (https://...) so your photo loads reliably across devices.'
            )}
          </p>
        </div>
      )}

      {/* Tab 3: Non-Human Character Builder */}
      {tab === 'character' && (
        <div className="p-4 rounded-[14px] bg-white border border-[#E9ECEF] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#111827]">
                {t('Buat Karakter Profil (Non-Manusia)', 'Create Profile Character (Non-Human)')}
              </p>
              <p className="text-[11px] text-[#6B7280]">
                {t(
                  'Pilih maskot hewan atau robot lucu serta warna latarnya sebagai foto profil Anda.',
                  'Pick a cute animal or robot mascot and background color as your profile picture.'
                )}
              </p>
            </div>

            {/* Theme Swatches */}
            <div className="flex items-center gap-1.5 shrink-0">
              {AVATAR_THEMES.map((theme) => {
                const activeTheme = selectedTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    title={t(theme.labelId, theme.labelEn)}
                    aria-label={t(theme.labelId, theme.labelEn)}
                    onClick={() => handleSelectCharacter(selectedChar, theme.id)}
                    className={`w-6 h-6 rounded-full ${theme.swatchClass} transition-transform ${
                      activeTheme
                        ? 'ring-2 ring-offset-2 ring-[#16A34A] scale-110'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* 8 Non-Human Characters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {AVATAR_CHARACTERS.map((char) => {
              const presetValue = buildCharacterAvatar(char.id, selectedTheme);
              const isSelected = parsedChar?.charId === char.id;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => handleSelectCharacter(char.id, selectedTheme)}
                  className={`relative flex flex-col items-center gap-1.5 p-2.5 rounded-[12px] border transition-all ${
                    isSelected
                      ? 'border-[#16A34A] bg-[#DCFCE7]/50 shadow-xs'
                      : 'border-[#E9ECEF] bg-[#F8F9FA] hover:border-[#16A34A]/50 hover:bg-white'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                  <ProfileAvatar avatarUrl={presetValue} name={char.labelId} size="md" />
                  <span className="text-[11px] font-semibold text-[#111827] text-center leading-tight">
                    {t(char.labelId, char.labelEn)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {onDone && (
        <div className="pt-3 border-t border-[#E9ECEF] flex justify-end">
          <button
            type="button"
            onClick={onDone}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-[#1F2937] rounded-[11px] transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t('Selesai', 'Done')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
