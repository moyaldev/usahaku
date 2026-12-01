export type AvatarCharacterId =
  | 'cat'
  | 'fox'
  | 'panda'
  | 'owl'
  | 'bear'
  | 'rabbit'
  | 'robot'
  | 'frog';

export type AvatarThemeId =
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'rose'
  | 'slate';

export interface AvatarCharacterOption {
  id: AvatarCharacterId;
  labelId: string;
  labelEn: string;
}

export interface AvatarThemeOption {
  id: AvatarThemeId;
  labelId: string;
  labelEn: string;
  bgFrom: string;
  bgTo: string;
  swatchClass: string;
}

export const AVATAR_CHARACTERS: AvatarCharacterOption[] = [
  { id: 'cat', labelId: 'Kucing Hoki', labelEn: 'Lucky Cat' },
  { id: 'fox', labelId: 'Rubah Cerdik', labelEn: 'Clever Fox' },
  { id: 'panda', labelId: 'Panda Bambu', labelEn: 'Bamboo Panda' },
  { id: 'owl', labelId: 'Burung Hantu', labelEn: 'Wise Owl' },
  { id: 'bear', labelId: 'Beruang Madu', labelEn: 'Honey Bear' },
  { id: 'rabbit', labelId: 'Kelinci Toko', labelEn: 'Shop Bunny' },
  { id: 'robot', labelId: 'Robot Kasir', labelEn: 'Store Bot' },
  { id: 'frog', labelId: 'Katak Rezeki', labelEn: 'Lucky Frog' },
];

export const AVATAR_THEMES: AvatarThemeOption[] = [
  {
    id: 'emerald',
    labelId: 'Mint Segar',
    labelEn: 'Fresh Mint',
    bgFrom: '#ECFDF5',
    bgTo: '#A7F3D0',
    swatchClass: 'bg-[#10B981]',
  },
  {
    id: 'amber',
    labelId: 'Kuning Madu',
    labelEn: 'Warm Honey',
    bgFrom: '#FFFBEB',
    bgTo: '#FDE68A',
    swatchClass: 'bg-[#F59E0B]',
  },
  {
    id: 'sky',
    labelId: 'Biru Langit',
    labelEn: 'Sky Blue',
    bgFrom: '#F0F9FF',
    bgTo: '#BAE6FD',
    swatchClass: 'bg-[#0EA5E9]',
  },
  {
    id: 'violet',
    labelId: 'Ungu Lembut',
    labelEn: 'Soft Violet',
    bgFrom: '#F5F3FF',
    bgTo: '#DDD6FE',
    swatchClass: 'bg-[#8B5CF6]',
  },
  {
    id: 'rose',
    labelId: 'Persik Hangat',
    labelEn: 'Warm Peach',
    bgFrom: '#FFF1F2',
    bgTo: '#FECDD3',
    swatchClass: 'bg-[#F43F5E]',
  },
  {
    id: 'slate',
    labelId: 'Gelap Elegan',
    labelEn: 'Dark Slate',
    bgFrom: '#1E293B',
    bgTo: '#0F172A',
    swatchClass: 'bg-[#1E293B]',
  },
];

const CHAR_ID_SET = new Set<string>(AVATAR_CHARACTERS.map((c) => c.id));
const THEME_ID_SET = new Set<string>(AVATAR_THEMES.map((t) => t.id));

export function buildCharacterAvatar(
  charId: AvatarCharacterId,
  themeId: AvatarThemeId = 'emerald'
): string {
  return `avatar:${charId}:${themeId}`;
}

export function parseCharacterAvatar(
  value: string | undefined | null
): { charId: AvatarCharacterId; themeId: AvatarThemeId } | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed.startsWith('avatar:')) return null;
  const parts = trimmed.split(':');
  if (parts.length !== 3) return null;
  const [, rawChar, rawTheme] = parts;
  if (!CHAR_ID_SET.has(rawChar)) return null;
  const themeId: AvatarThemeId = THEME_ID_SET.has(rawTheme)
    ? (rawTheme as AvatarThemeId)
    : 'emerald';
  return {
    charId: rawChar as AvatarCharacterId,
    themeId,
  };
}

export function getThemeOption(themeId: AvatarThemeId): AvatarThemeOption {
  return AVATAR_THEMES.find((t) => t.id === themeId) || AVATAR_THEMES[0];
}

export function getCharacterOption(charId: AvatarCharacterId): AvatarCharacterOption {
  return AVATAR_CHARACTERS.find((c) => c.id === charId) || AVATAR_CHARACTERS[0];
}

const MAX_AVATAR_DATA_URL_LEN = 110_000;
const MAX_SOURCE_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB input file cap before resize

/**
 * Resizes and center-crops any user-selected or pasted image into a crisp square
 * JPEG/WebP Data URL under 110 KB so it can be stored safely in cloud profile settings.
 */
export async function compressImageToAvatarDataUrl(file: Blob): Promise<string> {
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    throw new Error('Ukuran gambar maksimal 10 MB.');
  }
  if (file.type && !/^image\/(png|jpeg|jpg|webp|gif|bmp|avif)$/i.test(file.type)) {
    throw new Error('Format file harus berupa gambar (PNG, JPG, WEBP, atau GIF).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      el.src = objectUrl;
    });

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!side || side <= 0) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
    const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    const sizes = [192, 160, 128];
    const qualities = [0.85, 0.72, 0.58];

    for (const targetSize of sizes) {
      canvas.width = targetSize;
      canvas.height = targetSize;
      ctx.clearRect(0, 0, targetSize, targetSize);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetSize, targetSize);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

      for (const q of qualities) {
        const webpUrl = canvas.toDataURL('image/webp', q);
        if (
          webpUrl.startsWith('data:image/webp;base64,') &&
          webpUrl.length <= MAX_AVATAR_DATA_URL_LEN
        ) {
          return webpUrl;
        }
        const jpegUrl = canvas.toDataURL('image/jpeg', q);
        if (
          jpegUrl.startsWith('data:image/jpeg;base64,') &&
          jpegUrl.length <= MAX_AVATAR_DATA_URL_LEN
        ) {
          return jpegUrl;
        }
      }
    }

    throw new Error('Ukuran gambar terlalu besar setelah dikompres. Pilih gambar yang lebih ringan.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
