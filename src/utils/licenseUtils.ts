export function normalizeRegistrationId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

const REG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSegment(length: number): string {
  const cryptoApi = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Cryptographically secure random generator is unavailable in this environment.');
  }
  const arr = new Uint8Array(length);
  cryptoApi.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += REG_ALPHABET[arr[i] % REG_ALPHABET.length];
  }
  return out;
}

export function generateRegistrationId(prefix = 'REG'): string {
  const cleanPrefix =
    prefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'REG';
  return `${cleanPrefix}-${randomSegment(4)}-${randomSegment(4)}-${randomSegment(4)}`;
}
