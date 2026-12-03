import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  FirestoreRestError,
  commitRest,
  deleteAuthUserRest,
  getDocRest,
  getServerFirebaseConfig,
  refreshIdTokenRest,
  runQueryRest,
  sha256HexServer,
  signInPasswordRest,
  signUpPasswordRest,
  updatePasswordRest,
} from './server/firestoreRest.ts';
import type { RestWriteSpec } from './server/firestoreRest.ts';

interface AuthUser {
  uid: string;
  workspaceUid: string;
  registrationId: string;
  resetVersion: number;
  displayName: string;
  isAdmin: boolean;
  idToken: string;
  sessionId: string;
  rememberMe: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

interface ServerSession {
  sessionId: string;
  uid: string;
  workspaceUid: string;
  registrationId: string;
  resetVersion: number;
  displayName: string;
  isAdmin: boolean;
  rememberMe: boolean;
  fbIdToken: string;
  fbRefreshToken: string;
  fbExpiresAt: number;
  expiresAt: number;
  lastAccessVerifiedAt: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const cfg = getServerFirebaseConfig();
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_REG_ID_RE = /^[A-Z0-9_-]{4,64}$/;

const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ADMIN_REG_ID =
  normalizeRegistrationId(process.env.ADMIN_REGISTRATION_ID || 'ADMIN') || 'ADMIN';
const SESSION_HMAC_KEY = crypto
  .createHash('sha256')
  .update(process.env.SESSION_SECRET || crypto.randomBytes(32))
  .digest();
const SESSION_COOKIE_NAME = 'usahaku_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const REMEMBER_COOKIE_MAX_AGE_SEC = 30 * 24 * 60 * 60;
const ACCESS_VERIFY_INTERVAL_MS = 2 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 12;
const MAX_SESSIONS = 5000;
const MAX_AUTH_FAILURES = 10_000;
const MAX_VERSION_CACHE = 5000;
const MAX_COLLECTION_ITEMS = 2500;
const MAX_TOTAL_IMPORT_ITEMS = 10_000;
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

let adminClaimedInMemory = Boolean(ENV_ADMIN_PASSCODE);
const sessions = new Map<string, ServerSession>();
const authFailures = new Map<string, RateLimitEntry>();
const regResetVersionCache = new Map<string, number>();

function setCachedResetVersion(regId: string, version: number): void {
  if (!regResetVersionCache.has(regId) && regResetVersionCache.size >= MAX_VERSION_CACHE) {
    const firstKey = regResetVersionCache.keys().next().value;
    if (firstKey !== undefined) regResetVersionCache.delete(firstKey);
  }
  regResetVersionCache.set(regId, version);
}

// Periodic cleanup of expired sessions & rate limit buckets
setInterval(() => {
  const now = Date.now();
  for (const [id, sess] of sessions.entries()) {
    if (sess.expiresAt <= now) {
      sessions.delete(id);
    }
  }
  for (const [key, entry] of authFailures.entries()) {
    if (entry.resetAt <= now) {
      authFailures.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

const ALLOWED_COLLECTIONS = new Set([
  'profile',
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
]);
const COLLECTIONS_WITH_UPDATED_AT = new Set([
  'profile',
  'products',
  'sales',
  'customers',
  'suppliers',
  'orders',
  'notes',
]);
const USER_DATA_COLLECTIONS = [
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
] as const;

const ALLOWED_PAYMENT_METHODS = new Set([
  'Tunai',
  'QRIS',
  'Transfer Bank',
  'E-Wallet',
  'Utang / Kasbon',
]);
const ALLOWED_ORDER_STATUSES = new Set(['menunggu', 'diproses', 'selesai', 'dibatalkan']);
const ALLOWED_NOTE_CATEGORIES = new Set(['umum', 'ide', 'operasional', 'belanja', 'penting']);
const ALLOWED_NOTE_COLORS = new Set(['default', 'emerald', 'amber', 'sky', 'rose']);
const MAX_CURRENCY_AMOUNT = 10_000_000_000_000;
const MAX_QUANTITY_AMOUNT = 1_000_000_000;
const LEGACY_EXAMPLE_AVATAR_URL = './src/assets/images/avatar_pemilik_umkm_1795869972308.jpg';
const DEFAULT_AVATAR_URL = '';

function normalizeRegistrationId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

function getClientIp(req: Request): string {
  const rawIp = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(rawIp).slice(0, 64);
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = authFailures.get(key);
  if (!entry) return false;
  if (entry.resetAt <= now) {
    authFailures.delete(key);
    return false;
  }
  return entry.count >= RATE_MAX_ATTEMPTS;
}

function recordAuthFailure(key: string): void {
  const now = Date.now();
  const existing = authFailures.get(key);
  if (!existing || existing.resetAt <= now) {
    if (!existing && authFailures.size >= MAX_AUTH_FAILURES) {
      const oldestKey = authFailures.keys().next().value;
      if (oldestKey !== undefined) authFailures.delete(oldestKey);
    }
    authFailures.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearAuthFailure(key: string): void {
  authFailures.delete(key);
}

function sanitizePlainObjectServer<T>(input: T, depth = 0): T {
  if (depth > 12 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizePlainObjectServer(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) continue;
    clean[key] = sanitizePlainObjectServer((input as Record<string, unknown>)[key], depth + 1);
  }
  return clean as T;
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function timingSafeEqualsText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function normalizeResetVersion(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 1000) return 0;
  return n;
}

function customerSyntheticEmail(regId: string, resetVersion = 0): string {
  const ver = normalizeResetVersion(resetVersion);
  const seed =
    ver === 0
      ? `customer:${cfg.projectId}:${regId}`
      : `customer:${cfg.projectId}:${regId}:r${ver}`;
  return `reg.${sha256HexServer(seed).slice(0, 32)}@users.usahaku.local`;
}

function adminSyntheticEmail(): string {
  return `adm.${sha256HexServer(`admin:${cfg.projectId}:${ADMIN_REG_ID}`).slice(0, 32)}@admin.usahaku.local`;
}

function deriveEnvAdminFbPassword(passcode: string): string {
  return sha256HexServer(`adm_fb_pw_v1:${cfg.projectId}:${ADMIN_REG_ID}:${passcode}`).slice(0, 48);
}

function signSessionToken(sessionId: string): string {
  const sig = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(sessionId).digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedSessionId(token: string): string | null {
  const idx = token.lastIndexOf('.');
  if (idx <= 0) return null;
  const sessionId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  if (!sessionId || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_HMAC_KEY)
    .update(sessionId)
    .digest('base64url');
  const bufA = Buffer.from(sig, 'utf8');
  const bufB = Buffer.from(expectedSig, 'utf8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  return sessionId;
}

function parseCookieValue(req: Request, cookieName: string): string {
  const rawHeader = req.headers.cookie;
  if (typeof rawHeader !== 'string' || !rawHeader) return '';
  const pairs = rawHeader.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== cookieName) continue;
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!rawVal || rawVal.length > 512) return '';
    try {
      return decodeURIComponent(rawVal);
    } catch {
      return '';
    }
  }
  return '';
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const fwdProto = String(req.get('x-forwarded-proto') || '').toLowerCase();
  return fwdProto.split(',').some((p) => p.trim() === 'https');
}

function getSessionCookieAttrs(req: Request): string {
  return isHttpsRequest(req)
    ? 'Path=/; HttpOnly; SameSite=None; Secure; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
}

function setSessionCookie(res: Response, req: Request, token: string, persistent: boolean): void {
  const attrs = getSessionCookieAttrs(req);
  const maxAge = persistent ? `; Max-Age=${REMEMBER_COOKIE_MAX_AGE_SEC}` : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${attrs}${maxAge}`
  );
}

function clearSessionCookie(res: Response, req: Request): void {
  const attrs = getSessionCookieAttrs(req);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; ${attrs}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
}

function extractSessionToken(req: Request): { rawToken: string; fromCookie: boolean } {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (match && match[1]?.trim()) {
    return { rawToken: match[1].trim(), fromCookie: false };
  }
  const cookieToken = parseCookieValue(req, SESSION_COOKIE_NAME);
  if (cookieToken) {
    return { rawToken: cookieToken, fromCookie: true };
  }
  return { rawToken: '', fromCookie: false };
}

function createServerSession(params: {
  uid: string;
  workspaceUid?: string;
  registrationId: string;
  resetVersion?: number;
  displayName: string;
  isAdmin: boolean;
  rememberMe?: boolean;
  fbIdToken: string;
  fbRefreshToken: string;
  expiresInSec: number;
}): { token: string; session: ServerSession } {
  const sessionId = crypto.randomBytes(24).toString('base64url');
  const now = Date.now();
  const rememberMe = params.rememberMe !== false;
  if (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey !== undefined) sessions.delete(oldestKey);
  }
  const session: ServerSession = {
    sessionId,
    uid: params.uid,
    workspaceUid: params.workspaceUid || params.uid,
    registrationId: params.registrationId,
    resetVersion: normalizeResetVersion(params.resetVersion),
    displayName: params.displayName,
    isAdmin: params.isAdmin,
    rememberMe,
    fbIdToken: params.fbIdToken,
    fbRefreshToken: params.fbRefreshToken,
    fbExpiresAt: now + params.expiresInSec * 1000,
    expiresAt: now + (rememberMe ? REMEMBER_SESSION_TTL_MS : SESSION_TTL_MS),
    lastAccessVerifiedAt: now,
  };
  sessions.set(sessionId, session);
  return { token: signSessionToken(sessionId), session };
}

function clip(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  if (!s) return fallback.slice(0, maxLen);
  return s.slice(0, maxLen);
}

function nonNeg(val: unknown, fallback = 0, max = MAX_CURRENCY_AMOUNT): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(0, n));
}

function posNum(val: unknown, fallback = 1, max = MAX_QUANTITY_AMOUNT): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : fallback;
}

function clampProfit(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_CURRENCY_AMOUNT, Math.max(-MAX_CURRENCY_AMOUNT, n));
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

function sanitizeSafeUrlServer(url: unknown, fallback = DEFAULT_AVATAR_URL): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed || trimmed === LEGACY_EXAMPLE_AVATAR_URL) return '';
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;
  if (/^avatar:[a-z0-9_-]+:[a-z0-9_-]+$/i.test(trimmed) && trimmed.length <= 64) {
    return trimmed.toLowerCase();
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 120_000) {
    return trimmed;
  }
  if (/^https:\/\/[^\s]+$/i.test(trimmed) && trimmed.length <= 500) {
    try {
      const parsed = new URL(trimmed);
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

function sanitizeDocId(raw: unknown, prefix: string): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = str.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  if (cleaned.length >= 1 && VALID_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

const REG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += REG_ALPHABET[bytes[i] % REG_ALPHABET.length];
  }
  return out;
}

function generateRegistrationIdServer(prefix = 'REG'): string {
  const cleanPrefix =
    prefix
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'REG';
  return `${cleanPrefix}-${randomSegment(4)}-${randomSegment(4)}-${randomSegment(4)}`;
}

function tsIso(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return fallback || new Date().toISOString();
}

function buildProfileDocServer(
  authUser: AuthUser,
  p: Record<string, unknown>
): Record<string, unknown> {
  const dataUid = authUser.workspaceUid || authUser.uid;
  const rawNamaPemilik = typeof p.namaPemilik === 'string' ? p.namaPemilik : '';
  const rawAvatar = typeof p.avatarUrl === 'string' ? p.avatarUrl : '';

  return {
    ownerId: dataUid,
    namaUsaha: clip(p.namaUsaha, 120, 'Usaha Saya'),
    taglineUsaha: clip(p.taglineUsaha, 200, 'Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.'),
    kategoriUsaha: clip(p.kategoriUsaha, 80, 'UMKM'),
    alamat: clip(p.alamat, 240, ''),
    telepon: clip(p.telepon, 40, ''),
    namaPemilik: clip(
      rawNamaPemilik || authUser.displayName,
      100,
      'Pemilik Usaha'
    ),
    emailPemilik: clip(p.emailPemilik, 120, ''),
    avatarUrl: sanitizeSafeUrlServer(rawAvatar, DEFAULT_AVATAR_URL),
    mataUang: 'IDR',
    batasStokMenipisDefault: Math.min(
      10000,
      Math.max(0, Math.round(nonNeg(p.batasStokMenipisDefault, 5)))
    ),
  };
}

function buildDatasetWrites(
  authUser: AuthUser,
  rawSource: Record<string, unknown>,
  profileExists: boolean
): { parentWrites: RestWriteSpec[]; childWrites: RestWriteSpec[] } {
  const source = sanitizePlainObjectServer(rawSource);
  const collectionKeys = USER_DATA_COLLECTIONS;
  let totalImportedDocs = 0;
  for (const colKey of collectionKeys) {
    const arr = source[colKey];
    if (arr !== undefined && !Array.isArray(arr)) {
      throw new FirestoreRestError(400, 'INVALID_ARGUMENT', `Struktur koleksi ${colKey} tidak valid.`);
    }
    const len = Array.isArray(arr) ? arr.length : 0;
    if (len > MAX_COLLECTION_ITEMS) {
      throw new FirestoreRestError(
        400,
        'INVALID_ARGUMENT',
        `Jumlah data ${colKey} melebihi batas maksimal ${MAX_COLLECTION_ITEMS} item.`
      );
    }
    totalImportedDocs += len;
  }
  if (totalImportedDocs > MAX_TOTAL_IMPORT_ITEMS) {
    throw new FirestoreRestError(
      400,
      'INVALID_ARGUMENT',
      `Total dokumen impor melebihi batas maksimal ${MAX_TOTAL_IMPORT_ITEMS} item.`
    );
  }

  const uid = authUser.workspaceUid || authUser.uid;
  const parentWrites: RestWriteSpec[] = [];
  const childWrites: RestWriteSpec[] = [];

  const baseProfile = buildProfileDocServer(
    authUser,
    source.profile && typeof source.profile === 'object'
      ? (source.profile as Record<string, unknown>)
      : {}
  );

  if (profileExists) {
    const {
      namaUsaha,
      taglineUsaha,
      kategoriUsaha,
      alamat,
      telepon,
      namaPemilik,
      emailPemilik,
      avatarUrl,
      batasStokMenipisDefault,
    } = baseProfile;
    parentWrites.push({
      type: 'update',
      docPath: `users/${uid}/profile/business`,
      data: {
        namaUsaha,
        taglineUsaha,
        kategoriUsaha,
        alamat,
        telepon,
        namaPemilik,
        emailPemilik,
        avatarUrl,
        batasStokMenipisDefault,
      },
      serverTimestampFields: ['updatedAt'],
    });
  } else {
    parentWrites.push({
      type: 'set',
      docPath: `users/${uid}/profile/business`,
      data: baseProfile,
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const productIdMap = new Map<string, string>();
  const products = Array.isArray(source.products) ? source.products : [];
  for (const rawP of products) {
    if (!rawP || typeof rawP !== 'object') continue;
    const p = rawP as Record<string, unknown>;
    const cleanId = sanitizeDocId(p.id, 'prd');
    if (typeof p.id === 'string') productIdMap.set(p.id, cleanId);
    parentWrites.push({
      type: 'set',
      docPath: `users/${uid}/products/${cleanId}`,
      data: {
        ownerId: uid,
        sku: clip(p.sku, 60, `SKU-${Math.floor(1000 + Math.random() * 9000)}`),
        nama: clip(p.nama, 150, 'Produk'),
        kategori: clip(p.kategori, 80, 'Umum'),
        hargaModal: nonNeg(p.hargaModal, 0),
        hargaJual: nonNeg(p.hargaJual, 0),
        stok: nonNeg(p.stok, 0),
        stokMinimum: nonNeg(p.stokMinimum, 5),
        satuan: clip(p.satuan, 30, 'pcs'),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const customerIdMap = new Map<string, string>();
  const customers = Array.isArray(source.customers) ? source.customers : [];
  for (const rawC of customers) {
    if (!rawC || typeof rawC !== 'object') continue;
    const c = rawC as Record<string, unknown>;
    const cleanId = sanitizeDocId(c.id, 'cust');
    if (typeof c.id === 'string') customerIdMap.set(c.id, cleanId);
    parentWrites.push({
      type: 'set',
      docPath: `users/${uid}/customers/${cleanId}`,
      data: {
        ownerId: uid,
        nama: clip(c.nama, 120, 'Pelanggan'),
        kontak: clip(c.kontak, 40, ''),
        alamat: clip(c.alamat, 240, ''),
        catatan: clip(c.catatan, 300, ''),
        totalPembelian: nonNeg(c.totalPembelian, 0),
        jumlahTransaksi: nonNeg(c.jumlahTransaksi, 0),
        totalUtang: nonNeg(c.totalUtang, 0),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const supplierIdMap = new Map<string, string>();
  const suppliers = Array.isArray(source.suppliers) ? source.suppliers : [];
  for (const rawS of suppliers) {
    if (!rawS || typeof rawS !== 'object') continue;
    const s = rawS as Record<string, unknown>;
    const cleanId = sanitizeDocId(s.id, 'sup');
    if (typeof s.id === 'string') supplierIdMap.set(s.id, cleanId);
    const produkList = Array.isArray(s.produkDisediakan)
      ? s.produkDisediakan.slice(0, 50).map((x) => clip(x, 100, '')).filter(Boolean)
      : [];
    parentWrites.push({
      type: 'set',
      docPath: `users/${uid}/suppliers/${cleanId}`,
      data: {
        ownerId: uid,
        nama: clip(s.nama, 120, 'Pemasok'),
        kontak: clip(s.kontak, 40, ''),
        alamat: clip(s.alamat, 240, ''),
        produkDisediakan: produkList,
        catatan: clip(s.catatan, 300, ''),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const stockHistory = Array.isArray(source.stockHistory) ? source.stockHistory : [];
  for (const rawSh of stockHistory) {
    if (!rawSh || typeof rawSh !== 'object') continue;
    const sh = rawSh as Record<string, unknown>;
    const mappedProdId =
      typeof sh.productId === 'string' ? productIdMap.get(sh.productId) : undefined;
    if (!mappedProdId) continue;
    const cleanId = sanitizeDocId(sh.id, 'stk');
    const tipe = ['masuk', 'keluar', 'penyesuaian', 'retur_batal'].includes(String(sh.tipe))
      ? String(sh.tipe)
      : 'penyesuaian';
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/stockHistory/${cleanId}`,
      data: {
        ownerId: uid,
        productId: mappedProdId,
        productName: clip(sh.productName, 150, 'Produk'),
        tipe,
        jumlah: nonNeg(sh.jumlah, 0),
        stokSebelum: nonNeg(sh.stokSebelum, 0),
        stokSesudah: nonNeg(sh.stokSesudah, 0),
        referensi: clip(sh.referensi, 100, ''),
        catatan: clip(sh.catatan, 300, ''),
        tanggal: clip(sh.tanggal, 40, new Date().toISOString()),
      },
      serverTimestampFields: ['createdAt'],
    });
  }

  const saleIdMap = new Map<string, string>();
  const sales = Array.isArray(source.sales) ? source.sales : [];
  for (const rawSl of sales) {
    if (!rawSl || typeof rawSl !== 'object') continue;
    const sl = rawSl as Record<string, unknown>;
    const cleanId = sanitizeDocId(sl.id, 'sale');
    if (typeof sl.id === 'string') saleIdMap.set(sl.id, cleanId);
    const mappedCustId =
      typeof sl.customerId === 'string' && sl.customerId
        ? customerIdMap.get(sl.customerId) || ''
        : '';
    const rawItems = Array.isArray(sl.items) ? sl.items.slice(0, 50) : [];
    if (rawItems.length === 0) continue;
    const metodePembayaran = ALLOWED_PAYMENT_METHODS.has(String(sl.metodePembayaran))
      ? String(sl.metodePembayaran)
      : 'Tunai';
    const status = sl.status === 'dibatalkan' ? 'dibatalkan' : 'selesai';
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/sales/${cleanId}`,
      data: {
        ownerId: uid,
        nomorInvoice: clip(
          sl.nomorInvoice,
          60,
          `INV-${Date.now().toString(36).toUpperCase()}`
        ),
        tanggal: clip(sl.tanggal, 40, new Date().toISOString()),
        customerId: mappedCustId,
        customerName: clip(sl.customerName, 120, 'Pelanggan Umum'),
        items: rawItems.map((rawIt) => {
          const it = (rawIt || {}) as Record<string, unknown>;
          return {
            productId:
              (typeof it.productId === 'string' && productIdMap.get(it.productId)) ||
              sanitizeDocId(it.productId, 'prd'),
            productName: clip(it.productName, 150, 'Produk'),
            satuan: clip(it.satuan, 30, 'pcs'),
            qty: posNum(it.qty, 1),
            hargaJual: nonNeg(it.hargaJual, 0),
            hargaModal: nonNeg(it.hargaModal, 0),
            subtotal: nonNeg(it.subtotal, 0),
            profit: clampProfit(it.profit),
          };
        }),
        totalHarga: nonNeg(sl.totalHarga, 0),
        totalModal: nonNeg(sl.totalModal, 0),
        totalKeuntungan: clampProfit(sl.totalKeuntungan),
        metodePembayaran,
        status,
        catatan: clip(sl.catatan, 300, ''),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const debtRecords = Array.isArray(source.debtRecords) ? source.debtRecords : [];
  for (const rawDr of debtRecords) {
    if (!rawDr || typeof rawDr !== 'object') continue;
    const dr = rawDr as Record<string, unknown>;
    const mappedCustId =
      typeof dr.customerId === 'string' ? customerIdMap.get(dr.customerId) : undefined;
    if (!mappedCustId) continue;
    const jumlah = posNum(dr.jumlah, 0, MAX_CURRENCY_AMOUNT);
    if (jumlah <= 0) continue;
    const cleanId = sanitizeDocId(dr.id, 'debt');
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/debtRecords/${cleanId}`,
      data: {
        ownerId: uid,
        customerId: mappedCustId,
        customerName: clip(dr.customerName, 120, 'Pelanggan'),
        tipe: dr.tipe === 'bayar_utang' ? 'bayar_utang' : 'tambah_utang',
        jumlah,
        metode: clip(dr.metode, 60, 'Tunai'),
        catatan: clip(dr.catatan, 300, ''),
        tanggal: clip(dr.tanggal, 40, new Date().toISOString()),
        saleId:
          typeof dr.saleId === 'string' && dr.saleId
            ? saleIdMap.get(dr.saleId) || sanitizeDocId(dr.saleId, 'sale')
            : '',
      },
      serverTimestampFields: ['createdAt'],
    });
  }

  const purchases = Array.isArray(source.purchases) ? source.purchases : [];
  for (const rawPr of purchases) {
    if (!rawPr || typeof rawPr !== 'object') continue;
    const pr = rawPr as Record<string, unknown>;
    const mappedSupId =
      typeof pr.supplierId === 'string' ? supplierIdMap.get(pr.supplierId) : undefined;
    if (!mappedSupId) continue;
    const rawItems = Array.isArray(pr.items) ? pr.items.slice(0, 50) : [];
    if (rawItems.length === 0) continue;
    const cleanId = sanitizeDocId(pr.id, 'pur');
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/purchases/${cleanId}`,
      data: {
        ownerId: uid,
        nomorPO: clip(pr.nomorPO, 60, `PO-${Date.now().toString(36).toUpperCase()}`),
        tanggal: clip(pr.tanggal, 40, new Date().toISOString()),
        supplierId: mappedSupId,
        supplierName: clip(pr.supplierName, 120, 'Pemasok'),
        items: rawItems.map((rawIt) => {
          const it = (rawIt || {}) as Record<string, unknown>;
          return {
            productId:
              (typeof it.productId === 'string' && productIdMap.get(it.productId)) ||
              sanitizeDocId(it.productId, 'prd'),
            productName: clip(it.productName, 150, 'Produk'),
            satuan: clip(it.satuan, 30, 'pcs'),
            qty: posNum(it.qty, 1),
            hargaBeliSatuan: nonNeg(it.hargaBeliSatuan, 0),
            subtotal: nonNeg(it.subtotal, 0),
          };
        }),
        totalBiaya: nonNeg(pr.totalBiaya, 0),
        metodePembayaran: clip(pr.metodePembayaran, 60, 'Tunai'),
        catatan: clip(pr.catatan, 300, ''),
      },
      serverTimestampFields: ['createdAt'],
    });
  }

  const finance = Array.isArray(source.finance) ? source.finance : [];
  for (const rawFn of finance) {
    if (!rawFn || typeof rawFn !== 'object') continue;
    const fn = rawFn as Record<string, unknown>;
    const jumlah = posNum(fn.jumlah, 0, MAX_CURRENCY_AMOUNT);
    if (jumlah <= 0) continue;
    const cleanId = sanitizeDocId(fn.id, 'fin');
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/finance/${cleanId}`,
      data: {
        ownerId: uid,
        tanggal: clip(fn.tanggal, 40, new Date().toISOString().slice(0, 10)),
        tipe: fn.tipe === 'pemasukan' ? 'pemasukan' : 'pengeluaran',
        kategori: clip(fn.kategori, 80, 'Lainnya'),
        deskripsi: clip(fn.deskripsi, 300, 'Transaksi'),
        jumlah,
        metode: clip(fn.metode, 60, 'Tunai'),
        referensiId: clip(fn.referensiId, 128, ''),
      },
      serverTimestampFields: ['createdAt'],
    });
  }

  const orders = Array.isArray(source.orders) ? source.orders : [];
  for (const rawOrd of orders) {
    if (!rawOrd || typeof rawOrd !== 'object') continue;
    const ord = rawOrd as Record<string, unknown>;
    const cleanId = sanitizeDocId(ord.id, 'ord');
    const mappedCustId =
      typeof ord.customerId === 'string' && ord.customerId
        ? customerIdMap.get(ord.customerId) || ''
        : '';
    const status = ALLOWED_ORDER_STATUSES.has(String(ord.status))
      ? String(ord.status)
      : 'menunggu';
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/orders/${cleanId}`,
      data: {
        ownerId: uid,
        judul: clip(ord.judul, 160, 'Pesanan'),
        customerId: mappedCustId,
        customerName: clip(ord.customerName, 120, 'Pelanggan'),
        kontak: clip(ord.kontak, 40, ''),
        produkRingkasan: clip(ord.produkRingkasan, 240, ''),
        estimasiNilai: nonNeg(ord.estimasiNilai, 0),
        status,
        tanggalPesan: clip(ord.tanggalPesan, 40, new Date().toISOString().slice(0, 10)),
        tenggatWaktu: clip(ord.tenggatWaktu, 40, new Date().toISOString().slice(0, 10)),
        catatan: clip(ord.catatan, 300, ''),
        tipe: ord.tipe === 'pengingat' ? 'pengingat' : 'pesanan',
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const notes = Array.isArray(source.notes) ? source.notes : [];
  for (const rawNt of notes) {
    if (!rawNt || typeof rawNt !== 'object') continue;
    const nt = rawNt as Record<string, unknown>;
    const cleanId = sanitizeDocId(nt.id, 'note');
    const kategori = ALLOWED_NOTE_CATEGORIES.has(String(nt.kategori))
      ? String(nt.kategori)
      : 'umum';
    const warna = ALLOWED_NOTE_COLORS.has(String(nt.warna))
      ? String(nt.warna)
      : 'default';
    childWrites.push({
      type: 'set',
      docPath: `users/${uid}/notes/${cleanId}`,
      data: {
        ownerId: uid,
        judul: clip(nt.judul, 500, 'Catatan'),
        isi: clip(nt.isi, 250000, ''),
        kategori,
        warna,
        disematkan: Boolean(nt.disematkan),
        tanggal: clip(nt.tanggal, 40, new Date().toISOString().slice(0, 10)),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  return { parentWrites, childWrites };
}

async function deleteAllUserData(authUser: AuthUser): Promise<void> {
  const dataUid = authUser.workspaceUid || authUser.uid;
  const deleteWrites: RestWriteSpec[] = [];
  const results = await Promise.all(
    USER_DATA_COLLECTIONS.map((col) =>
      runQueryRest(authUser.idToken, `users/${dataUid}`, col, dataUid)
    )
  );

  for (let i = 0; i < USER_DATA_COLLECTIONS.length; i++) {
    const col = USER_DATA_COLLECTIONS[i];
    for (const docItem of results[i]) {
      deleteWrites.push({
        type: 'delete',
        docPath: `users/${dataUid}/${col}/${docItem.id}`,
      });
    }
  }

  if (deleteWrites.length > 0) {
    await commitRest(authUser.idToken, deleteWrites);
  }
}

async function ensureFreshSessionToken(session: ServerSession): Promise<string> {
  const now = Date.now();
  if (session.fbExpiresAt - now < 5 * 60 * 1000) {
    const refreshed = await refreshIdTokenRest(session.fbRefreshToken);
    session.fbIdToken = refreshed.idToken;
    session.fbRefreshToken = refreshed.refreshToken;
    session.fbExpiresAt = Date.now() + refreshed.expiresInSec * 1000;
  }
  return session.fbIdToken;
}

async function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const { rawToken, fromCookie } = extractSessionToken(req);
  const hasCookie = Boolean(parseCookieValue(req, SESSION_COOKIE_NAME));
  if (!rawToken) {
    res.status(401).json({ error: 'Sesi otentikasi tidak ditemukan.' });
    return;
  }

  const sessionId = verifySignedSessionId(rawToken);
  if (!sessionId) {
    if (fromCookie || hasCookie) clearSessionCookie(res, req);
    res.status(401).json({ error: 'Token sesi tidak valid.' });
    return;
  }

  const session = sessions.get(sessionId);
  if (!session || session.expiresAt <= Date.now()) {
    if (session) sessions.delete(sessionId);
    if (fromCookie || hasCookie) clearSessionCookie(res, req);
    res.status(401).json({ error: 'Sesi login telah berakhir. Silakan masuk kembali.' });
    return;
  }

  try {
    const idToken = await ensureFreshSessionToken(session);
    const now = Date.now();
    if (now - session.lastAccessVerifiedAt >= ACCESS_VERIFY_INTERVAL_MS) {
      if (session.isAdmin) {
        const adminDoc = await getDocRest(idToken, `admins/${session.uid}`);
        if (!adminDoc.exists || adminDoc.data?.role !== 'admin') {
          sessions.delete(sessionId);
          if (fromCookie || hasCookie) clearSessionCookie(res, req);
          res.status(401).json({ error: 'Hak akses Admin tidak lagi valid.' });
          return;
        }
      } else {
        const grantDoc = await getDocRest(idToken, `accessGrants/${session.uid}`);
        if (!grantDoc.exists || !grantDoc.data || grantDoc.data.status !== 'active') {
          sessions.delete(sessionId);
          if (fromCookie || hasCookie) clearSessionCookie(res, req);
          res.status(401).json({ error: 'Akses akun Anda sedang dinonaktifkan atau direset.' });
          return;
        }
      }
      session.lastAccessVerifiedAt = now;
    }

    if (session.rememberMe) {
      session.expiresAt = now + REMEMBER_SESSION_TTL_MS;
    }

    req.authUser = {
      uid: session.uid,
      workspaceUid: session.workspaceUid || session.uid,
      registrationId: session.registrationId,
      resetVersion: session.resetVersion || 0,
      displayName: session.displayName,
      isAdmin: session.isAdmin,
      idToken,
      sessionId: session.sessionId,
      rememberMe: session.rememberMe,
    };
    next();
  } catch {
    sessions.delete(sessionId);
    if (fromCookie || hasCookie) clearSessionCookie(res, req);
    res.status(401).json({ error: 'Sesi login telah kedaluwarsa. Silakan masuk kembali.' });
  }
}

function sendErrorResponse(res: Response, err: unknown): void {
  if (err instanceof FirestoreRestError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: 'Terjadi gangguan pada server aplikasi.' });
}

function getAllowedRequestHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const hostHeader = req.get('host');
  if (hostHeader) hosts.add(hostHeader.trim().toLowerCase());
  const fwdHost = req.get('x-forwarded-host');
  if (fwdHost) {
    for (const part of fwdHost.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) hosts.add(cleaned);
    }
  }
  if (process.env.APP_URL) {
    try {
      hosts.add(new URL(process.env.APP_URL).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }
  return hosts;
}

async function startServer(): Promise<void> {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const cspDirectives = isProd
    ? [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        'upgrade-insecure-requests',
      ].join('; ')
    : [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' ws: wss:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', cspDirectives);
    res.setHeader('Cache-Control', 'no-store');
    if (req.path.startsWith('/api')) {
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Reject hostile cross-origin mutations on /api/* (CSRF / cross-site request defense)
  app.use('/api', (req, res, next) => {
    const method = req.method.toUpperCase();
    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
      if (fetchSite === 'cross-site') {
        res.status(403).json({ ok: false, error: 'Permintaan lintas situs ditolak.' });
        return;
      }
      let verifiedOrigin = false;
      const origin = req.headers.origin;
      if (typeof origin === 'string' && origin.trim()) {
        try {
          const originHost = new URL(origin).host.toLowerCase();
          const allowedHosts = getAllowedRequestHosts(req);
          if (!allowedHosts.has(originHost)) {
            res.status(403).json({ ok: false, error: 'Permintaan lintas asal ditolak.' });
            return;
          }
          verifiedOrigin = true;
        } catch {
          res.status(403).json({ ok: false, error: 'Header Origin tidak valid.' });
          return;
        }
      }
      const hasSessionCookie = Boolean(parseCookieValue(req, SESSION_COOKIE_NAME));
      const hasSpaHeader = String(req.get('x-requested-with') || '') === 'UsahaKu-SPA';
      if (hasSessionCookie && !verifiedOrigin && !hasSpaHeader) {
        res.status(403).json({ ok: false, error: 'Header keamanan mutasi tidak terpenuhi.' });
        return;
      }
    }
    next();
  });

  // Route-scoped JSON body size caps (64kb auth/admin, 2mb atomic commit, 5mb backup import/bootstrap)
  const parseSmallJson = express.json({ limit: '64kb' });
  const parseCommitJson = express.json({ limit: '2mb' });
  const parseLargeJson = express.json({ limit: '5mb' });

  app.use('/api', (req, res, next) => {
    if (req.path === '/data/bootstrap' || req.path === '/data/import') {
      parseLargeJson(req, res, next);
      return;
    }
    if (req.path === '/data/commit') {
      parseCommitJson(req, res, next);
      return;
    }
    parseSmallJson(req, res, next);
  });

  // Public auth status (reveals zero secrets, zero Firebase info, zero owner identity)
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      adminConfigured: Boolean(ENV_ADMIN_PASSCODE) || adminClaimedInMemory,
      envAdminPasscodeSet: Boolean(ENV_ADMIN_PASSCODE),
      adminIdHint: ADMIN_REG_ID,
    });
  });

  // One-time inline first-run Admin claim when ADMIN_PASSCODE env is unset
  app.post('/api/auth/admin-setup', async (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `admin_setup:${ip}`;
    if (isRateLimited(rateKey)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit lalu coba lagi.',
      });
      return;
    }

    if (ENV_ADMIN_PASSCODE) {
      res.status(403).json({
        ok: false,
        error: 'Konfigurasi Admin sudah dikunci melalui environment server.',
      });
      return;
    }

    if (adminClaimedInMemory) {
      res.status(409).json({
        ok: false,
        error: 'Akun Admin sudah dibuat. Silakan login di form Masuk.',
      });
      return;
    }

    const rawRegId = typeof req.body?.registrationId === 'string' ? req.body.registrationId : ADMIN_REG_ID;
    const regId = normalizeRegistrationId(rawRegId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (regId !== ADMIN_REG_ID) {
      recordAuthFailure(rateKey);
      res.status(400).json({
        ok: false,
        error: `ID Registrasi Admin harus "${ADMIN_REG_ID}".`,
      });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password Admin minimal 8 karakter dan maksimal 128 karakter.',
      });
      return;
    }

    let createdIdToken = '';
    try {
      const authRes = await signUpPasswordRest(adminSyntheticEmail(), password);
      createdIdToken = authRes.idToken;
      const passcodeHash = hashPasswordScrypt(password);

      await commitRest(authRes.idToken, [
        {
          type: 'set',
          docPath: `admins/${authRes.uid}`,
          data: {
            uid: authRes.uid,
            role: 'admin',
          },
          mustExist: false,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
        {
          type: 'set',
          docPath: 'adminConfig/setup',
          data: {
            adminUid: authRes.uid,
            adminRegistrationId: ADMIN_REG_ID,
            passcodeHash,
          },
          mustExist: false,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ]);

      adminClaimedInMemory = true;
      clearAuthFailure(rateKey);

      const rememberMe = req.body?.rememberMe !== false;
      const { token } = createServerSession({
        uid: authRes.uid,
        registrationId: ADMIN_REG_ID,
        displayName: 'Admin UsahaKu',
        isAdmin: true,
        rememberMe,
        fbIdToken: authRes.idToken,
        fbRefreshToken: authRes.refreshToken,
        expiresInSec: authRes.expiresInSec,
      });

      setSessionCookie(res, req, token, rememberMe);

      res.json({
        ok: true,
        token,
        rememberMe,
        user: {
          uid: authRes.uid,
          registrationId: ADMIN_REG_ID,
          displayName: 'Admin UsahaKu',
          isAdmin: true,
        },
      });
    } catch (err) {
      if (createdIdToken) {
        await deleteAuthUserRest(createdIdToken);
      }
      if (err instanceof FirestoreRestError) {
        if (err.code === 'ALREADY_REGISTERED' || err.statusCode === 409 || err.statusCode === 403) {
          adminClaimedInMemory = true;
          res.status(409).json({
            ok: false,
            adminAlreadyClaimed: true,
            error: `Akun Admin sudah aktif sebelumnya. Silakan login melalui tab Masuk menggunakan ID "${ADMIN_REG_ID}" dan password Anda.`,
          });
          return;
        }
        res.status(err.statusCode).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Gagal menyiapkan akun Admin.' });
    }
  });

  // Customer first-time activation: Registration ID + Customer-chosen Password
  app.post('/api/auth/register', async (req, res) => {
    const ip = getClientIp(req);
    const rawRegId = typeof req.body?.registrationId === 'string' ? req.body.registrationId : '';
    const regId = normalizeRegistrationId(rawRegId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `reg:${ip}:${regId || 'empty'}`;

    if (isRateLimited(`ip:${ip}`) || isRateLimited(rateKey)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan aktivasi. Silakan tunggu beberapa menit lalu coba lagi.',
      });
      return;
    }

    if (!VALID_REG_ID_RE.test(regId) || regId === ADMIN_REG_ID) {
      recordAuthFailure(`ip:${ip}`);
      res.status(400).json({
        ok: false,
        error: 'Format ID Registrasi tidak valid. Gunakan nomor registrasi resmi dari 081997525144.',
      });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password minimal 8 karakter dan maksimal 128 karakter.',
      });
      return;
    }

    let createdIdToken = '';
    try {
      const startVersion = regResetVersionCache.get(regId) ?? 0;
      let usedVersion = startVersion;
      let authRes: Awaited<ReturnType<typeof signUpPasswordRest>> | null = null;
      const maxProbeEnd = Math.min(1000, startVersion + 25);

      for (let v = startVersion; v <= maxProbeEnd; v++) {
        try {
          authRes = await signUpPasswordRest(customerSyntheticEmail(regId, v), password);
          usedVersion = v;
          break;
        } catch (signUpErr) {
          if (signUpErr instanceof FirestoreRestError && signUpErr.code === 'ALREADY_REGISTERED') {
            continue;
          }
          throw signUpErr;
        }
      }

      if (!authRes) {
        recordAuthFailure(`ip:${ip}`);
        recordAuthFailure(rateKey);
        res.status(409).json({
          ok: false,
          error: 'ID Registrasi ini sudah diaktifkan. Silakan masuk di tab Masuk.',
        });
        return;
      }

      createdIdToken = authRes.idToken;

      const regPath = `registrations/${regId}`;
      let regSnap;
      try {
        regSnap = await getDocRest(authRes.idToken, regPath);
      } catch {
        await deleteAuthUserRest(authRes.idToken);
        createdIdToken = '';
        recordAuthFailure(`ip:${ip}`);
        recordAuthFailure(rateKey);
        res.status(409).json({
          ok: false,
          error: 'ID Registrasi ini sudah diaktifkan atau tidak tersedia. Silakan masuk di tab Masuk.',
        });
        return;
      }

      if (!regSnap.exists || !regSnap.data) {
        await deleteAuthUserRest(authRes.idToken);
        createdIdToken = '';
        recordAuthFailure(`ip:${ip}`);
        recordAuthFailure(rateKey);
        res.status(404).json({
          ok: false,
          error: 'ID Registrasi tidak terdaftar. Periksa kembali nomor dari 081997525144.',
        });
        return;
      }

      const regData = regSnap.data;
      if (regData.status === 'revoked') {
        await deleteAuthUserRest(authRes.idToken);
        createdIdToken = '';
        res.status(403).json({
          ok: false,
          error: 'ID Registrasi ini saat ini dinonaktifkan. Silakan hubungi 081997525144.',
        });
        return;
      }

      if (regData.status !== 'pending' || String(regData.claimedByUid || '') !== '') {
        await deleteAuthUserRest(authRes.idToken);
        createdIdToken = '';
        res.status(409).json({
          ok: false,
          error: 'ID Registrasi ini sudah diaktifkan. Silakan masuk di tab Masuk.',
        });
        return;
      }

      const expectedVersion = normalizeResetVersion(regData.resetVersion);
      setCachedResetVersion(regId, expectedVersion);

      if (expectedVersion !== usedVersion) {
        await deleteAuthUserRest(authRes.idToken);
        createdIdToken = '';
        authRes = await signUpPasswordRest(customerSyntheticEmail(regId, expectedVersion), password);
        createdIdToken = authRes.idToken;
        usedVersion = expectedVersion;
      }

      const plan = regData.plan === 'personal' ? 'personal' : 'pro';
      const buyerLabel = clip(regData.buyerLabel, 100, 'Pemilik Usaha');
      const rawWorkspace =
        typeof regData.workspaceUid === 'string' ? regData.workspaceUid.trim() : '';
      const targetWorkspaceUid =
        rawWorkspace && VALID_ID_RE.test(rawWorkspace) ? rawWorkspace : authRes.uid;

      await commitRest(authRes.idToken, [
        {
          type: 'update',
          docPath: regPath,
          data: {
            status: 'active',
            claimedByUid: authRes.uid,
            passwordSet: true,
          },
          serverTimestampFields: ['claimedAt', 'updatedAt'],
        },
        {
          type: 'set',
          docPath: `accessGrants/${authRes.uid}`,
          data: {
            ownerId: authRes.uid,
            registrationId: regId,
            grantedBy: 'registration',
            plan,
            status: 'active',
            workspaceUid: targetWorkspaceUid,
          },
          mustExist: false,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ]);

      clearAuthFailure(`ip:${ip}`);
      clearAuthFailure(rateKey);

      const rememberMe = req.body?.rememberMe !== false;
      const { token } = createServerSession({
        uid: authRes.uid,
        workspaceUid: targetWorkspaceUid,
        registrationId: regId,
        resetVersion: expectedVersion,
        displayName: buyerLabel,
        isAdmin: false,
        rememberMe,
        fbIdToken: authRes.idToken,
        fbRefreshToken: authRes.refreshToken,
        expiresInSec: authRes.expiresInSec,
      });

      setSessionCookie(res, req, token, rememberMe);

      res.json({
        ok: true,
        token,
        rememberMe,
        user: {
          uid: authRes.uid,
          registrationId: regId,
          displayName: buyerLabel,
          isAdmin: false,
        },
      });
    } catch (err) {
      if (createdIdToken) {
        await deleteAuthUserRest(createdIdToken);
      }
      recordAuthFailure(`ip:${ip}`);
      recordAuthFailure(rateKey);
      if (err instanceof FirestoreRestError) {
        res.status(err.statusCode).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Gagal mengaktifkan ID Registrasi.' });
    }
  });

  // Login for both Admin and Customer using Registration ID + Password
  app.post('/api/auth/login', async (req, res) => {
    const ip = getClientIp(req);
    const rawRegId = typeof req.body?.registrationId === 'string' ? req.body.registrationId : '';
    const regId = normalizeRegistrationId(rawRegId);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `login:${ip}:${regId || 'empty'}`;

    if (isRateLimited(`ip:${ip}`) || isRateLimited(rateKey)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan masuk gagal. Silakan tunggu beberapa menit lalu coba lagi.',
      });
      return;
    }

    if (!VALID_REG_ID_RE.test(regId) || !password || password.length > 128) {
      recordAuthFailure(`ip:${ip}`);
      res.status(400).json({
        ok: false,
        error: 'Masukkan ID Registrasi dan Password Anda dengan benar.',
      });
      return;
    }

    try {
      // Admin login path
      if (regId === ADMIN_REG_ID) {
        let authRes;
        if (ENV_ADMIN_PASSCODE) {
          if (!timingSafeEqualsText(password, ENV_ADMIN_PASSCODE)) {
            recordAuthFailure(`ip:${ip}`);
            recordAuthFailure(rateKey);
            res.status(401).json({ ok: false, error: 'ID Registrasi atau password Admin salah.' });
            return;
          }
          const fbPass = deriveEnvAdminFbPassword(ENV_ADMIN_PASSCODE);
          try {
            authRes = await signInPasswordRest(adminSyntheticEmail(), fbPass);
            const adminDoc = await getDocRest(authRes.idToken, `admins/${authRes.uid}`);
            if (!adminDoc.exists || adminDoc.data?.role !== 'admin') {
              await commitRest(authRes.idToken, [
                {
                  type: 'set',
                  docPath: `admins/${authRes.uid}`,
                  data: { uid: authRes.uid, role: 'admin' },
                  mustExist: false,
                  serverTimestampFields: ['createdAt', 'updatedAt'],
                },
                {
                  type: 'set',
                  docPath: 'adminConfig/setup',
                  data: {
                    adminUid: authRes.uid,
                    adminRegistrationId: ADMIN_REG_ID,
                    passcodeHash: hashPasswordScrypt(ENV_ADMIN_PASSCODE),
                  },
                  mustExist: false,
                  serverTimestampFields: ['createdAt', 'updatedAt'],
                },
              ]);
            }
          } catch (signInErr) {
            if (signInErr instanceof FirestoreRestError && signInErr.code === 'INVALID_CREDENTIALS') {
              authRes = await signUpPasswordRest(adminSyntheticEmail(), fbPass);
              await commitRest(authRes.idToken, [
                {
                  type: 'set',
                  docPath: `admins/${authRes.uid}`,
                  data: { uid: authRes.uid, role: 'admin' },
                  mustExist: false,
                  serverTimestampFields: ['createdAt', 'updatedAt'],
                },
                {
                  type: 'set',
                  docPath: 'adminConfig/setup',
                  data: {
                    adminUid: authRes.uid,
                    adminRegistrationId: ADMIN_REG_ID,
                    passcodeHash: hashPasswordScrypt(ENV_ADMIN_PASSCODE),
                  },
                  mustExist: false,
                  serverTimestampFields: ['createdAt', 'updatedAt'],
                },
              ]);
            } else {
              throw signInErr;
            }
          }
        } else {
          authRes = await signInPasswordRest(adminSyntheticEmail(), password);
          const adminDoc = await getDocRest(authRes.idToken, `admins/${authRes.uid}`);
          if (!adminDoc.exists || adminDoc.data?.role !== 'admin') {
            recordAuthFailure(`ip:${ip}`);
            recordAuthFailure(rateKey);
            res.status(403).json({ ok: false, error: 'Akun ini tidak memiliki hak akses Admin.' });
            return;
          }
          const configDoc = await getDocRest(authRes.idToken, 'adminConfig/setup');
          if (configDoc.exists && typeof configDoc.data?.passcodeHash === 'string') {
            if (!verifyPasswordScrypt(password, configDoc.data.passcodeHash)) {
              recordAuthFailure(`ip:${ip}`);
              recordAuthFailure(rateKey);
              res.status(401).json({ ok: false, error: 'Password Admin tidak valid.' });
              return;
            }
          }
        }

        adminClaimedInMemory = true;
        clearAuthFailure(`ip:${ip}`);
        clearAuthFailure(rateKey);

        const rememberMe = req.body?.rememberMe !== false;
        const { token } = createServerSession({
          uid: authRes.uid,
          registrationId: ADMIN_REG_ID,
          displayName: 'Admin UsahaKu',
          isAdmin: true,
          rememberMe,
          fbIdToken: authRes.idToken,
          fbRefreshToken: authRes.refreshToken,
          expiresInSec: authRes.expiresInSec,
        });

        setSessionCookie(res, req, token, rememberMe);

        res.json({
          ok: true,
          token,
          rememberMe,
          user: {
            uid: authRes.uid,
            registrationId: ADMIN_REG_ID,
            displayName: 'Admin UsahaKu',
            isAdmin: true,
          },
        });
        return;
      }

      // Customer login path (supports in-place resetVersion credentials)
      type VersionAttemptResult =
        | {
            kind: 'ok';
            authRes: Awaited<ReturnType<typeof signInPasswordRest>>;
            regData: Record<string, unknown>;
            grantData: Record<string, unknown>;
            version: number;
          }
        | { kind: 'disabled'; message: string }
        | { kind: 'revoked_or_stale' }
        | { kind: 'invalid_creds' };

      const attemptCustomerVersionLogin = async (
        version: number
      ): Promise<VersionAttemptResult> => {
        let authRes: Awaited<ReturnType<typeof signInPasswordRest>>;
        try {
          authRes = await signInPasswordRest(customerSyntheticEmail(regId, version), password);
        } catch (signInErr) {
          if (
            signInErr instanceof FirestoreRestError &&
            (signInErr.code === 'INVALID_CREDENTIALS' || signInErr.code === 'USER_DISABLED')
          ) {
            return { kind: 'invalid_creds' };
          }
          throw signInErr;
        }

        let regSnap: Awaited<ReturnType<typeof getDocRest>> | null = null;
        let grantSnap: Awaited<ReturnType<typeof getDocRest>> | null = null;
        try {
          [regSnap, grantSnap] = await Promise.all([
            getDocRest(authRes.idToken, `registrations/${regId}`),
            getDocRest(authRes.idToken, `accessGrants/${authRes.uid}`),
          ]);
        } catch {
          return { kind: 'revoked_or_stale' };
        }

        if (!regSnap.exists || !regSnap.data) {
          return { kind: 'revoked_or_stale' };
        }

        const docVersion = normalizeResetVersion(regSnap.data.resetVersion);
        if (regSnap.data.claimedByUid !== authRes.uid || docVersion !== version) {
          return { kind: 'revoked_or_stale' };
        }

        if (regSnap.data.status !== 'active') {
          return {
            kind: 'disabled',
            message: 'Akses ID Registrasi ini sedang dinonaktifkan atau belum aktif.',
          };
        }

        if (!grantSnap.exists || !grantSnap.data || grantSnap.data.status !== 'active') {
          return {
            kind: 'disabled',
            message: 'Hak akses untuk ID Registrasi ini sedang dinonaktifkan. Hubungi 081997525144 untuk mengaktifkan kembali.',
          };
        }

        return {
          kind: 'ok',
          authRes,
          regData: regSnap.data,
          grantData: grantSnap.data,
          version,
        };
      };

      const cachedVersion = regResetVersionCache.get(regId);
      const primaryVersion = typeof cachedVersion === 'number' ? cachedVersion : 0;
      let matchedOk: Extract<VersionAttemptResult, { kind: 'ok' }> | null = null;
      let matchedDisabled: Extract<VersionAttemptResult, { kind: 'disabled' }> | null = null;
      let sawStaleCredential = false;

      const primaryRes = await attemptCustomerVersionLogin(primaryVersion);
      if (primaryRes.kind === 'ok') {
        matchedOk = primaryRes;
      } else if (primaryRes.kind === 'disabled') {
        matchedDisabled = primaryRes;
      } else {
        if (primaryRes.kind === 'revoked_or_stale') {
          sawStaleCredential = true;
        }

        const probeRounds: number[][] =
          typeof cachedVersion === 'number'
            ? [[Math.min(1000, cachedVersion + 1)]]
            : [
                [1, 2, 3],
                [4, 5, 6],
              ];

        for (const round of probeRounds) {
          const roundResults = await Promise.all(
            round.map((v) => attemptCustomerVersionLogin(v))
          );
          for (const r of roundResults) {
            if (r.kind === 'ok') {
              matchedOk = r;
              break;
            }
            if (r.kind === 'disabled' && !matchedDisabled) {
              matchedDisabled = r;
            }
            if (r.kind === 'revoked_or_stale') {
              sawStaleCredential = true;
            }
          }
          if (matchedOk || matchedDisabled) break;
        }
      }

      if (matchedDisabled) {
        res.status(403).json({
          ok: false,
          error: matchedDisabled.message,
        });
        return;
      }

      if (!matchedOk) {
        recordAuthFailure(`ip:${ip}`);
        recordAuthFailure(rateKey);
        res.status(401).json({
          ok: false,
          error: sawStaleCredential
            ? 'Password lama sudah direset. Masuk dengan password baru Anda atau buka tab "Buat Password" jika belum membuatnya.'
            : 'ID Registrasi atau password salah, atau ID belum diaktifkan.',
        });
        return;
      }

      const { authRes, regData, grantData, version } = matchedOk;
      setCachedResetVersion(regId, version);
      clearAuthFailure(`ip:${ip}`);
      clearAuthFailure(rateKey);

      const buyerLabel = clip(regData.buyerLabel, 100, 'Pemilik Usaha');
      const rawWorkspace =
        typeof grantData.workspaceUid === 'string' ? grantData.workspaceUid.trim() : '';
      const targetWorkspaceUid =
        rawWorkspace && VALID_ID_RE.test(rawWorkspace) ? rawWorkspace : authRes.uid;
      const rememberMe = req.body?.rememberMe !== false;
      const { token } = createServerSession({
        uid: authRes.uid,
        workspaceUid: targetWorkspaceUid,
        registrationId: regId,
        resetVersion: version,
        displayName: buyerLabel,
        isAdmin: false,
        rememberMe,
        fbIdToken: authRes.idToken,
        fbRefreshToken: authRes.refreshToken,
        expiresInSec: authRes.expiresInSec,
      });

      setSessionCookie(res, req, token, rememberMe);

      res.json({
        ok: true,
        token,
        rememberMe,
        user: {
          uid: authRes.uid,
          registrationId: regId,
          displayName: buyerLabel,
          isAdmin: false,
        },
      });
    } catch (err) {
      recordAuthFailure(`ip:${ip}`);
      recordAuthFailure(rateKey);
      if (err instanceof FirestoreRestError) {
        res.status(err.statusCode).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Gagal memverifikasi login.' });
    }
  });

  // Authenticated user/admin password update
  app.post('/api/auth/change-password', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const ip = getClientIp(req);
    const rateKey = `pw:${ip}:${authUser.uid}`;
    if (isRateLimited(rateKey)) {
      res.status(429).json({
        ok: false,
        error: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit.',
      });
      return;
    }

    if (authUser.isAdmin && ENV_ADMIN_PASSCODE) {
      res.status(403).json({
        ok: false,
        error: 'Password Admin diatur via environment server (ADMIN_PASSCODE).',
      });
      return;
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password lama wajib diisi dan password baru minimal 8 karakter.',
      });
      return;
    }

    const internalEmail = authUser.isAdmin
      ? adminSyntheticEmail()
      : customerSyntheticEmail(authUser.registrationId, authUser.resetVersion);

    try {
      const verified = await signInPasswordRest(internalEmail, currentPassword);
      const updated = await updatePasswordRest(verified.idToken, newPassword);

      if (authUser.isAdmin) {
        await commitRest(updated.idToken, [
          {
            type: 'update',
            docPath: 'adminConfig/setup',
            data: {
              passcodeHash: hashPasswordScrypt(newPassword),
            },
            serverTimestampFields: ['updatedAt'],
          },
        ]);
      }

      // Revoke all existing sessions for this uid and rotate into a fresh session token
      for (const [sid, sess] of sessions.entries()) {
        if (sess.uid === authUser.uid) {
          sessions.delete(sid);
        }
      }
      const { token: rotatedToken } = createServerSession({
        uid: authUser.uid,
        workspaceUid: authUser.workspaceUid,
        registrationId: authUser.registrationId,
        resetVersion: authUser.resetVersion,
        displayName: authUser.displayName,
        isAdmin: authUser.isAdmin,
        rememberMe: authUser.rememberMe,
        fbIdToken: updated.idToken,
        fbRefreshToken: updated.refreshToken,
        expiresInSec: updated.expiresInSec,
      });

      setSessionCookie(res, req, rotatedToken, authUser.rememberMe);
      clearAuthFailure(rateKey);
      res.json({ ok: true, token: rotatedToken });
    } catch (err) {
      recordAuthFailure(rateKey);
      if (err instanceof FirestoreRestError) {
        res.status(err.statusCode).json({ ok: false, error: err.message });
        return;
      }
      res.status(500).json({ ok: false, error: 'Gagal memperbarui password.' });
    }
  });

  // Auto-resume active HttpOnly cookie session on app open / refresh
  app.get('/api/auth/resume', async (req, res) => {
    const { rawToken } = extractSessionToken(req);
    const hasCookie = Boolean(parseCookieValue(req, SESSION_COOKIE_NAME));
    if (!rawToken) {
      res.json({ authenticated: false });
      return;
    }

    const sessionId = verifySignedSessionId(rawToken);
    if (!sessionId) {
      if (hasCookie) clearSessionCookie(res, req);
      res.json({ authenticated: false });
      return;
    }

    const session = sessions.get(sessionId);
    if (!session || session.expiresAt <= Date.now()) {
      if (session) sessions.delete(sessionId);
      if (hasCookie) clearSessionCookie(res, req);
      res.json({ authenticated: false });
      return;
    }

    try {
      const idToken = await ensureFreshSessionToken(session);
      if (session.isAdmin) {
        const adminDoc = await getDocRest(idToken, `admins/${session.uid}`);
        if (!adminDoc.exists || adminDoc.data?.role !== 'admin') {
          sessions.delete(sessionId);
          if (hasCookie) clearSessionCookie(res, req);
          res.json({ authenticated: false });
          return;
        }
      } else {
        const grantDoc = await getDocRest(idToken, `accessGrants/${session.uid}`);
        if (!grantDoc.exists || !grantDoc.data || grantDoc.data.status !== 'active') {
          sessions.delete(sessionId);
          if (hasCookie) clearSessionCookie(res, req);
          res.json({ authenticated: false });
          return;
        }
      }

      session.lastAccessVerifiedAt = Date.now();
      const resumedToken = signSessionToken(session.sessionId);
      if (session.rememberMe) {
        session.expiresAt = Date.now() + REMEMBER_SESSION_TTL_MS;
        setSessionCookie(res, req, resumedToken, true);
      }

      res.json({
        authenticated: true,
        rememberMe: session.rememberMe,
        token: resumedToken,
        user: {
          uid: session.uid,
          registrationId: session.registrationId,
          displayName: session.displayName,
          isAdmin: session.isAdmin,
        },
      });
    } catch {
      sessions.delete(sessionId);
      if (hasCookie) clearSessionCookie(res, req);
      res.json({ authenticated: false });
    }
  });

  // Logout (invalidates server session immediately & clears HttpOnly cookie)
  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization || '';
    const bearerToken = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() || '';
    const cookieToken = parseCookieValue(req, SESSION_COOKIE_NAME);
    for (const candidate of [bearerToken, cookieToken]) {
      if (!candidate) continue;
      const sessionId = verifySignedSessionId(candidate);
      if (sessionId) {
        sessions.delete(sessionId);
      }
    }
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  const fetchAdminRegistrationsList = async (idToken: string) => {
    const regRows = await runQueryRest(idToken, '', 'registrations');
    return regRows
      .map(({ id, data: val }) => {
        const rawReg = String(val.registrationId || id);
        const registrationId = normalizeRegistrationId(rawReg) || rawReg;
        const resetVersion = normalizeResetVersion(val.resetVersion);
        setCachedResetVersion(registrationId, resetVersion);
        return {
          registrationId,
          plan: val.plan === 'personal' ? 'personal' : 'pro',
          status:
            val.status === 'active' || val.status === 'revoked' ? val.status : 'pending',
          buyerLabel: String(val.buyerLabel || ''),
          claimedByUid: String(val.claimedByUid || ''),
          passwordSet: Boolean(val.passwordSet),
          workspaceUid: typeof val.workspaceUid === 'string' ? val.workspaceUid : '',
          resetVersion,
          createdAt: tsIso(val.createdAt),
          claimedAt: tsIso(val.claimedAt),
          updatedAt: tsIso(val.updatedAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  // Session & Registration Access Verification (+ Admin Registration List)
  app.get('/api/session', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    try {
      if (authUser.isAdmin) {
        const adminRegistrations = await fetchAdminRegistrationsList(authUser.idToken);

        res.json({
          user: {
            uid: authUser.uid,
            registrationId: authUser.registrationId,
            displayName: authUser.displayName,
            isAdmin: true,
          },
          isAdmin: true,
          accessGrant: null,
          adminRegistrations,
        });
        return;
      }

      const grantSnap = await getDocRest(authUser.idToken, `accessGrants/${authUser.uid}`);
      const accessGrant =
        grantSnap.exists && grantSnap.data
          ? {
              ownerId: String(grantSnap.data.ownerId || authUser.uid),
              registrationId: String(grantSnap.data.registrationId || authUser.registrationId),
              grantedBy: grantSnap.data.grantedBy === 'admin' ? 'admin' : 'registration',
              plan: grantSnap.data.plan === 'personal' ? 'personal' : 'pro',
              status: grantSnap.data.status === 'revoked' ? 'revoked' : 'active',
              workspaceUid:
                typeof grantSnap.data.workspaceUid === 'string' &&
                VALID_ID_RE.test(grantSnap.data.workspaceUid)
                  ? grantSnap.data.workspaceUid
                  : authUser.workspaceUid,
              createdAt: tsIso(grantSnap.data.createdAt),
              updatedAt: tsIso(grantSnap.data.updatedAt),
            }
          : null;

      res.json({
        user: {
          uid: authUser.uid,
          registrationId: authUser.registrationId,
          displayName: authUser.displayName,
          isAdmin: false,
        },
        isAdmin: false,
        accessGrant,
        adminRegistrations: [],
      });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Admin: Create Registration IDs (Batch Random or Single Custom ID)
  app.post('/api/admin/registrations', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (!authUser.isAdmin) {
      res.status(403).json({ ok: false, error: 'Hanya admin yang dapat membuat nomor registrasi.' });
      return;
    }

    try {
      const plan = req.body?.plan === 'personal' ? 'personal' : 'pro';
      const buyerLabel = clip(req.body?.buyerLabel, 120, 'Pelanggan UsahaKu');
      const customRaw = typeof req.body?.customRegistrationId === 'string' ? req.body.customRegistrationId : '';
      const customId = customRaw.trim() ? normalizeRegistrationId(customRaw) : '';

      const existingRows = await runQueryRest(authUser.idToken, '', 'registrations');
      const existingSet = new Set<string>();
      for (const r of existingRows) {
        existingSet.add(normalizeRegistrationId(r.id));
        if (typeof r.data.registrationId === 'string') {
          existingSet.add(normalizeRegistrationId(r.data.registrationId));
        }
      }
      const newIds: string[] = [];

      if (customId) {
        if (!VALID_REG_ID_RE.test(customId) || customId === ADMIN_REG_ID) {
          res.status(400).json({
            ok: false,
            error: 'ID Registrasi kustom harus 4-64 karakter (huruf/angka/tanda hubung) dan bukan ID Admin.',
          });
          return;
        }
        if (existingSet.has(customId)) {
          res.status(409).json({
            ok: false,
            error: `ID Registrasi "${customId}" sudah ada.`,
          });
          return;
        }
        newIds.push(customId);
      } else {
        const count = Math.min(50, Math.max(1, Math.floor(Number(req.body?.count) || 1)));
        while (newIds.length < count) {
          const candidate = generateRegistrationIdServer('REG');
          if (!existingSet.has(candidate) && candidate !== ADMIN_REG_ID) {
            existingSet.add(candidate);
            newIds.push(candidate);
          }
        }
      }

      const writes: RestWriteSpec[] = newIds.map((regId, idx) => ({
        type: 'set',
        docPath: `registrations/${regId}`,
        data: {
          registrationId: regId,
          plan,
          status: 'pending',
          buyerLabel: clip(
            newIds.length > 1 ? `${buyerLabel} #${idx + 1}` : buyerLabel,
            120,
            'Pelanggan UsahaKu'
          ),
          claimedByUid: '',
          passwordSet: false,
          workspaceUid: '',
          resetVersion: 0,
        },
        mustExist: false,
        serverTimestampFields: ['createdAt', 'claimedAt', 'updatedAt'],
      }));

      await commitRest(authUser.idToken, writes);
      for (const id of newIds) {
        setCachedResetVersion(id, 0);
      }
      const adminRegistrations = await fetchAdminRegistrationsList(authUser.idToken);
      res.json({ ok: true, registrationIds: newIds, adminRegistrations });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Admin: Update Registration Status (Revoke / Restore)
  app.patch(
    '/api/admin/registrations/:regId',
    requireVerifiedAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      if (!authUser.isAdmin) {
        res.status(403).json({ ok: false, error: 'Hanya Admin yang dapat mengubah status ID Registrasi.' });
        return;
      }

      const rawParam = String(req.params.regId || '').trim();
      const regId = normalizeRegistrationId(rawParam);
      const nextStatus = req.body?.status;
      if (!VALID_REG_ID_RE.test(regId) || (nextStatus !== 'active' && nextStatus !== 'revoked')) {
        res.status(400).json({ ok: false, error: 'Parameter status tidak valid.' });
        return;
      }

      try {
        const regRows = await runQueryRest(authUser.idToken, '', 'registrations');
        const matchedDocs = new Map<string, Record<string, unknown>>();
        for (const row of regRows) {
          const rowRegNorm = normalizeRegistrationId(String(row.data.registrationId || ''));
          if (
            row.id === regId ||
            row.id === rawParam ||
            normalizeRegistrationId(row.id) === regId ||
            rowRegNorm === regId
          ) {
            matchedDocs.set(row.id, row.data);
          }
        }
        if (matchedDocs.size === 0) {
          const directSnap = await getDocRest(authUser.idToken, `registrations/${regId}`);
          if (directSnap.exists && directSnap.data) {
            matchedDocs.set(directSnap.id, directSnap.data);
          }
        }

        if (matchedDocs.size === 0) {
          res.status(404).json({ ok: false, error: `ID Registrasi "${regId}" tidak ditemukan.` });
          return;
        }

        const writes: RestWriteSpec[] = [];
        const claimedUids = new Set<string>();

        for (const [docId, docData] of matchedDocs.entries()) {
          const claimedByUid = String(docData.claimedByUid || '').trim();
          if (claimedByUid && VALID_ID_RE.test(claimedByUid)) {
            claimedUids.add(claimedByUid);
          }
          const resolvedStatus =
            nextStatus === 'active' && !claimedByUid ? 'pending' : nextStatus;
          writes.push({
            type: 'update',
            docPath: `registrations/${docId}`,
            data: { status: resolvedStatus },
            serverTimestampFields: ['updatedAt'],
          });
        }

        const grantRows = await runQueryRest(authUser.idToken, '', 'accessGrants');
        for (const grantRow of grantRows) {
          const grantRegNorm = normalizeRegistrationId(String(grantRow.data.registrationId || ''));
          if (claimedUids.has(grantRow.id) || grantRegNorm === regId) {
            const shouldEnable = nextStatus === 'active' && claimedUids.has(grantRow.id);
            writes.push({
              type: 'update',
              docPath: `accessGrants/${grantRow.id}`,
              data: { status: shouldEnable ? 'active' : 'revoked' },
              serverTimestampFields: ['updatedAt'],
            });
          }
        }

        if (nextStatus === 'revoked') {
          for (const [sid, sess] of sessions.entries()) {
            if (sess.registrationId === regId || claimedUids.has(sess.uid)) {
              sessions.delete(sid);
            }
          }
        }

        await commitRest(authUser.idToken, writes);
        const adminRegistrations = await fetchAdminRegistrationsList(authUser.idToken);
        res.json({ ok: true, adminRegistrations });
      } catch (err) {
        sendErrorResponse(res, err);
      }
    }
  );

  // Admin: Delete Registration ID & Associated Access Grants Completely From Firestore
  app.delete(
    '/api/admin/registrations/:regId',
    requireVerifiedAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      if (!authUser.isAdmin) {
        res.status(403).json({ ok: false, error: 'Hanya Admin yang dapat menghapus ID Registrasi.' });
        return;
      }

      const rawParam = String(req.params.regId || '').trim();
      const regId = normalizeRegistrationId(rawParam);
      if (!VALID_REG_ID_RE.test(regId)) {
        res.status(400).json({ ok: false, error: 'Format ID Registrasi tidak valid.' });
        return;
      }

      try {
        const regRows = await runQueryRest(authUser.idToken, '', 'registrations');
        const matchedRegDocs = new Map<string, Record<string, unknown>>();
        for (const row of regRows) {
          const rowRegNorm = normalizeRegistrationId(String(row.data.registrationId || ''));
          if (
            row.id === regId ||
            row.id === rawParam ||
            normalizeRegistrationId(row.id) === regId ||
            rowRegNorm === regId
          ) {
            matchedRegDocs.set(row.id, row.data);
          }
        }

        const directPaths = [`registrations/${regId}`];
        if (VALID_ID_RE.test(rawParam) && rawParam !== regId) {
          directPaths.push(`registrations/${rawParam}`);
        }
        for (const p of directPaths) {
          const snap = await getDocRest(authUser.idToken, p);
          if (snap.exists && snap.data && !matchedRegDocs.has(snap.id)) {
            matchedRegDocs.set(snap.id, snap.data);
          }
        }

        if (matchedRegDocs.size === 0) {
          res.status(404).json({ ok: false, error: `ID Registrasi "${regId}" tidak ditemukan di database.` });
          return;
        }

        const claimedUids = new Set<string>();
        const writes: RestWriteSpec[] = [];

        for (const [docId, docData] of matchedRegDocs.entries()) {
          const claimedByUid = String(docData.claimedByUid || '').trim();
          if (claimedByUid && VALID_ID_RE.test(claimedByUid)) {
            claimedUids.add(claimedByUid);
          }
          writes.push({ type: 'delete', docPath: `registrations/${docId}` });
        }

        const grantRows = await runQueryRest(authUser.idToken, '', 'accessGrants');
        const grantDeleteIds = new Set<string>();
        for (const grantRow of grantRows) {
          const grantRegNorm = normalizeRegistrationId(String(grantRow.data.registrationId || ''));
          if (claimedUids.has(grantRow.id) || grantRegNorm === regId) {
            grantDeleteIds.add(grantRow.id);
          }
        }
        for (const uid of claimedUids) {
          if (!grantDeleteIds.has(uid)) {
            const directGrant = await getDocRest(authUser.idToken, `accessGrants/${uid}`);
            if (directGrant.exists) {
              grantDeleteIds.add(uid);
            }
          }
        }
        for (const grantId of grantDeleteIds) {
          writes.push({ type: 'delete', docPath: `accessGrants/${grantId}` });
        }

        try {
          const legacyLicense = await getDocRest(authUser.idToken, `licenses/${regId}`);
          if (legacyLicense.exists) {
            writes.push({ type: 'delete', docPath: `licenses/${regId}` });
          }
        } catch {
          // ignore if legacy licenses collection is inaccessible
        }

        for (const [sid, sess] of sessions.entries()) {
          if (sess.registrationId === regId || claimedUids.has(sess.uid)) {
            sessions.delete(sid);
          }
        }

        await commitRest(authUser.idToken, writes);
        regResetVersionCache.delete(regId);

        const adminRegistrations = await fetchAdminRegistrationsList(authUser.idToken);
        res.json({
          ok: true,
          deletedIds: Array.from(matchedRegDocs.keys()),
          deletedGrantCount: grantDeleteIds.size,
          adminRegistrations,
        });
      } catch (err) {
        sendErrorResponse(res, err);
      }
    }
  );

  // Admin: Reset Forgotten Password In-Place (Same Registration ID & Preserved Workspace Data)
  app.post(
    '/api/admin/registrations/:regId/reset',
    requireVerifiedAuth,
    async (req: AuthenticatedRequest, res) => {
      const authUser = req.authUser!;
      if (!authUser.isAdmin) {
        res.status(403).json({ ok: false, error: 'Hanya Admin yang dapat mereset password.' });
        return;
      }

      const rawParam = String(req.params.regId || '').trim();
      const regId = normalizeRegistrationId(rawParam);
      if (!VALID_REG_ID_RE.test(regId) || regId === ADMIN_REG_ID) {
        res.status(400).json({ ok: false, error: 'ID Registrasi tidak valid.' });
        return;
      }

      try {
        let targetDocId = regId;
        let regSnap = await getDocRest(authUser.idToken, `registrations/${regId}`);
        if (!regSnap.exists || !regSnap.data) {
          const regRows = await runQueryRest(authUser.idToken, '', 'registrations');
          const found = regRows.find(
            (row) =>
              row.id === rawParam ||
              normalizeRegistrationId(row.id) === regId ||
              normalizeRegistrationId(String(row.data.registrationId || '')) === regId
          );
          if (found) {
            targetDocId = found.id;
            regSnap = { exists: true, id: found.id, data: found.data };
          }
        }

        if (!regSnap.exists || !regSnap.data) {
          res.status(404).json({ ok: false, error: 'ID Registrasi tidak ditemukan.' });
          return;
        }

        const regPath = `registrations/${targetDocId}`;
        const currentStatus = String(regSnap.data.status || 'pending');
        const claimedByUid = String(regSnap.data.claimedByUid || '').trim();
        const currentVersion = normalizeResetVersion(regSnap.data.resetVersion);

        if (currentStatus === 'pending' && !claimedByUid) {
          res.status(400).json({
            ok: false,
            error: 'ID Registrasi ini belum memiliki password dan sudah siap dipakai untuk buat password baru.',
          });
          return;
        }

        if (claimedByUid && currentVersion >= 1000) {
          res.status(400).json({
            ok: false,
            error: 'Batas maksimal reset password untuk ID ini telah tercapai.',
          });
          return;
        }

        let targetWorkspaceUid =
          typeof regSnap.data.workspaceUid === 'string' &&
          VALID_ID_RE.test(regSnap.data.workspaceUid)
            ? regSnap.data.workspaceUid
            : '';

        if (!targetWorkspaceUid && claimedByUid && VALID_ID_RE.test(claimedByUid)) {
          const grantSnap = await getDocRest(authUser.idToken, `accessGrants/${claimedByUid}`);
          if (
            grantSnap.exists &&
            typeof grantSnap.data?.workspaceUid === 'string' &&
            VALID_ID_RE.test(grantSnap.data.workspaceUid)
          ) {
            targetWorkspaceUid = grantSnap.data.workspaceUid;
          } else {
            targetWorkspaceUid = claimedByUid;
          }
        }

        const nextResetVersion = claimedByUid ? currentVersion + 1 : currentVersion;

        const writes: RestWriteSpec[] = [
          {
            type: 'update',
            docPath: regPath,
            data: {
              status: 'pending',
              claimedByUid: '',
              passwordSet: false,
              workspaceUid: targetWorkspaceUid,
              resetVersion: nextResetVersion,
            },
            serverTimestampFields: ['updatedAt'],
          },
        ];

        if (claimedByUid && VALID_ID_RE.test(claimedByUid)) {
          const grantPath = `accessGrants/${claimedByUid}`;
          const grantSnap = await getDocRest(authUser.idToken, grantPath);
          if (
            grantSnap.exists &&
            normalizeRegistrationId(String(grantSnap.data?.registrationId || '')) === regId
          ) {
            writes.push({
              type: 'update',
              docPath: grantPath,
              data: {
                status: 'revoked',
              },
              serverTimestampFields: ['updatedAt'],
            });
          }
        }

        for (const [sid, sess] of sessions.entries()) {
          if (
            (claimedByUid && sess.uid === claimedByUid) ||
            sess.registrationId === regId
          ) {
            sessions.delete(sid);
          }
        }

        await commitRest(authUser.idToken, writes);
        setCachedResetVersion(regId, nextResetVersion);
        const adminRegistrations = await fetchAdminRegistrationsList(authUser.idToken);
        res.json({
          ok: true,
          registrationId: regId,
          resetVersion: nextResetVersion,
          workspacePreserved: Boolean(targetWorkspaceUid),
          adminRegistrations,
        });
      } catch (err) {
        sendErrorResponse(res, err);
      }
    }
  );

  // Load All User Business Data via Server Proxy
  app.get('/api/data', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const dataUid = authUser.workspaceUid || authUser.uid;
    try {
      const profileSnap = await getDocRest(authUser.idToken, `users/${dataUid}/profile/business`);
      if (!profileSnap.exists || !profileSnap.data) {
        res.json({ profileExists: false, data: null });
        return;
      }

      const [
        productsRows,
        stockHistoryRows,
        salesRows,
        customersRows,
        debtRecordsRows,
        suppliersRows,
        purchasesRows,
        financeRows,
        ordersRows,
        notesRows,
      ] = await Promise.all(
        USER_DATA_COLLECTIONS.map((col) =>
          runQueryRest(authUser.idToken, `users/${dataUid}`, col, dataUid)
        )
      );

      const pd = profileSnap.data;
      const data = {
        version: '1.0.0',
        lastUpdated: tsIso(pd.updatedAt),
        profile: {
          namaUsaha: String(pd.namaUsaha || 'Usaha Saya'),
          taglineUsaha: String(pd.taglineUsaha || ''),
          kategoriUsaha: String(pd.kategoriUsaha || 'UMKM'),
          alamat: String(pd.alamat || ''),
          telepon: String(pd.telepon || ''),
          namaPemilik: String(pd.namaPemilik || authUser.displayName || 'Pemilik Usaha'),
          emailPemilik: String(pd.emailPemilik || ''),
          avatarUrl: sanitizeSafeUrlServer(pd.avatarUrl, DEFAULT_AVATAR_URL),
          mataUang: 'IDR',
          batasStokMenipisDefault:
            typeof pd.batasStokMenipisDefault === 'number' ? pd.batasStokMenipisDefault : 5,
        },
        products: productsRows
          .map(({ id, data: d }) => ({
            id,
            sku: String(d.sku || ''),
            nama: String(d.nama || ''),
            kategori: String(d.kategori || 'Umum'),
            hargaModal: Number(d.hargaModal || 0),
            hargaJual: Number(d.hargaJual || 0),
            stok: Number(d.stok || 0),
            stokMinimum: Number(d.stokMinimum || 0),
            satuan: String(d.satuan || 'pcs'),
            createdAt: tsIso(d.createdAt),
            updatedAt: tsIso(d.updatedAt),
          }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        stockHistory: stockHistoryRows
          .map(({ id, data: d }) => ({
            id,
            productId: String(d.productId || ''),
            productName: String(d.productName || ''),
            tipe: String(d.tipe || 'penyesuaian'),
            jumlah: Number(d.jumlah || 0),
            stokSebelum: Number(d.stokSebelum || 0),
            stokSesudah: Number(d.stokSesudah || 0),
            referensi: String(d.referensi || ''),
            catatan: String(d.catatan || ''),
            tanggal: String(d.tanggal || tsIso(d.createdAt)),
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        sales: salesRows
          .map(({ id, data: d }) => ({
            id,
            nomorInvoice: String(d.nomorInvoice || ''),
            tanggal: String(d.tanggal || ''),
            customerId: d.customerId ? String(d.customerId) : undefined,
            customerName: String(d.customerName || 'Pelanggan Umum'),
            items: Array.isArray(d.items) ? d.items : [],
            totalHarga: Number(d.totalHarga || 0),
            totalModal: Number(d.totalModal || 0),
            totalKeuntungan: Number(d.totalKeuntungan || 0),
            metodePembayaran: String(d.metodePembayaran || 'Tunai'),
            status: String(d.status || 'selesai'),
            catatan: String(d.catatan || ''),
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        customers: customersRows
          .map(({ id, data: d }) => ({
            id,
            nama: String(d.nama || ''),
            kontak: String(d.kontak || ''),
            alamat: String(d.alamat || ''),
            catatan: String(d.catatan || ''),
            totalPembelian: Number(d.totalPembelian || 0),
            jumlahTransaksi: Number(d.jumlahTransaksi || 0),
            totalUtang: Number(d.totalUtang || 0),
            createdAt: tsIso(d.createdAt),
          }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        debtRecords: debtRecordsRows
          .map(({ id, data: d }) => ({
            id,
            customerId: String(d.customerId || ''),
            customerName: String(d.customerName || ''),
            tipe: String(d.tipe || 'tambah_utang'),
            jumlah: Number(d.jumlah || 0),
            metode: String(d.metode || ''),
            catatan: String(d.catatan || ''),
            tanggal: String(d.tanggal || ''),
            saleId: d.saleId ? String(d.saleId) : undefined,
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        suppliers: suppliersRows
          .map(({ id, data: d }) => ({
            id,
            nama: String(d.nama || ''),
            kontak: String(d.kontak || ''),
            alamat: String(d.alamat || ''),
            produkDisediakan: Array.isArray(d.produkDisediakan)
              ? d.produkDisediakan.map(String)
              : [],
            catatan: String(d.catatan || ''),
            createdAt: tsIso(d.createdAt),
          }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        purchases: purchasesRows
          .map(({ id, data: d }) => ({
            id,
            nomorPO: String(d.nomorPO || ''),
            tanggal: String(d.tanggal || ''),
            supplierId: String(d.supplierId || ''),
            supplierName: String(d.supplierName || ''),
            items: Array.isArray(d.items) ? d.items : [],
            totalBiaya: Number(d.totalBiaya || 0),
            metodePembayaran: String(d.metodePembayaran || ''),
            catatan: String(d.catatan || ''),
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        finance: financeRows
          .map(({ id, data: d }) => ({
            id,
            tanggal: String(d.tanggal || ''),
            tipe: String(d.tipe || 'pemasukan'),
            kategori: String(d.kategori || ''),
            deskripsi: String(d.deskripsi || ''),
            jumlah: Number(d.jumlah || 0),
            metode: String(d.metode || ''),
            referensiId: d.referensiId ? String(d.referensiId) : undefined,
          }))
          .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        orders: ordersRows
          .map(({ id, data: d }) => ({
            id,
            judul: String(d.judul || ''),
            customerId: d.customerId ? String(d.customerId) : undefined,
            customerName: String(d.customerName || ''),
            kontak: String(d.kontak || ''),
            produkRingkasan: String(d.produkRingkasan || ''),
            estimasiNilai: Number(d.estimasiNilai || 0),
            status: String(d.status || 'menunggu'),
            tanggalPesan: String(d.tanggalPesan || ''),
            tenggatWaktu: String(d.tenggatWaktu || ''),
            catatan: String(d.catatan || ''),
            tipe: String(d.tipe || 'pesanan'),
          }))
          .sort((a, b) => a.tenggatWaktu.localeCompare(b.tenggatWaktu)),
        notes: notesRows
          .map(({ id, data: d }) => ({
            id,
            judul: String(d.judul || ''),
            isi: String(d.isi || ''),
            kategori: ALLOWED_NOTE_CATEGORIES.has(String(d.kategori))
              ? String(d.kategori)
              : 'umum',
            warna: ALLOWED_NOTE_COLORS.has(String(d.warna)) ? String(d.warna) : 'default',
            disematkan: Boolean(d.disematkan),
            tanggal: String(d.tanggal || tsIso(d.createdAt).slice(0, 10)),
            createdAt: tsIso(d.createdAt),
            updatedAt: tsIso(d.updatedAt),
          }))
          .sort(
            (a, b) =>
              Number(b.disematkan) - Number(a.disematkan) ||
              b.updatedAt.localeCompare(a.updatedAt)
          ),
      };

      res.json({ profileExists: true, data });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Bootstrap Initial Business Profile or Migrate Pre-Cloud Local Dataset
  app.post('/api/data/bootstrap', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const dataUid = authUser.workspaceUid || authUser.uid;
    const dataset =
      req.body?.dataset && typeof req.body.dataset === 'object'
        ? (req.body.dataset as Record<string, unknown>)
        : null;

    try {
      const profilePath = `users/${dataUid}/profile/business`;
      const profileSnap = await getDocRest(authUser.idToken, profilePath);
      if (profileSnap.exists) {
        res.json({ ok: true, alreadyExists: true });
        return;
      }

      if (dataset) {
        const { parentWrites, childWrites } = buildDatasetWrites(authUser, dataset, false);
        await commitRest(authUser.idToken, parentWrites);
        if (childWrites.length > 0) {
          await commitRest(authUser.idToken, childWrites);
        }
      } else {
        const defaultProfile = buildProfileDocServer(authUser, {});
        await commitRest(authUser.idToken, [
          {
            type: 'set',
            docPath: profilePath,
            data: defaultProfile,
            serverTimestampFields: ['createdAt', 'updatedAt'],
          },
        ]);
      }

      res.json({ ok: true });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Atomic Business Data Commit Proxy
  app.post('/api/data/commit', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const dataUid = authUser.workspaceUid || authUser.uid;
    const rawOps = Array.isArray(req.body?.ops) ? req.body.ops : null;
    if (!rawOps || rawOps.length === 0 || rawOps.length > 1000) {
      res.status(400).json({ error: 'Daftar operasi tidak valid.' });
      return;
    }

    const writes: RestWriteSpec[] = [];
    for (const rawOp of rawOps) {
      if (!rawOp || typeof rawOp !== 'object') {
        res.status(400).json({ error: 'Format operasi tidak valid.' });
        return;
      }
      const op = rawOp as {
        type?: unknown;
        col?: unknown;
        id?: unknown;
        data?: unknown;
      };

      const col = typeof op.col === 'string' ? op.col : '';
      const id = typeof op.id === 'string' ? op.id : '';
      if (!ALLOWED_COLLECTIONS.has(col) || !VALID_ID_RE.test(id)) {
        res.status(400).json({ error: 'Target koleksi atau ID dokumen tidak valid.' });
        return;
      }
      if (col === 'profile' && id !== 'business') {
        res.status(400).json({ error: 'ID profil tidak valid.' });
        return;
      }

      const docPath = `users/${dataUid}/${col}/${id}`;
      if (op.type === 'delete') {
        writes.push({ type: 'delete', docPath });
        continue;
      }

      if (op.type !== 'set' && op.type !== 'update') {
        res.status(400).json({ error: 'Tipe operasi tidak valid.' });
        return;
      }

      const cleanPayload = sanitizePlainObjectServer(
        op.data && typeof op.data === 'object' && !Array.isArray(op.data)
          ? (op.data as Record<string, unknown>)
          : {}
      );
      const payload: Record<string, unknown> = { ...cleanPayload };
      delete payload.createdAt;
      delete payload.updatedAt;

      if (col === 'profile' && 'avatarUrl' in payload) {
        payload.avatarUrl = sanitizeSafeUrlServer(payload.avatarUrl, DEFAULT_AVATAR_URL);
      }
      if ((col === 'sales' || col === 'purchases') && Array.isArray(payload.items)) {
        payload.items = payload.items.slice(0, 50);
      }
      if (col === 'suppliers' && Array.isArray(payload.produkDisediakan)) {
        payload.produkDisediakan = payload.produkDisediakan.slice(0, 50);
      }

      if (op.type === 'set') {
        payload.ownerId = dataUid;
        writes.push({
          type: 'set',
          docPath,
          data: payload,
          serverTimestampFields: COLLECTIONS_WITH_UPDATED_AT.has(col)
            ? ['createdAt', 'updatedAt']
            : ['createdAt'],
        });
      } else {
        delete payload.ownerId;
        writes.push({
          type: 'update',
          docPath,
          data: payload,
          serverTimestampFields: COLLECTIONS_WITH_UPDATED_AT.has(col) ? ['updatedAt'] : [],
        });
      }
    }

    try {
      await commitRest(authUser.idToken, writes);
      res.json({ ok: true });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Replace User Dataset on JSON Backup Import
  app.post('/api/data/import', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const dataUid = authUser.workspaceUid || authUser.uid;
    const dataset =
      req.body?.dataset && typeof req.body.dataset === 'object'
        ? (req.body.dataset as Record<string, unknown>)
        : null;
    if (!dataset) {
      res.status(400).json({ error: 'Dataset backup tidak valid.' });
      return;
    }

    try {
      const profileSnap = await getDocRest(
        authUser.idToken,
        `users/${dataUid}/profile/business`
      );
      await deleteAllUserData(authUser);
      const { parentWrites, childWrites } = buildDatasetWrites(
        authUser,
        dataset,
        profileSnap.exists
      );
      await commitRest(authUser.idToken, parentWrites);
      if (childWrites.length > 0) {
        await commitRest(authUser.idToken, childWrites);
      }
      res.json({ ok: true });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Clear All User Collections
  app.delete('/api/data/all', requireVerifiedAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    try {
      await deleteAllUserData(authUser);
      res.json({ ok: true });
    } catch (err) {
      sendErrorResponse(res, err);
    }
  });

  // Explicit JSON & payload size error handler for /api (never leaks stack traces)
  app.use('/api', (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (!err) {
      next();
      return;
    }
    const typed = err as { type?: string; status?: number; statusCode?: number };
    if (typed.type === 'entity.too.large' || typed.status === 413 || typed.statusCode === 413) {
      res.status(413).json({
        ok: false,
        error: 'Ukuran payload melebihi batas maksimal yang diizinkan.',
      });
      return;
    }
    if (typed.type === 'entity.parse.failed' || typed.status === 400 || typed.statusCode === 400) {
      res.status(400).json({
        ok: false,
        error: 'Format JSON tidak valid.',
      });
      return;
    }
    res.status(500).json({ ok: false, error: 'Terjadi gangguan pada server aplikasi.' });
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        watch: null,
        allowedHosts: true,
      },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(process.cwd(), 'index.template.html');
        let html = fs.readFileSync(templatePath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).setHeader('Content-Type', 'text/html').end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`UsahaKu server running on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start UsahaKu server:', err);
  process.exit(1);
});
