import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccessGrantRecord,
  AuthPublicStatus,
  AuthSessionUser,
  LicensePlan,
  RegistrationRecord,
  RegistrationStatus,
  UsahaKuData,
} from '../types/business';
import { normalizeRegistrationId } from '../utils/licenseUtils';
import { sanitizeSafeUrl } from '../utils/security';
import {
  fbAuth,
  fbConfig,
  fbDb,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebaseClient';

export interface DirectBatchOp {
  type: 'set' | 'update' | 'delete';
  col:
    | 'profile'
    | 'products'
    | 'stockHistory'
    | 'sales'
    | 'customers'
    | 'debtRecords'
    | 'suppliers'
    | 'purchases'
    | 'finance'
    | 'orders'
    | 'notes';
  id: string;
  data?: Record<string, unknown>;
}

export interface DirectSessionState {
  user: AuthSessionUser;
  workspaceUid: string;
  resetVersion: number;
  isAdmin: boolean;
  envAdminPasscodeManaged?: boolean;
  accessGrant: AccessGrantRecord | null;
  adminRegistrations: RegistrationRecord[];
}

export class DirectBackendError extends Error {
  status: number;
  code?: string;
  adminAlreadyClaimed?: boolean;

  constructor(
    status: number,
    message: string,
    code?: string,
    adminAlreadyClaimed?: boolean
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.adminAlreadyClaimed = adminAlreadyClaimed;
  }
}

const ADMIN_REG_ID =
  normalizeRegistrationId(import.meta.env.VITE_ADMIN_REGISTRATION_ID || 'ADMIN') || 'ADMIN';
const ADMIN_ID_CACHE_KEY = 'usahaku_admin_id_v1';
const ADMIN_ENV_MANAGED_CACHE_KEY = 'usahaku_admin_env_v1';
const RESET_VERSION_CACHE_KEY = 'usahaku_reg_ver_v1';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_REG_ID_RE = /^[A-Z0-9_-]{4,64}$/;
const MAX_CURRENCY_AMOUNT = 10_000_000_000_000;
const MAX_QUANTITY_AMOUNT = 1_000_000_000;
const DEFAULT_AVATAR_URL = '';
const LEGACY_EXAMPLE_AVATAR_URL = './src/assets/images/avatar_pemilik_umkm_1795869972308.jpg';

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
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getCachedResetVersion(regId: string): number | undefined {
  try {
    const raw = localStorage.getItem(RESET_VERSION_CACHE_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, number>;
    const val = map[regId];
    return typeof val === 'number' && Number.isInteger(val) && val >= 0 ? val : undefined;
  } catch {
    return undefined;
  }
}

function setCachedResetVersion(regId: string, version: number): void {
  try {
    const raw = localStorage.getItem(RESET_VERSION_CACHE_KEY);
    const map: Record<string, number> = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[regId] = version;
    localStorage.setItem(RESET_VERSION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage failures
  }
}

function deleteCachedResetVersion(regId: string): void {
  try {
    const raw = localStorage.getItem(RESET_VERSION_CACHE_KEY);
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, number>;
    delete map[regId];
    localStorage.setItem(RESET_VERSION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

const ADMIN_SETUP_HINT_DEFAULT = true;

function getCachedAdminRegId(): string | null {
  try {
    const raw = localStorage.getItem(ADMIN_ID_CACHE_KEY);
    if (!raw) return null;
    const norm = normalizeRegistrationId(raw);
    return VALID_REG_ID_RE.test(norm) ? norm : null;
  } catch {
    return null;
  }
}

function setCachedAdminRegId(regId: string): void {
  try {
    const norm = normalizeRegistrationId(regId);
    if (VALID_REG_ID_RE.test(norm)) {
      localStorage.setItem(ADMIN_ID_CACHE_KEY, norm);
    }
  } catch {
    // ignore
  }
}

function getCachedAdminEnvManaged(): boolean {
  try {
    return localStorage.getItem(ADMIN_ENV_MANAGED_CACHE_KEY) === '1';
  } catch {
    return false;
  }
}

function setCachedAdminEnvManaged(managed: boolean): void {
  try {
    if (managed) {
      localStorage.setItem(ADMIN_ENV_MANAGED_CACHE_KEY, '1');
    } else {
      localStorage.removeItem(ADMIN_ENV_MANAGED_CACHE_KEY);
    }
  } catch {
    // ignore
  }
}

async function sha256Hex(message: string): Promise<string> {
  const bytes = new TextEncoder().encode(message);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPasscodeClient(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${hash}`;
}

function normalizeResetVersion(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 1000) return 0;
  return n;
}

async function customerSyntheticEmail(regId: string, resetVersion = 0): Promise<string> {
  const ver = normalizeResetVersion(resetVersion);
  const seed =
    ver === 0
      ? `customer:${fbConfig.projectId}:${regId}`
      : `customer:${fbConfig.projectId}:${regId}:r${ver}`;
  const hex = await sha256Hex(seed);
  return `reg.${hex.slice(0, 32)}@users.usahaku.local`;
}

async function adminSyntheticEmail(regId = ADMIN_REG_ID): Promise<string> {
  const normalized = normalizeRegistrationId(regId) || ADMIN_REG_ID;
  const hex = await sha256Hex(`admin:${fbConfig.projectId}:${normalized}`);
  return `adm.${hex.slice(0, 32)}@admin.usahaku.local`;
}

async function deriveEnvAdminFbPasswordClient(regId: string, passcode: string): Promise<string> {
  const normalized = normalizeRegistrationId(regId) || ADMIN_REG_ID;
  const hex = await sha256Hex(`adm_fb_pw_v1:${fbConfig.projectId}:${normalized}:${passcode}`);
  return hex.slice(0, 48);
}

function isInvalidAuthCredError(err: unknown): boolean {
  const code = getFirebaseErrorCode(err);
  return (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found') ||
    code.includes('invalid-email')
  );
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

function sanitizeAvatarDirect(url: unknown): string {
  if (typeof url !== 'string') return DEFAULT_AVATAR_URL;
  const trimmed = url.trim();
  if (!trimmed || trimmed === LEGACY_EXAMPLE_AVATAR_URL) return '';
  return sanitizeSafeUrl(trimmed, DEFAULT_AVATAR_URL);
}

function sanitizePlainObject<T>(input: T, depth = 0): T {
  if (depth > 12 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizePlainObject(item, depth + 1)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (FORBIDDEN_JSON_KEYS.has(key)) continue;
    const val = (input as Record<string, unknown>)[key];
    if (val === undefined) continue;
    clean[key] = sanitizePlainObject(val, depth + 1);
  }
  return clean as T;
}

function tsIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function generateRegistrationIdClient(prefix = 'REG'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = () => {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  return `${prefix}-${block()}-${block()}-${block()}`;
}

function sanitizeDocId(rawId: unknown, prefix: string): string {
  if (typeof rawId === 'string') {
    const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  }
  const rand = new Uint8Array(3);
  crypto.getRandomValues(rand);
  const randHex = Array.from(rand).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}_${randHex}`;
}

function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code: unknown }).code || '').toLowerCase();
  }
  return '';
}

function getFirebaseErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err || '');
}

function isQuotaError(err: unknown): boolean {
  const code = getFirebaseErrorCode(err);
  const msg = getFirebaseErrorMessage(err).toLowerCase();
  return code.includes('resource-exhausted') || msg.includes('quota exceeded');
}

function throwMappedAuthError(err: unknown, fallbackMessage: string): never {
  if (err instanceof DirectBackendError) throw err;
  if (isQuotaError(err)) {
    throw new DirectBackendError(
      429,
      'Kuota harian database cloud telah habis. Silakan tunggu hingga reset harian atau upgrade paket Firestore.',
      'QUOTA_EXCEEDED'
    );
  }
  const code = getFirebaseErrorCode(err);
  if (code.includes('email-already-in-use')) {
    throw new DirectBackendError(
      409,
      'ID Registrasi ini sudah diaktifkan. Silakan login menggunakan password Anda.',
      'ALREADY_REGISTERED'
    );
  }
  if (
    code.includes('invalid-credential') ||
    code.includes('wrong-password') ||
    code.includes('user-not-found') ||
    code.includes('invalid-email')
  ) {
    throw new DirectBackendError(
      401,
      'ID Registrasi atau password tidak sesuai.',
      'INVALID_CREDENTIALS'
    );
  }
  if (code.includes('user-disabled')) {
    throw new DirectBackendError(
      403,
      'Akun untuk ID Registrasi ini sedang dinonaktifkan.',
      'USER_DISABLED'
    );
  }
  if (code.includes('too-many-requests')) {
    throw new DirectBackendError(
      429,
      'Terlalu banyak percobaan. Silakan tunggu beberapa menit lalu coba lagi.',
      'RATE_LIMITED'
    );
  }
  if (code.includes('network-request-failed')) {
    throw new DirectBackendError(
      503,
      'Koneksi internet terganggu. Pastikan perangkat terhubung ke internet.',
      'NETWORK_ERROR'
    );
  }
  if (code.includes('weak-password')) {
    throw new DirectBackendError(
      400,
      'Password terlalu lemah. Gunakan minimal 8 karakter.',
      'WEAK_PASSWORD'
    );
  }
  if (code.includes('requires-recent-login')) {
    throw new DirectBackendError(
      401,
      'Demi keamanan, silakan keluar dan masuk kembali sebelum mengganti password.',
      'REQUIRES_RECENT_LOGIN'
    );
  }
  throw new DirectBackendError(500, fallbackMessage);
}

async function waitForInitialAuthUser(): Promise<FirebaseUser | null> {
  await fbAuth.authStateReady();
  if (fbAuth.currentUser) return fbAuth.currentUser;
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(fbAuth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

async function commitBatchInChunks(
  ops: Array<{
    type: 'set' | 'update' | 'delete';
    path: string;
    data?: Record<string, unknown>;
    serverTimestampFields?: string[];
  }>,
  operationType: OperationType
): Promise<void> {
  if (ops.length === 0) return;
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(fbDb);
    for (const op of chunk) {
      const segments = op.path.split('/').filter(Boolean);
      const ref = doc(fbDb, segments[0], ...segments.slice(1));
      if (op.type === 'delete') {
        batch.delete(ref);
      } else {
        const payload: Record<string, unknown> = { ...(op.data || {}) };
        for (const field of op.serverTimestampFields || []) {
          payload[field] = serverTimestamp();
        }
        if (op.type === 'set') {
          batch.set(ref, payload);
        } else {
          batch.update(ref, payload);
        }
      }
    }
    try {
      await batch.commit();
    } catch (err) {
      if (isQuotaError(err)) {
        throw new DirectBackendError(
          429,
          'Kuota harian database cloud telah habis.',
          'QUOTA_EXCEEDED'
        );
      }
      handleFirestoreError(err, operationType, chunk[0]?.path || null);
    }
  }
}

export async function getDirectAuthStatus(): Promise<AuthPublicStatus> {
  void testConnection();
  return {
    adminConfigured: ADMIN_SETUP_HINT_DEFAULT,
    envAdminPasscodeSet: getCachedAdminEnvManaged(),
    adminIdHint: getCachedAdminRegId() || ADMIN_REG_ID,
  };
}

export async function fetchDirectAdminRegistrations(): Promise<RegistrationRecord[]> {
  const path = 'registrations';
  try {
    const q = query(collection(fbDb, path), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const val = d.data();
        const rawReg = String(val.registrationId || d.id);
        const registrationId = normalizeRegistrationId(rawReg) || rawReg;
        const resetVersion = normalizeResetVersion(val.resetVersion);
        setCachedResetVersion(registrationId, resetVersion);
        return {
          registrationId,
          plan: val.plan === 'personal' ? ('personal' as const) : ('pro' as const),
          status:
            val.status === 'active' || val.status === 'revoked'
              ? (val.status as RegistrationStatus)
              : ('pending' as const),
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
  } catch (err) {
    if (isQuotaError(err)) {
      throw new DirectBackendError(429, 'Kuota harian database cloud telah habis.', 'QUOTA_EXCEEDED');
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function resolveSessionFromFirebaseUser(
  fbUser: FirebaseUser
): Promise<DirectSessionState | null> {
  const adminPath = `admins/${fbUser.uid}`;
  let adminSnap;
  try {
    adminSnap = await getDoc(doc(fbDb, 'admins', fbUser.uid));
  } catch (err) {
    if (getFirebaseErrorCode(err).includes('permission-denied')) {
      adminSnap = null;
    } else if (isQuotaError(err)) {
      throw new DirectBackendError(429, 'Kuota harian database cloud telah habis.', 'QUOTA_EXCEEDED');
    } else {
      handleFirestoreError(err, OperationType.GET, adminPath);
    }
  }

  if (adminSnap?.exists() && adminSnap.data()?.role === 'admin') {
    let resolvedAdminRegId = getCachedAdminRegId() || ADMIN_REG_ID;
    try {
      const configSnap = await getDoc(doc(fbDb, 'adminConfig', 'setup'));
      if (configSnap.exists()) {
        const cfgReg = normalizeRegistrationId(String(configSnap.data()?.adminRegistrationId || ''));
        if (VALID_REG_ID_RE.test(cfgReg)) {
          resolvedAdminRegId = cfgReg;
          setCachedAdminRegId(cfgReg);
        }
      }
    } catch {
      // ignore fallback to cached/default admin ID
    }
    const adminRegistrations = await fetchDirectAdminRegistrations();
    return {
      user: {
        uid: fbUser.uid,
        registrationId: resolvedAdminRegId,
        displayName: 'Admin UsahaKu',
        isAdmin: true,
      },
      workspaceUid: fbUser.uid,
      resetVersion: 0,
      isAdmin: true,
      envAdminPasscodeManaged: getCachedAdminEnvManaged(),
      accessGrant: null,
      adminRegistrations,
    };
  }

  const grantPath = `accessGrants/${fbUser.uid}`;
  let grantSnap;
  try {
    grantSnap = await getDoc(doc(fbDb, 'accessGrants', fbUser.uid));
  } catch (err) {
    if (getFirebaseErrorCode(err).includes('permission-denied')) {
      return null;
    }
    if (isQuotaError(err)) {
      throw new DirectBackendError(429, 'Kuota harian database cloud telah habis.', 'QUOTA_EXCEEDED');
    }
    handleFirestoreError(err, OperationType.GET, grantPath);
  }

  if (!grantSnap.exists()) {
    return null;
  }

  const g = grantSnap.data();
  const registrationId =
    normalizeRegistrationId(String(g.registrationId || '')) || String(g.registrationId || '');
  const workspaceUid =
    typeof g.workspaceUid === 'string' && VALID_ID_RE.test(g.workspaceUid)
      ? g.workspaceUid
      : fbUser.uid;

  let displayName = registrationId;
  let resetVersion = 0;
  if (registrationId) {
    try {
      const regSnap = await getDoc(doc(fbDb, 'registrations', registrationId));
      if (regSnap.exists()) {
        const regData = regSnap.data();
        displayName = clip(regData.buyerLabel, 100, registrationId);
        resetVersion = normalizeResetVersion(regData.resetVersion);
        setCachedResetVersion(registrationId, resetVersion);
      }
    } catch {
      // Fallback to cached resetVersion / registrationId if registration doc was deleted
      resetVersion = getCachedResetVersion(registrationId) ?? 0;
    }
  }

  const accessGrant: AccessGrantRecord = {
    ownerId: String(g.ownerId || fbUser.uid),
    registrationId,
    grantedBy: g.grantedBy === 'admin' ? 'admin' : 'registration',
    plan: g.plan === 'personal' ? 'personal' : 'pro',
    status: g.status === 'revoked' ? 'revoked' : 'active',
    workspaceUid,
    createdAt: tsIso(g.createdAt),
    updatedAt: tsIso(g.updatedAt),
  };

  return {
    user: {
      uid: fbUser.uid,
      registrationId,
      displayName,
      isAdmin: false,
    },
    workspaceUid,
    resetVersion,
    isAdmin: false,
    accessGrant,
    adminRegistrations: [],
  };
}

export async function resumeDirectSession(): Promise<DirectSessionState | null> {
  await testConnection();
  const fbUser = await waitForInitialAuthUser();
  if (!fbUser) return null;

  const state = await resolveSessionFromFirebaseUser(fbUser);
  if (!state) {
    await signOut(fbAuth).catch(() => {});
    return null;
  }
  return state;
}

export async function refreshDirectSession(): Promise<DirectSessionState | null> {
  const fbUser = fbAuth.currentUser;
  if (!fbUser) return null;
  return resolveSessionFromFirebaseUser(fbUser);
}

export async function setupFirstAdminDirect(
  rawRegId: string,
  password: string,
  rememberMe = true
): Promise<DirectSessionState> {
  const regId = normalizeRegistrationId(rawRegId || ADMIN_REG_ID);
  if (regId !== ADMIN_REG_ID) {
    throw new DirectBackendError(400, `ID Registrasi Admin harus "${ADMIN_REG_ID}".`);
  }
  if (password.length < 8 || password.length > 128) {
    throw new DirectBackendError(
      400,
      'Password Admin minimal 8 karakter dan maksimal 128 karakter.'
    );
  }

  await setPersistence(
    fbAuth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  let createdUser: FirebaseUser | null = null;
  try {
    const email = await adminSyntheticEmail();
    const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
    createdUser = cred.user;
    const passcodeHash = await hashPasscodeClient(password);

    const batch = writeBatch(fbDb);
    batch.set(doc(fbDb, 'admins', cred.user.uid), {
      uid: cred.user.uid,
      role: 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(fbDb, 'adminConfig', 'setup'), {
      adminUid: cred.user.uid,
      adminRegistrationId: ADMIN_REG_ID,
      passcodeHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const adminRegistrations = await fetchDirectAdminRegistrations();
    return {
      user: {
        uid: cred.user.uid,
        registrationId: ADMIN_REG_ID,
        displayName: 'Admin UsahaKu',
        isAdmin: true,
      },
      workspaceUid: cred.user.uid,
      resetVersion: 0,
      isAdmin: true,
      accessGrant: null,
      adminRegistrations,
    };
  } catch (err) {
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    const code = getFirebaseErrorCode(err);
    if (code.includes('email-already-in-use') || code.includes('permission-denied')) {
      throw new DirectBackendError(
        409,
        `Akun Admin sudah aktif sebelumnya. Silakan login melalui tab Masuk menggunakan ID "${ADMIN_REG_ID}" dan password Anda.`,
        'ALREADY_REGISTERED',
        true
      );
    }
    throwMappedAuthError(err, 'Gagal menyiapkan akun Admin.');
  }
}

export async function registerDirect(
  rawRegId: string,
  password: string,
  rememberMe = true
): Promise<DirectSessionState> {
  const regId = normalizeRegistrationId(rawRegId);
  if (!VALID_REG_ID_RE.test(regId) || regId === ADMIN_REG_ID) {
    throw new DirectBackendError(
      400,
      'Format ID Registrasi tidak valid. Gunakan nomor registrasi resmi dari 081997525144.'
    );
  }
  if (password.length < 8 || password.length > 128) {
    throw new DirectBackendError(400, 'Password minimal 8 karakter dan maksimal 128 karakter.');
  }

  await setPersistence(
    fbAuth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  let createdUser: FirebaseUser | null = null;
  try {
    const startVersion = getCachedResetVersion(regId) ?? 0;
    let usedVersion = startVersion;
    const maxProbeEnd = Math.min(1000, startVersion + 25);

    for (let v = startVersion; v <= maxProbeEnd; v++) {
      try {
        const email = await customerSyntheticEmail(regId, v);
        const cred = await createUserWithEmailAndPassword(fbAuth, email, password);
        createdUser = cred.user;
        usedVersion = v;
        break;
      } catch (err) {
        if (getFirebaseErrorCode(err).includes('email-already-in-use')) {
          continue;
        }
        throw err;
      }
    }

    if (!createdUser) {
      throw new DirectBackendError(
        409,
        'ID Registrasi ini sudah diaktifkan. Silakan masuk di tab Masuk.'
      );
    }

    let regSnap;
    try {
      regSnap = await getDoc(doc(fbDb, 'registrations', regId));
    } catch {
      await deleteUser(createdUser).catch(() => {});
      createdUser = null;
      throw new DirectBackendError(
        409,
        'ID Registrasi ini sudah diaktifkan atau tidak tersedia. Silakan masuk di tab Masuk.'
      );
    }

    if (!regSnap.exists()) {
      await deleteUser(createdUser).catch(() => {});
      createdUser = null;
      throw new DirectBackendError(
        404,
        'ID Registrasi tidak terdaftar. Periksa kembali nomor dari 081997525144.'
      );
    }

    const regData = regSnap.data();
    if (regData.status === 'revoked') {
      await deleteUser(createdUser).catch(() => {});
      createdUser = null;
      throw new DirectBackendError(
        403,
        'ID Registrasi ini saat ini dinonaktifkan. Silakan hubungi 081997525144.'
      );
    }

    if (regData.status !== 'pending' || String(regData.claimedByUid || '') !== '') {
      await deleteUser(createdUser).catch(() => {});
      createdUser = null;
      throw new DirectBackendError(
        409,
        'ID Registrasi ini sudah diaktifkan. Silakan masuk di tab Masuk.'
      );
    }

    const expectedVersion = normalizeResetVersion(regData.resetVersion);
    setCachedResetVersion(regId, expectedVersion);

    if (expectedVersion !== usedVersion) {
      await deleteUser(createdUser).catch(() => {});
      createdUser = null;
      const alignedEmail = await customerSyntheticEmail(regId, expectedVersion);
      const cred = await createUserWithEmailAndPassword(fbAuth, alignedEmail, password);
      createdUser = cred.user;
    }

    const plan = regData.plan === 'personal' ? 'personal' : 'pro';
    const buyerLabel = clip(regData.buyerLabel, 100, 'Pemilik Usaha');
    const rawWorkspace =
      typeof regData.workspaceUid === 'string' ? regData.workspaceUid.trim() : '';
    const targetWorkspaceUid =
      rawWorkspace && VALID_ID_RE.test(rawWorkspace) ? rawWorkspace : createdUser.uid;

    const batch = writeBatch(fbDb);
    batch.update(doc(fbDb, 'registrations', regId), {
      status: 'active',
      claimedByUid: createdUser.uid,
      passwordSet: true,
      claimedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(fbDb, 'accessGrants', createdUser.uid), {
      ownerId: createdUser.uid,
      registrationId: regId,
      grantedBy: 'registration',
      plan,
      status: 'active',
      workspaceUid: targetWorkspaceUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const nowIso = new Date().toISOString();
    return {
      user: {
        uid: createdUser.uid,
        registrationId: regId,
        displayName: buyerLabel,
        isAdmin: false,
      },
      workspaceUid: targetWorkspaceUid,
      resetVersion: expectedVersion,
      isAdmin: false,
      accessGrant: {
        ownerId: createdUser.uid,
        registrationId: regId,
        grantedBy: 'registration',
        plan,
        status: 'active',
        workspaceUid: targetWorkspaceUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      adminRegistrations: [],
    };
  } catch (err) {
    if (createdUser) {
      await deleteUser(createdUser).catch(() => {});
    }
    throwMappedAuthError(err, 'Gagal mengaktifkan ID Registrasi.');
  }
}

async function tryAdminSignInForRegId(
  regId: string,
  password: string
): Promise<DirectSessionState | null> {
  const email = await adminSyntheticEmail(regId);
  const derivedPassword = await deriveEnvAdminFbPasswordClient(regId, password);
  let cred;
  let envManaged = true;

  try {
    cred = await signInWithEmailAndPassword(fbAuth, email, derivedPassword);
  } catch (derivedErr) {
    if (!isInvalidAuthCredError(derivedErr)) {
      throw derivedErr;
    }
    try {
      cred = await signInWithEmailAndPassword(fbAuth, email, password);
      envManaged = false;
    } catch (plainErr) {
      if (isInvalidAuthCredError(plainErr)) {
        return null;
      }
      throw plainErr;
    }
  }

  const adminSnap = await getDoc(doc(fbDb, 'admins', cred.user.uid));
  if (!adminSnap.exists() || adminSnap.data()?.role !== 'admin') {
    await signOut(fbAuth).catch(() => {});
    throw new DirectBackendError(403, 'Akun ini tidak memiliki hak akses Admin.');
  }

  let resolvedRegId = regId;
  try {
    const configSnap = await getDoc(doc(fbDb, 'adminConfig', 'setup'));
    if (configSnap.exists()) {
      const cfgReg = normalizeRegistrationId(String(configSnap.data()?.adminRegistrationId || ''));
      if (VALID_REG_ID_RE.test(cfgReg)) {
        resolvedRegId = cfgReg;
      }
    }
  } catch {
    // ignore
  }

  setCachedAdminRegId(resolvedRegId);
  setCachedAdminEnvManaged(envManaged);
  const adminRegistrations = await fetchDirectAdminRegistrations();
  return {
    user: {
      uid: cred.user.uid,
      registrationId: resolvedRegId,
      displayName: 'Admin UsahaKu',
      isAdmin: true,
    },
    workspaceUid: cred.user.uid,
    resetVersion: 0,
    isAdmin: true,
    envAdminPasscodeManaged: envManaged,
    accessGrant: null,
    adminRegistrations,
  };
}

export async function loginDirect(
  rawRegId: string,
  password: string,
  rememberMe = true
): Promise<DirectSessionState> {
  const regId = normalizeRegistrationId(rawRegId);
  if (!VALID_REG_ID_RE.test(regId) || !password || password.length > 128) {
    throw new DirectBackendError(400, 'Masukkan ID Registrasi dan Password Anda dengan benar.');
  }

  await setPersistence(
    fbAuth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  // Known Admin ID fast-path
  const cachedAdminId = getCachedAdminRegId();
  if (regId === ADMIN_REG_ID || (cachedAdminId && regId === cachedAdminId)) {
    try {
      const adminState = await tryAdminSignInForRegId(regId, password);
      if (!adminState) {
        await signOut(fbAuth).catch(() => {});
        throw new DirectBackendError(401, 'ID Registrasi atau password Admin salah.');
      }
      return adminState;
    } catch (err) {
      throwMappedAuthError(err, 'ID Registrasi atau password Admin salah.');
    }
  }

  // Customer path with resetVersion probing + automatic Admin ID fallback (for custom ADMIN_REGISTRATION_ID)
  type ProbeResult =
    | {
        kind: 'ok';
        fbUser: FirebaseUser;
        regData: Record<string, unknown>;
        grantData: Record<string, unknown>;
        version: number;
      }
    | { kind: 'disabled'; message: string }
    | { kind: 'revoked_or_stale' }
    | { kind: 'invalid_creds' };

  const attemptVersion = async (version: number): Promise<ProbeResult> => {
    let fbUser: FirebaseUser;
    try {
      const email = await customerSyntheticEmail(regId, version);
      const cred = await signInWithEmailAndPassword(fbAuth, email, password);
      fbUser = cred.user;
    } catch (err) {
      const code = getFirebaseErrorCode(err);
      if (
        code.includes('invalid-credential') ||
        code.includes('wrong-password') ||
        code.includes('user-not-found') ||
        code.includes('user-disabled')
      ) {
        return { kind: 'invalid_creds' };
      }
      throw err;
    }

    let regSnap;
    let grantSnap;
    try {
      [regSnap, grantSnap] = await Promise.all([
        getDoc(doc(fbDb, 'registrations', regId)),
        getDoc(doc(fbDb, 'accessGrants', fbUser.uid)),
      ]);
    } catch {
      return { kind: 'revoked_or_stale' };
    }

    if (!regSnap.exists()) {
      return { kind: 'revoked_or_stale' };
    }

    const regData = regSnap.data();
    const docVersion = normalizeResetVersion(regData.resetVersion);
    if (regData.claimedByUid !== fbUser.uid || docVersion !== version) {
      return { kind: 'revoked_or_stale' };
    }

    if (regData.status !== 'active') {
      return {
        kind: 'disabled',
        message: 'Akses ID Registrasi ini sedang dinonaktifkan atau belum aktif.',
      };
    }

    if (!grantSnap.exists() || grantSnap.data()?.status !== 'active') {
      return {
        kind: 'disabled',
        message:
          'Hak akses untuk ID Registrasi ini sedang dinonaktifkan. Hubungi 081997525144 untuk mengaktifkan kembali.',
      };
    }

    return {
      kind: 'ok',
      fbUser,
      regData,
      grantData: grantSnap.data(),
      version,
    };
  };

  try {
    const cachedVersion = getCachedResetVersion(regId);
    const primaryVersion = typeof cachedVersion === 'number' ? cachedVersion : 0;
    let matchedOk: Extract<ProbeResult, { kind: 'ok' }> | null = null;
    let matchedDisabled: Extract<ProbeResult, { kind: 'disabled' }> | null = null;
    let sawStaleCredential = false;

    const primaryRes = await attemptVersion(primaryVersion);
    if (primaryRes.kind === 'ok') {
      matchedOk = primaryRes;
    } else if (primaryRes.kind === 'disabled') {
      matchedDisabled = primaryRes;
    } else {
      if (primaryRes.kind === 'revoked_or_stale') {
        sawStaleCredential = true;
      }

      // Check if this Registration ID is actually a custom Admin account (e.g. from AI Studio ADMIN_REGISTRATION_ID)
      if (!sawStaleCredential && typeof cachedVersion !== 'number') {
        const adminFallbackState = await tryAdminSignInForRegId(regId, password);
        if (adminFallbackState) {
          return adminFallbackState;
        }
      }

      const candidateVersions =
        typeof cachedVersion === 'number'
          ? [0, Math.min(1000, cachedVersion + 1), 1, 2, 3]
          : [1, 2, 3, 4, 5, 6];

      for (const v of candidateVersions) {
        if (v === primaryVersion) continue;
        const r = await attemptVersion(v);
        if (r.kind === 'ok') {
          matchedOk = r;
          break;
        }
        if (r.kind === 'disabled') {
          matchedDisabled = r;
          break;
        }
        if (r.kind === 'revoked_or_stale') {
          sawStaleCredential = true;
        }
      }
    }

    if (matchedDisabled) {
      await signOut(fbAuth).catch(() => {});
      throw new DirectBackendError(403, matchedDisabled.message);
    }

    if (!matchedOk) {
      await signOut(fbAuth).catch(() => {});
      throw new DirectBackendError(
        401,
        sawStaleCredential
          ? 'Password lama sudah direset. Masuk dengan password baru Anda atau buka tab "Buat Password" jika belum membuatnya.'
          : 'ID Registrasi atau password salah, atau ID belum diaktifkan.'
      );
    }

    const { fbUser, regData, grantData, version } = matchedOk;
    setCachedResetVersion(regId, version);
    const buyerLabel = clip(regData.buyerLabel, 100, 'Pemilik Usaha');
    const rawWorkspace =
      typeof grantData.workspaceUid === 'string' ? grantData.workspaceUid.trim() : '';
    const workspaceUid =
      rawWorkspace && VALID_ID_RE.test(rawWorkspace) ? rawWorkspace : fbUser.uid;

    return {
      user: {
        uid: fbUser.uid,
        registrationId: regId,
        displayName: buyerLabel,
        isAdmin: false,
      },
      workspaceUid,
      resetVersion: version,
      isAdmin: false,
      accessGrant: {
        ownerId: String(grantData.ownerId || fbUser.uid),
        registrationId: regId,
        grantedBy: grantData.grantedBy === 'admin' ? 'admin' : 'registration',
        plan: grantData.plan === 'personal' ? 'personal' : 'pro',
        status: grantData.status === 'revoked' ? 'revoked' : 'active',
        workspaceUid,
        createdAt: tsIso(grantData.createdAt),
        updatedAt: tsIso(grantData.updatedAt),
      },
      adminRegistrations: [],
    };
  } catch (err) {
    throwMappedAuthError(err, 'Gagal memverifikasi login.');
  }
}

export async function changePasswordDirect(
  currentPassword: string,
  newPassword: string,
  ctx: { registrationId: string; isAdmin: boolean; resetVersion: number }
): Promise<void> {
  if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
    throw new DirectBackendError(
      400,
      'Password lama wajib diisi dan password baru minimal 8 karakter.'
    );
  }

  if (ctx.isAdmin && getCachedAdminEnvManaged()) {
    throw new DirectBackendError(
      400,
      'Password Admin dikelola melalui konfigurasi environment AI Studio (ADMIN_PASSCODE).'
    );
  }

  try {
    const email = ctx.isAdmin
      ? await adminSyntheticEmail(ctx.registrationId)
      : await customerSyntheticEmail(ctx.registrationId, ctx.resetVersion);

    const cred = await signInWithEmailAndPassword(fbAuth, email, currentPassword);
    await updatePassword(cred.user, newPassword);

    if (ctx.isAdmin) {
      const passcodeHash = await hashPasscodeClient(newPassword);
      await commitBatchInChunks(
        [
          {
            type: 'update',
            path: 'adminConfig/setup',
            data: { passcodeHash },
            serverTimestampFields: ['updatedAt'],
          },
        ],
        OperationType.UPDATE
      );
    }
  } catch (err) {
    throwMappedAuthError(err, 'Gagal memperbarui password.');
  }
}

export async function logoutDirect(): Promise<void> {
  await signOut(fbAuth);
}

export async function createRegistrationsDirect(params: {
  customRegistrationId?: string;
  count?: number;
  plan: LicensePlan;
  buyerLabel: string;
}): Promise<{ registrationIds: string[]; adminRegistrations: RegistrationRecord[] }> {
  const existingRows = await fetchDirectAdminRegistrations();
  const existingSet = new Set(existingRows.map((r) => normalizeRegistrationId(r.registrationId)));
  const plan = params.plan === 'personal' ? 'personal' : 'pro';
  const buyerLabel = clip(params.buyerLabel, 120, 'Pelanggan UsahaKu');
  const customId = params.customRegistrationId
    ? normalizeRegistrationId(params.customRegistrationId)
    : '';
  const newIds: string[] = [];

  const knownAdminId = getCachedAdminRegId();
  if (customId) {
    if (
      !VALID_REG_ID_RE.test(customId) ||
      customId === ADMIN_REG_ID ||
      (knownAdminId && customId === knownAdminId)
    ) {
      throw new DirectBackendError(
        400,
        'ID Registrasi kustom harus 4-64 karakter (huruf/angka/tanda hubung) dan bukan ID Admin.'
      );
    }
    if (existingSet.has(customId)) {
      throw new DirectBackendError(409, `ID Registrasi "${customId}" sudah ada.`);
    }
    newIds.push(customId);
  } else {
    const count = Math.min(50, Math.max(1, Math.floor(Number(params.count) || 1)));
    while (newIds.length < count) {
      const candidate = generateRegistrationIdClient('REG');
      if (
        !existingSet.has(candidate) &&
        candidate !== ADMIN_REG_ID &&
        (!knownAdminId || candidate !== knownAdminId)
      ) {
        existingSet.add(candidate);
        newIds.push(candidate);
      }
    }
  }

  await commitBatchInChunks(
    newIds.map((regId, idx) => ({
      type: 'set',
      path: `registrations/${regId}`,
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
      serverTimestampFields: ['createdAt', 'claimedAt', 'updatedAt'],
    })),
    OperationType.CREATE
  );

  for (const id of newIds) {
    setCachedResetVersion(id, 0);
  }

  const adminRegistrations = await fetchDirectAdminRegistrations();
  return { registrationIds: newIds, adminRegistrations };
}

export async function updateRegistrationStatusDirect(
  rawRegId: string,
  nextStatus: Extract<RegistrationStatus, 'active' | 'revoked'>
): Promise<RegistrationRecord[]> {
  const rawParam = rawRegId.trim();
  const regId = normalizeRegistrationId(rawParam);
  if (!VALID_REG_ID_RE.test(regId)) {
    throw new DirectBackendError(400, 'Format ID Registrasi tidak valid.');
  }

  const regSnapAll = await getDocs(query(collection(fbDb, 'registrations'), limit(1000)));
  const matchedDocs = new Map<string, Record<string, unknown>>();
  for (const row of regSnapAll.docs) {
    const data = row.data();
    const rowRegNorm = normalizeRegistrationId(String(data.registrationId || ''));
    if (
      row.id === regId ||
      row.id === rawParam ||
      normalizeRegistrationId(row.id) === regId ||
      rowRegNorm === regId
    ) {
      matchedDocs.set(row.id, data);
    }
  }
  if (matchedDocs.size === 0) {
    const directSnap = await getDoc(doc(fbDb, 'registrations', regId));
    if (directSnap.exists()) {
      matchedDocs.set(directSnap.id, directSnap.data());
    }
  }

  if (matchedDocs.size === 0) {
    throw new DirectBackendError(404, `ID Registrasi "${regId}" tidak ditemukan.`);
  }

  const writes: Array<{
    type: 'set' | 'update' | 'delete';
    path: string;
    data?: Record<string, unknown>;
    serverTimestampFields?: string[];
  }> = [];
  const claimedUids = new Set<string>();

  for (const [docId, docData] of matchedDocs.entries()) {
    const claimedByUid = String(docData.claimedByUid || '').trim();
    if (claimedByUid && VALID_ID_RE.test(claimedByUid)) {
      claimedUids.add(claimedByUid);
    }
    const resolvedStatus = nextStatus === 'active' && !claimedByUid ? 'pending' : nextStatus;
    writes.push({
      type: 'update',
      path: `registrations/${docId}`,
      data: { status: resolvedStatus },
      serverTimestampFields: ['updatedAt'],
    });
  }

  const grantSnapAll = await getDocs(query(collection(fbDb, 'accessGrants'), limit(1000)));
  for (const grantRow of grantSnapAll.docs) {
    const grantRegNorm = normalizeRegistrationId(String(grantRow.data().registrationId || ''));
    if (claimedUids.has(grantRow.id) || grantRegNorm === regId) {
      const shouldEnable = nextStatus === 'active' && claimedUids.has(grantRow.id);
      writes.push({
        type: 'update',
        path: `accessGrants/${grantRow.id}`,
        data: { status: shouldEnable ? 'active' : 'revoked' },
        serverTimestampFields: ['updatedAt'],
      });
    }
  }

  await commitBatchInChunks(writes, OperationType.UPDATE);
  return fetchDirectAdminRegistrations();
}

export async function deleteRegistrationDirect(rawRegId: string): Promise<RegistrationRecord[]> {
  const rawParam = rawRegId.trim();
  const regId = normalizeRegistrationId(rawParam);
  if (!VALID_REG_ID_RE.test(regId)) {
    throw new DirectBackendError(400, 'Format ID Registrasi tidak valid.');
  }

  const regSnapAll = await getDocs(query(collection(fbDb, 'registrations'), limit(1000)));
  const matchedDocs = new Map<string, Record<string, unknown>>();
  for (const row of regSnapAll.docs) {
    const data = row.data();
    const rowRegNorm = normalizeRegistrationId(String(data.registrationId || ''));
    if (
      row.id === regId ||
      row.id === rawParam ||
      normalizeRegistrationId(row.id) === regId ||
      rowRegNorm === regId
    ) {
      matchedDocs.set(row.id, data);
    }
  }

  const directIds = [regId];
  if (VALID_ID_RE.test(rawParam) && rawParam !== regId) directIds.push(rawParam);
  for (const dId of directIds) {
    if (!matchedDocs.has(dId)) {
      const snap = await getDoc(doc(fbDb, 'registrations', dId));
      if (snap.exists()) matchedDocs.set(snap.id, snap.data());
    }
  }

  if (matchedDocs.size === 0) {
    throw new DirectBackendError(404, `ID Registrasi "${regId}" tidak ditemukan di database.`);
  }

  const claimedUids = new Set<string>();
  const writes: Array<{
    type: 'set' | 'update' | 'delete';
    path: string;
  }> = [];

  for (const [docId, docData] of matchedDocs.entries()) {
    const claimedByUid = String(docData.claimedByUid || '').trim();
    if (claimedByUid && VALID_ID_RE.test(claimedByUid)) {
      claimedUids.add(claimedByUid);
    }
    writes.push({ type: 'delete', path: `registrations/${docId}` });
  }

  const grantSnapAll = await getDocs(query(collection(fbDb, 'accessGrants'), limit(1000)));
  const grantDeleteIds = new Set<string>();
  for (const grantRow of grantSnapAll.docs) {
    const grantRegNorm = normalizeRegistrationId(String(grantRow.data().registrationId || ''));
    if (claimedUids.has(grantRow.id) || grantRegNorm === regId) {
      grantDeleteIds.add(grantRow.id);
    }
  }
  for (const uid of claimedUids) {
    if (!grantDeleteIds.has(uid)) {
      const directGrant = await getDoc(doc(fbDb, 'accessGrants', uid));
      if (directGrant.exists()) grantDeleteIds.add(uid);
    }
  }
  for (const grantId of grantDeleteIds) {
    writes.push({ type: 'delete', path: `accessGrants/${grantId}` });
  }

  try {
    const legacyLicense = await getDoc(doc(fbDb, 'licenses', regId));
    if (legacyLicense.exists()) {
      writes.push({ type: 'delete', path: `licenses/${regId}` });
    }
  } catch {
    // ignore if legacy collection doesn't exist
  }

  await commitBatchInChunks(writes, OperationType.DELETE);
  deleteCachedResetVersion(regId);
  return fetchDirectAdminRegistrations();
}

export async function resetRegistrationPasswordDirect(rawRegId: string): Promise<{
  registrationId: string;
  resetVersion: number;
  workspacePreserved: boolean;
  adminRegistrations: RegistrationRecord[];
}> {
  const rawParam = rawRegId.trim();
  const regId = normalizeRegistrationId(rawParam);
  if (!VALID_REG_ID_RE.test(regId) || regId === ADMIN_REG_ID) {
    throw new DirectBackendError(400, 'ID Registrasi tidak valid.');
  }

  let targetDocId = regId;
  let regSnap = await getDoc(doc(fbDb, 'registrations', regId));
  let regData: Record<string, unknown> | null = regSnap.exists() ? regSnap.data() : null;

  if (!regData) {
    const regSnapAll = await getDocs(query(collection(fbDb, 'registrations'), limit(1000)));
    const found = regSnapAll.docs.find((row) => {
      const d = row.data();
      return (
        row.id === rawParam ||
        normalizeRegistrationId(row.id) === regId ||
        normalizeRegistrationId(String(d.registrationId || '')) === regId
      );
    });
    if (found) {
      targetDocId = found.id;
      regData = found.data();
    }
  }

  if (!regData) {
    throw new DirectBackendError(404, 'ID Registrasi tidak ditemukan.');
  }

  const currentStatus = String(regData.status || 'pending');
  const claimedByUid = String(regData.claimedByUid || '').trim();
  const currentVersion = normalizeResetVersion(regData.resetVersion);

  if (currentStatus === 'pending' && !claimedByUid) {
    throw new DirectBackendError(
      400,
      'ID Registrasi ini belum memiliki password dan sudah siap dipakai untuk buat password baru.'
    );
  }

  if (claimedByUid && currentVersion >= 1000) {
    throw new DirectBackendError(
      400,
      'Batas maksimal reset password untuk ID ini telah tercapai.'
    );
  }

  let targetWorkspaceUid =
    typeof regData.workspaceUid === 'string' && VALID_ID_RE.test(regData.workspaceUid)
      ? regData.workspaceUid
      : '';

  if (!targetWorkspaceUid && claimedByUid && VALID_ID_RE.test(claimedByUid)) {
    const grantSnap = await getDoc(doc(fbDb, 'accessGrants', claimedByUid));
    if (
      grantSnap.exists() &&
      typeof grantSnap.data()?.workspaceUid === 'string' &&
      VALID_ID_RE.test(grantSnap.data().workspaceUid)
    ) {
      targetWorkspaceUid = grantSnap.data().workspaceUid;
    } else {
      targetWorkspaceUid = claimedByUid;
    }
  }

  const nextResetVersion = claimedByUid ? currentVersion + 1 : currentVersion;
  const writes: Array<{
    type: 'set' | 'update' | 'delete';
    path: string;
    data?: Record<string, unknown>;
    serverTimestampFields?: string[];
  }> = [
    {
      type: 'update',
      path: `registrations/${targetDocId}`,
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
    const grantSnap = await getDoc(doc(fbDb, 'accessGrants', claimedByUid));
    if (
      grantSnap.exists() &&
      normalizeRegistrationId(String(grantSnap.data()?.registrationId || '')) === regId
    ) {
      writes.push({
        type: 'update',
        path: `accessGrants/${claimedByUid}`,
        data: { status: 'revoked' },
        serverTimestampFields: ['updatedAt'],
      });
    }
  }

  await commitBatchInChunks(writes, OperationType.UPDATE);
  setCachedResetVersion(regId, nextResetVersion);
  const adminRegistrations = await fetchDirectAdminRegistrations();
  return {
    registrationId: regId,
    resetVersion: nextResetVersion,
    workspacePreserved: Boolean(targetWorkspaceUid),
    adminRegistrations,
  };
}

export async function loadBusinessDataDirect(
  dataUid: string,
  fallbackDisplayName: string
): Promise<{ profileExists: boolean; data: UsahaKuData | null }> {
  const profilePath = `users/${dataUid}/profile/business`;
  let profileSnap;
  try {
    profileSnap = await getDoc(doc(fbDb, 'users', dataUid, 'profile', 'business'));
  } catch (err) {
    if (isQuotaError(err)) {
      throw new DirectBackendError(429, 'Kuota harian database cloud telah habis.', 'QUOTA_EXCEEDED');
    }
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!profileSnap.exists()) {
    return { profileExists: false, data: null };
  }

  const colSnaps = await Promise.all(
    USER_DATA_COLLECTIONS.map(async (col) => {
      const colPath = `users/${dataUid}/${col}`;
      try {
        const q = query(
          collection(fbDb, 'users', dataUid, col),
          where('ownerId', '==', dataUid),
          limit(2500)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      } catch (err) {
        if (isQuotaError(err)) {
          throw new DirectBackendError(
            429,
            'Kuota harian database cloud telah habis.',
            'QUOTA_EXCEEDED'
          );
        }
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    })
  );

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
  ] = colSnaps;

  const pd = profileSnap.data();
  const data: UsahaKuData = {
    version: '1.0.0',
    lastUpdated: tsIso(pd.updatedAt),
    profile: {
      namaUsaha: String(pd.namaUsaha || 'Usaha Saya'),
      taglineUsaha: String(pd.taglineUsaha || ''),
      kategoriUsaha: String(pd.kategoriUsaha || 'UMKM'),
      alamat: String(pd.alamat || ''),
      telepon: String(pd.telepon || ''),
      namaPemilik: String(pd.namaPemilik || fallbackDisplayName || 'Pemilik Usaha'),
      emailPemilik: String(pd.emailPemilik || ''),
      avatarUrl: sanitizeAvatarDirect(pd.avatarUrl),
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
        tipe: (String(d.tipe || 'penyesuaian') as UsahaKuData['stockHistory'][number]['tipe']),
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
        metodePembayaran: (String(
          d.metodePembayaran || 'Tunai'
        ) as UsahaKuData['sales'][number]['metodePembayaran']),
        status: (String(d.status || 'selesai') as UsahaKuData['sales'][number]['status']),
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
        tipe: (String(
          d.tipe || 'tambah_utang'
        ) as UsahaKuData['debtRecords'][number]['tipe']),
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
        tipe: (String(d.tipe || 'pemasukan') as UsahaKuData['finance'][number]['tipe']),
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
        status: (String(d.status || 'menunggu') as UsahaKuData['orders'][number]['status']),
        tanggalPesan: String(d.tanggalPesan || ''),
        tenggatWaktu: String(d.tenggatWaktu || ''),
        catatan: String(d.catatan || ''),
        tipe: (String(d.tipe || 'pesanan') as UsahaKuData['orders'][number]['tipe']),
      }))
      .sort((a, b) => a.tenggatWaktu.localeCompare(b.tenggatWaktu)),
    notes: notesRows
      .map(({ id, data: d }) => ({
        id,
        judul: String(d.judul || ''),
        isi: String(d.isi || ''),
        kategori: (ALLOWED_NOTE_CATEGORIES.has(String(d.kategori))
          ? String(d.kategori)
          : 'umum') as UsahaKuData['notes'][number]['kategori'],
        warna: (ALLOWED_NOTE_COLORS.has(String(d.warna))
          ? String(d.warna)
          : 'default') as UsahaKuData['notes'][number]['warna'],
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

  return { profileExists: true, data };
}

function buildDatasetWritesClient(
  dataUid: string,
  fallbackDisplayName: string,
  rawDataset: Record<string, unknown>,
  profileExists: boolean
) {
  const source = sanitizePlainObject(rawDataset);
  const rawProf =
    source.profile && typeof source.profile === 'object'
      ? (source.profile as Record<string, unknown>)
      : {};

  const profileData = {
    ownerId: dataUid,
    namaUsaha: clip(rawProf.namaUsaha, 120, 'Usaha Saya'),
    taglineUsaha: clip(rawProf.taglineUsaha, 200, 'Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.'),
    kategoriUsaha: clip(rawProf.kategoriUsaha, 80, 'UMKM'),
    alamat: clip(rawProf.alamat, 240, ''),
    telepon: clip(rawProf.telepon, 40, ''),
    namaPemilik: clip(rawProf.namaPemilik, 100, fallbackDisplayName || 'Pemilik Usaha'),
    emailPemilik: clip(rawProf.emailPemilik, 120, '').replace(/[\r\n]/g, ''),
    avatarUrl: sanitizeAvatarDirect(rawProf.avatarUrl),
    mataUang: 'IDR',
    batasStokMenipisDefault: Math.min(
      10000,
      Math.max(0, Math.round(nonNeg(rawProf.batasStokMenipisDefault, 5, 10000)))
    ),
  };

  const parentWrites: Array<{
    type: 'set' | 'update';
    path: string;
    data: Record<string, unknown>;
    serverTimestampFields: string[];
  }> = [
    profileExists
      ? {
          type: 'update',
          path: `users/${dataUid}/profile/business`,
          data: {
            namaUsaha: profileData.namaUsaha,
            taglineUsaha: profileData.taglineUsaha,
            kategoriUsaha: profileData.kategoriUsaha,
            alamat: profileData.alamat,
            telepon: profileData.telepon,
            namaPemilik: profileData.namaPemilik,
            emailPemilik: profileData.emailPemilik,
            avatarUrl: profileData.avatarUrl,
            batasStokMenipisDefault: profileData.batasStokMenipisDefault,
          },
          serverTimestampFields: ['updatedAt'],
        }
      : {
          type: 'set',
          path: `users/${dataUid}/profile/business`,
          data: profileData,
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
  ];

  const childWrites: Array<{
    type: 'set';
    path: string;
    data: Record<string, unknown>;
    serverTimestampFields: string[];
  }> = [];

  const productIdMap = new Map<string, string>();
  const products = Array.isArray(source.products) ? source.products.slice(0, 2500) : [];
  for (const rawP of products) {
    if (!rawP || typeof rawP !== 'object') continue;
    const p = rawP as Record<string, unknown>;
    const cleanId = sanitizeDocId(p.id, 'prd');
    if (typeof p.id === 'string' && p.id) productIdMap.set(p.id, cleanId);
    parentWrites.push({
      type: 'set',
      path: `users/${dataUid}/products/${cleanId}`,
      data: {
        ownerId: dataUid,
        sku: clip(p.sku, 60, `SKU-${Math.floor(1000 + Math.random() * 9000)}`),
        nama: clip(p.nama, 150, 'Produk'),
        kategori: clip(p.kategori, 80, 'Umum'),
        hargaModal: nonNeg(p.hargaModal, 0),
        hargaJual: nonNeg(p.hargaJual, 0),
        stok: nonNeg(p.stok, 0, MAX_QUANTITY_AMOUNT),
        stokMinimum: nonNeg(p.stokMinimum, 5, MAX_QUANTITY_AMOUNT),
        satuan: clip(p.satuan, 30, 'pcs'),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const customerIdMap = new Map<string, string>();
  const customers = Array.isArray(source.customers) ? source.customers.slice(0, 2500) : [];
  for (const rawC of customers) {
    if (!rawC || typeof rawC !== 'object') continue;
    const c = rawC as Record<string, unknown>;
    const cleanId = sanitizeDocId(c.id, 'cust');
    if (typeof c.id === 'string' && c.id) customerIdMap.set(c.id, cleanId);
    parentWrites.push({
      type: 'set',
      path: `users/${dataUid}/customers/${cleanId}`,
      data: {
        ownerId: dataUid,
        nama: clip(c.nama, 120, 'Pelanggan'),
        kontak: clip(c.kontak, 40, ''),
        alamat: clip(c.alamat, 240, ''),
        catatan: clip(c.catatan, 300, ''),
        totalPembelian: nonNeg(c.totalPembelian, 0),
        jumlahTransaksi: Math.min(100_000_000, Math.round(nonNeg(c.jumlahTransaksi, 0))),
        totalUtang: nonNeg(c.totalUtang, 0),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const supplierIdMap = new Map<string, string>();
  const suppliers = Array.isArray(source.suppliers) ? source.suppliers.slice(0, 2500) : [];
  for (const rawS of suppliers) {
    if (!rawS || typeof rawS !== 'object') continue;
    const s = rawS as Record<string, unknown>;
    const cleanId = sanitizeDocId(s.id, 'sup');
    if (typeof s.id === 'string' && s.id) supplierIdMap.set(s.id, cleanId);
    parentWrites.push({
      type: 'set',
      path: `users/${dataUid}/suppliers/${cleanId}`,
      data: {
        ownerId: dataUid,
        nama: clip(s.nama, 120, 'Pemasok'),
        kontak: clip(s.kontak, 40, ''),
        alamat: clip(s.alamat, 240, ''),
        produkDisediakan: Array.isArray(s.produkDisediakan)
          ? s.produkDisediakan
              .map((item) => clip(item, 80))
              .filter(Boolean)
              .slice(0, 50)
          : [],
        catatan: clip(s.catatan, 300, ''),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const stockHistory = Array.isArray(source.stockHistory) ? source.stockHistory.slice(0, 2500) : [];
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
      path: `users/${dataUid}/stockHistory/${cleanId}`,
      data: {
        ownerId: dataUid,
        productId: mappedProdId,
        productName: clip(sh.productName, 150, 'Produk'),
        tipe,
        jumlah: nonNeg(sh.jumlah, 0, MAX_QUANTITY_AMOUNT),
        stokSebelum: nonNeg(sh.stokSebelum, 0, MAX_QUANTITY_AMOUNT),
        stokSesudah: nonNeg(sh.stokSesudah, 0, MAX_QUANTITY_AMOUNT),
        referensi: clip(sh.referensi, 100, ''),
        catatan: clip(sh.catatan, 300, ''),
        tanggal: clip(sh.tanggal, 40, new Date().toISOString()),
      },
      serverTimestampFields: ['createdAt'],
    });
  }

  const saleIdMap = new Map<string, string>();
  const sales = Array.isArray(source.sales) ? source.sales.slice(0, 2500) : [];
  for (const rawSl of sales) {
    if (!rawSl || typeof rawSl !== 'object') continue;
    const sl = rawSl as Record<string, unknown>;
    const rawItems = Array.isArray(sl.items) ? sl.items.slice(0, 50) : [];
    if (rawItems.length === 0) continue;
    const cleanId = sanitizeDocId(sl.id, 'sale');
    if (typeof sl.id === 'string' && sl.id) saleIdMap.set(sl.id, cleanId);
    const mappedCustId =
      typeof sl.customerId === 'string' && sl.customerId
        ? customerIdMap.get(sl.customerId) || ''
        : '';
    const metode = ALLOWED_PAYMENT_METHODS.has(String(sl.metodePembayaran))
      ? String(sl.metodePembayaran)
      : 'Tunai';
    childWrites.push({
      type: 'set',
      path: `users/${dataUid}/sales/${cleanId}`,
      data: {
        ownerId: dataUid,
        nomorInvoice: clip(sl.nomorInvoice, 60, `INV-${Date.now().toString(36).toUpperCase()}`),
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
        metodePembayaran: metode,
        status: sl.status === 'dibatalkan' ? 'dibatalkan' : 'selesai',
        catatan: clip(sl.catatan, 300, ''),
      },
      serverTimestampFields: ['createdAt', 'updatedAt'],
    });
  }

  const debtRecords = Array.isArray(source.debtRecords) ? source.debtRecords.slice(0, 2500) : [];
  for (const rawDr of debtRecords) {
    if (!rawDr || typeof rawDr !== 'object') continue;
    const dr = rawDr as Record<string, unknown>;
    const mappedCustId =
      typeof dr.customerId === 'string' ? customerIdMap.get(dr.customerId) : undefined;
    if (!mappedCustId) continue;
    const jumlah = posNum(dr.jumlah, 0, MAX_CURRENCY_AMOUNT);
    if (jumlah <= 0) continue;
    const cleanId = sanitizeDocId(dr.id, 'dbt');
    childWrites.push({
      type: 'set',
      path: `users/${dataUid}/debtRecords/${cleanId}`,
      data: {
        ownerId: dataUid,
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

  const purchases = Array.isArray(source.purchases) ? source.purchases.slice(0, 2500) : [];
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
      path: `users/${dataUid}/purchases/${cleanId}`,
      data: {
        ownerId: dataUid,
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

  const finance = Array.isArray(source.finance) ? source.finance.slice(0, 2500) : [];
  for (const rawFn of finance) {
    if (!rawFn || typeof rawFn !== 'object') continue;
    const fn = rawFn as Record<string, unknown>;
    const jumlah = posNum(fn.jumlah, 0, MAX_CURRENCY_AMOUNT);
    if (jumlah <= 0) continue;
    const cleanId = sanitizeDocId(fn.id, 'fin');
    childWrites.push({
      type: 'set',
      path: `users/${dataUid}/finance/${cleanId}`,
      data: {
        ownerId: dataUid,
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

  const orders = Array.isArray(source.orders) ? source.orders.slice(0, 2500) : [];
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
      path: `users/${dataUid}/orders/${cleanId}`,
      data: {
        ownerId: dataUid,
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

  const notes = Array.isArray(source.notes) ? source.notes.slice(0, 2500) : [];
  for (const rawNt of notes) {
    if (!rawNt || typeof rawNt !== 'object') continue;
    const nt = rawNt as Record<string, unknown>;
    const cleanId = sanitizeDocId(nt.id, 'note');
    const kategori = ALLOWED_NOTE_CATEGORIES.has(String(nt.kategori))
      ? String(nt.kategori)
      : 'umum';
    const warna = ALLOWED_NOTE_COLORS.has(String(nt.warna)) ? String(nt.warna) : 'default';
    childWrites.push({
      type: 'set',
      path: `users/${dataUid}/notes/${cleanId}`,
      data: {
        ownerId: dataUid,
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

export async function bootstrapBusinessDataDirect(
  dataUid: string,
  fallbackDisplayName: string,
  dataset: UsahaKuData | null
): Promise<void> {
  const profileSnap = await getDoc(doc(fbDb, 'users', dataUid, 'profile', 'business'));
  if (profileSnap.exists()) return;

  if (dataset) {
    const { parentWrites, childWrites } = buildDatasetWritesClient(
      dataUid,
      fallbackDisplayName,
      dataset as unknown as Record<string, unknown>,
      false
    );
    await commitBatchInChunks(parentWrites, OperationType.WRITE);
    if (childWrites.length > 0) {
      await commitBatchInChunks(childWrites, OperationType.WRITE);
    }
  } else {
    await commitBatchInChunks(
      [
        {
          type: 'set',
          path: `users/${dataUid}/profile/business`,
          data: {
            ownerId: dataUid,
            namaUsaha: 'Usaha Saya',
            taglineUsaha: 'Kelola Usaha Lebih Mudah, Kembangkan Lebih Cepat.',
            kategoriUsaha: 'UMKM',
            alamat: '',
            telepon: '',
            namaPemilik: clip(fallbackDisplayName, 100, 'Pemilik Usaha'),
            emailPemilik: '',
            avatarUrl: DEFAULT_AVATAR_URL,
            mataUang: 'IDR',
            batasStokMenipisDefault: 5,
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
        },
      ],
      OperationType.CREATE
    );
  }
}

export async function commitOpsDirect(dataUid: string, ops: DirectBatchOp[]): Promise<void> {
  if (ops.length === 0) return;

  const writes: Array<{
    type: 'set' | 'update' | 'delete';
    path: string;
    data?: Record<string, unknown>;
    serverTimestampFields?: string[];
  }> = [];

  for (const op of ops) {
    if (!ALLOWED_COLLECTIONS.has(op.col) || !VALID_ID_RE.test(op.id)) {
      throw new DirectBackendError(400, 'Target koleksi atau ID dokumen tidak valid.');
    }
    if (op.col === 'profile' && op.id !== 'business') {
      throw new DirectBackendError(400, 'ID profil tidak valid.');
    }

    const docPath = `users/${dataUid}/${op.col}/${op.id}`;
    if (op.type === 'delete') {
      writes.push({ type: 'delete', path: docPath });
      continue;
    }

    const cleanPayload = sanitizePlainObject(op.data || {});
    delete cleanPayload.createdAt;
    delete cleanPayload.updatedAt;

    if (op.col === 'profile' && 'avatarUrl' in cleanPayload) {
      cleanPayload.avatarUrl = sanitizeAvatarDirect(cleanPayload.avatarUrl);
    }
    if ((op.col === 'sales' || op.col === 'purchases') && Array.isArray(cleanPayload.items)) {
      cleanPayload.items = cleanPayload.items.slice(0, 50);
    }
    if (op.col === 'suppliers' && Array.isArray(cleanPayload.produkDisediakan)) {
      cleanPayload.produkDisediakan = cleanPayload.produkDisediakan.slice(0, 50);
    }

    if (op.type === 'set') {
      cleanPayload.ownerId = dataUid;
      writes.push({
        type: 'set',
        path: docPath,
        data: cleanPayload,
        serverTimestampFields: COLLECTIONS_WITH_UPDATED_AT.has(op.col)
          ? ['createdAt', 'updatedAt']
          : ['createdAt'],
      });
    } else {
      delete cleanPayload.ownerId;
      writes.push({
        type: 'update',
        path: docPath,
        data: cleanPayload,
        serverTimestampFields: COLLECTIONS_WITH_UPDATED_AT.has(op.col) ? ['updatedAt'] : [],
      });
    }
  }

  await commitBatchInChunks(writes, OperationType.WRITE);
}

export async function deleteAllBusinessDataDirect(dataUid: string): Promise<void> {
  const results = await Promise.all(
    USER_DATA_COLLECTIONS.map(async (col) => {
      const colPath = `users/${dataUid}/${col}`;
      try {
        const q = query(
          collection(fbDb, 'users', dataUid, col),
          where('ownerId', '==', dataUid),
          limit(2500)
        );
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ col, id: d.id }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
      }
    })
  );

  const deleteWrites: Array<{ type: 'delete'; path: string }> = [];
  for (const list of results) {
    for (const item of list) {
      deleteWrites.push({
        type: 'delete',
        path: `users/${dataUid}/${item.col}/${item.id}`,
      });
    }
  }

  await commitBatchInChunks(deleteWrites, OperationType.DELETE);
}

export async function importBusinessDataDirect(
  dataUid: string,
  fallbackDisplayName: string,
  dataset: UsahaKuData
): Promise<void> {
  const profileSnap = await getDoc(doc(fbDb, 'users', dataUid, 'profile', 'business'));
  await deleteAllBusinessDataDirect(dataUid);

  const { parentWrites, childWrites } = buildDatasetWritesClient(
    dataUid,
    fallbackDisplayName,
    dataset as unknown as Record<string, unknown>,
    profileSnap.exists()
  );

  await commitBatchInChunks(parentWrites, OperationType.WRITE);
  if (childWrites.length > 0) {
    await commitBatchInChunks(childWrites, OperationType.WRITE);
  }
}
