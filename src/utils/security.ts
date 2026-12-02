import { DEFAULT_AVATAR_URL, LEGACY_EXAMPLE_AVATAR_URL } from '../services/storageAdapter';
import { UsahaKuData } from '../types/business';

export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_COLLECTION_ITEMS = 2500;
export const MAX_TOTAL_IMPORT_ITEMS = 10000;
export const MAX_CURRENCY_AMOUNT = 10_000_000_000_000; // 10 Triliun IDR
export const MAX_QUANTITY_AMOUNT = 1_000_000_000;

const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Parses JSON safely while enforcing a size cap and stripping prototype-pollution keys
 * (`__proto__`, `constructor`, `prototype`) recursively.
 */
export function safeJsonParse<T = unknown>(
  raw: string,
  maxBytes: number = MAX_BACKUP_FILE_BYTES
): T {
  if (typeof raw !== 'string') {
    throw new Error('Payload bukan teks JSON yang valid.');
  }
  if (raw.length > maxBytes) {
    throw new Error('Ukuran file JSON melebihi batas maksimal 5 MB.');
  }
  return JSON.parse(raw, (key, value) => {
    if (FORBIDDEN_JSON_KEYS.has(key)) {
      return undefined;
    }
    return value;
  }) as T;
}

/**
 * Strips prototype-pollution keys from an already-parsed object tree.
 */
export function sanitizePlainObject<T>(input: T, depth = 0): T {
  if (depth > 12 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizePlainObject(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) continue;
    clean[key] = sanitizePlainObject((input as Record<string, unknown>)[key], depth + 1);
  }
  return clean as T;
}

function isBlockedExternalHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  if (
    host === '::1' ||
    host === '::' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }
  return false;
}

/**
 * Validates that an avatar/URL value is strictly an empty string, a safe non-human
 * character preset (`avatar:<char>:<theme>`), a compressed raster image data URL
 * (`data:image/png|jpeg|jpg|webp;base64,...`), or a public https:// URL.
 * Blocks http:, javascript:, data:text/html, data:image/svg+xml, vbscript:, file:,
 * embedded credentials, private/loopback hosts, and control characters.
 */
export function sanitizeSafeUrl(
  rawUrl: unknown,
  fallback: string = DEFAULT_AVATAR_URL
): string {
  const str = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!str || str === LEGACY_EXAMPLE_AVATAR_URL || /[\u0000-\u001f\u007f]/.test(str)) {
    return str === LEGACY_EXAMPLE_AVATAR_URL ? '' : fallback;
  }
  if (/^avatar:[a-z0-9_-]+:[a-z0-9_-]+$/i.test(str) && str.length <= 64) {
    return str.toLowerCase();
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(str) &&
    str.length <= 120_000
  ) {
    return str;
  }
  if (/^https:\/\/[^\s]+$/i.test(str) && str.length <= 500) {
    try {
      const parsed = new URL(str);
      if (
        parsed.protocol === 'https:' &&
        !parsed.username &&
        !parsed.password &&
        !isBlockedExternalHost(parsed.hostname)
      ) {
        return parsed.toString().slice(0, 500);
      }
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/**
 * Clamps numeric values to finite bounds to protect against NaN, Infinity, or numeric overflow.
 */
export function clampFiniteNumber(
  val: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Neutralizes Spreadsheet / CSV Formula Injection (DDE / Formula Injection).
 * Any string beginning with optional whitespace followed by `=`, `+`, `-`, `@`, `\t`, or `\r`
 * is prefixed with a single quote `'` so Excel/Sheets treats it strictly as plain text.
 * Native JS numbers are preserved as numeric cells.
 */
export function sanitizeSpreadsheetCell<T extends string | number | boolean | null | undefined>(
  val: T
): T | string {
  if (typeof val !== 'string') {
    return val;
  }
  if (/^[\t\r\n ]*[=+\-@]/.test(val) || /^[\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

/**
 * Validates structural integrity and collection count bounds for backup JSON payloads
 * prior to cloud restore, preventing browser/quota DoS and prototype pollution.
 */
export function validateBackupDataset(rawOrData: string | UsahaKuData): UsahaKuData {
  const parsed =
    typeof rawOrData === 'string'
      ? safeJsonParse<UsahaKuData>(rawOrData, MAX_BACKUP_FILE_BYTES)
      : sanitizePlainObject(rawOrData);

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    !parsed.profile ||
    typeof parsed.profile !== 'object' ||
    Array.isArray(parsed.profile) ||
    !Array.isArray(parsed.products) ||
    !Array.isArray(parsed.sales) ||
    !Array.isArray(parsed.finance)
  ) {
    throw new Error('Format file backup tidak valid.');
  }

  const collections: (keyof Pick<
    UsahaKuData,
    | 'products'
    | 'stockHistory'
    | 'sales'
    | 'customers'
    | 'debtRecords'
    | 'suppliers'
    | 'purchases'
    | 'finance'
    | 'orders'
    | 'notes'
  >)[] = [
    'products',
    'stockHistory',
    'sales',
    'customers',
    'debtRecords',
    'suppliers',
    'purchases',
    'finance',
    'orders',
    'notes',
  ];

  let totalDocs = 0;
  for (const key of collections) {
    const arr = parsed[key];
    if (arr !== undefined && !Array.isArray(arr)) {
      throw new Error(`Struktur koleksi ${key} tidak valid.`);
    }
    const len = Array.isArray(arr) ? arr.length : 0;
    if (len > MAX_COLLECTION_ITEMS) {
      throw new Error(`Jumlah data ${key} melebihi batas maksimal ${MAX_COLLECTION_ITEMS} item.`);
    }
    totalDocs += len;
  }

  if (totalDocs > MAX_TOTAL_IMPORT_ITEMS) {
    throw new Error(`Total dokumen backup melebihi batas maksimal ${MAX_TOTAL_IMPORT_ITEMS} item.`);
  }

  return parsed;
}
