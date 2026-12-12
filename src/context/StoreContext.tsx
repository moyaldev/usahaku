import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createEmptyData, DEFAULT_AVATAR_URL, STORAGE_KEY } from '../services/storageAdapter';
import {
  AccessGrantRecord,
  AuthPublicStatus,
  AuthSessionUser,
  BusinessInsight,
  BusinessNote,
  BusinessProfile,
  Customer,
  DebtRecord,
  FinanceEntry,
  LicensePlan,
  NoteCategory,
  NoteColor,
  OrderAgenda,
  OrderStatus,
  PageKey,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  RegistrationRecord,
  RegistrationStatus,
  RememberedLoginEntry,
  Sale,
  SaleItem,
  StockHistory,
  Supplier,
  ToastMessage,
  UsahaKuData,
} from '../types/business';
import { generateDocNumber, generateId, toISODateLocal } from '../utils/formatters';
import { generateBusinessInsights } from '../utils/insights';
import { normalizeRegistrationId } from '../utils/licenseUtils';
import {
  clampFiniteNumber,
  MAX_CURRENCY_AMOUNT,
  MAX_QUANTITY_AMOUNT,
  safeJsonParse,
  sanitizeSafeUrl,
  validateBackupDataset,
} from '../utils/security';
import {
  DirectBackendError,
  DirectSessionState,
  bootstrapBusinessDataDirect,
  changePasswordDirect,
  commitOpsDirect,
  createRegistrationsDirect,
  deleteAllBusinessDataDirect,
  deleteRegistrationDirect,
  getDirectAuthStatus,
  importBusinessDataDirect,
  loadBusinessDataDirect,
  loginDirect,
  logoutDirect,
  refreshDirectSession,
  registerDirect,
  resetRegistrationPasswordDirect,
  resumeDirectSession,
  setupFirstAdminDirect,
  updateRegistrationStatusDirect,
} from '../services/directFirebaseBackend';

interface ActionResult {
  ok: boolean;
  message?: string;
}

interface CreateSaleInput {
  customerId?: string;
  customerName?: string;
  metodePembayaran: PaymentMethod;
  catatan: string;
  tanggal?: string;
  items: { productId: string; qty: number }[];
}

interface CreatePurchaseInput {
  supplierId: string;
  metodePembayaran: string;
  catatan: string;
  tanggal?: string;
  updateHargaModal: boolean;
  items: { productId: string; qty: number; hargaBeliSatuan: number }[];
}

interface ServerBatchOp {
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

interface SessionPayload {
  user?: AuthSessionUser;
  isAdmin: boolean;
  accessGrant: AccessGrantRecord | null;
  adminRegistrations: RegistrationRecord[];
}

interface AuthResponsePayload {
  ok: boolean;
  token?: string;
  rememberMe?: boolean;
  user?: AuthSessionUser;
  error?: string;
  adminAlreadyClaimed?: boolean;
}

interface ResumeResponsePayload {
  authenticated: boolean;
  rememberMe?: boolean;
  token?: string;
  user?: AuthSessionUser;
}

interface DataPayload {
  profileExists: boolean;
  data: UsahaKuData | null;
}

class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface StoreContextValue {
  user: AuthSessionUser | null;
  authStatus: AuthPublicStatus;
  authLoading: boolean;
  authSubmitting: boolean;
  authError: string | null;
  clearAuthError: () => void;
  syncLoading: boolean;
  isSyncingWrite: boolean;
  recentLogins: RememberedLoginEntry[];
  removeRecentLogin: (registrationId: string) => void;
  loginWithRegistration: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<ActionResult>;
  registerWithRegistration: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<ActionResult>;
  setupFirstAdmin: (
    registrationId: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<ActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<ActionResult>;
  logout: () => Promise<void>;

  // Manajemen Nomor Registrasi & Akses Admin
  isAdmin: boolean;
  hasLicenseAccess: boolean;
  accessGrant: AccessGrantRecord | null;
  adminRegistrations: RegistrationRecord[];
  refreshRegistrations: () => Promise<ActionResult>;
  createRegistrations: (params: {
    customRegistrationId?: string;
    count?: number;
    plan: LicensePlan;
    buyerLabel: string;
  }) => Promise<ActionResult & { registrationIds?: string[] }>;
  updateRegistrationStatus: (
    registrationId: string,
    status: Extract<RegistrationStatus, 'active' | 'revoked'>
  ) => Promise<ActionResult>;
  resetRegistrationPassword: (
    registrationId: string
  ) => Promise<ActionResult & { registrationId?: string }>;
  deleteRegistration: (registrationId: string) => Promise<ActionResult>;

  data: UsahaKuData;
  activePage: PageKey;
  setActivePage: (page: PageKey) => void;
  insights: BusinessInsight[];
  lowStockProducts: Product[];
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;

  // Produk & Stok
  addProduct: (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult;
  updateProduct: (id: string, input: Partial<Omit<Product, 'id' | 'createdAt'>>) => ActionResult;
  deleteProduct: (id: string) => ActionResult;
  adjustStock: (productId: string, newStock: number, catatan: string) => ActionResult;
  updateStockHistoryNote: (id: string, catatan: string) => ActionResult;
  deleteStockHistory: (id: string) => ActionResult;
  clearStockHistory: () => ActionResult;

  // Penjualan
  createSale: (input: CreateSaleInput) => ActionResult;
  updateSale: (saleId: string, input: CreateSaleInput) => ActionResult;
  cancelSale: (saleId: string) => ActionResult;
  deleteSale: (saleId: string) => ActionResult;
  deleteCancelledSales: () => ActionResult;

  // Pelanggan & Utang
  addCustomer: (
    input: Omit<Customer, 'id' | 'totalPembelian' | 'jumlahTransaksi' | 'totalUtang' | 'createdAt'>
  ) => ActionResult;
  updateCustomer: (id: string, input: Partial<Omit<Customer, 'id' | 'createdAt'>>) => ActionResult;
  deleteCustomer: (id: string) => ActionResult;
  recordDebtTransaction: (
    customerId: string,
    tipe: 'tambah_utang' | 'bayar_utang',
    jumlah: number,
    metode: string,
    catatan: string
  ) => ActionResult;
  updateDebtRecord: (
    id: string,
    input: { jumlah: number; metode: string; catatan: string; tanggal: string }
  ) => ActionResult;
  deleteDebtRecord: (id: string) => ActionResult;

  // Pemasok
  addSupplier: (input: Omit<Supplier, 'id' | 'createdAt'>) => ActionResult;
  updateSupplier: (id: string, input: Partial<Omit<Supplier, 'id' | 'createdAt'>>) => ActionResult;
  deleteSupplier: (id: string) => ActionResult;

  // Pembelian
  createPurchase: (input: CreatePurchaseInput) => ActionResult;
  updatePurchase: (purchaseId: string, input: CreatePurchaseInput) => ActionResult;
  deletePurchase: (purchaseId: string) => ActionResult;

  // Keuangan
  addFinanceEntry: (input: Omit<FinanceEntry, 'id'>) => ActionResult;
  updateFinanceEntry: (id: string, input: Partial<Omit<FinanceEntry, 'id'>>) => ActionResult;
  deleteFinanceEntry: (id: string) => ActionResult;

  // Pesanan & Agenda
  addOrder: (input: Omit<OrderAgenda, 'id'>) => ActionResult;
  updateOrder: (id: string, input: Partial<Omit<OrderAgenda, 'id'>>) => ActionResult;
  updateOrderStatus: (id: string, status: OrderStatus) => ActionResult;
  deleteOrder: (id: string) => ActionResult;

  // Catatan Usaha
  addNote: (input: {
    judul: string;
    isi: string;
    kategori: NoteCategory;
    warna: NoteColor;
    disematkan: boolean;
    tanggal?: string;
  }) => ActionResult;
  updateNote: (
    id: string,
    input: Partial<{
      judul: string;
      isi: string;
      kategori: NoteCategory;
      warna: NoteColor;
      disematkan: boolean;
      tanggal: string;
    }>
  ) => ActionResult;
  togglePinNote: (id: string) => ActionResult;
  deleteNote: (id: string) => ActionResult;

  // Pengaturan & Backup
  updateProfile: (profile: BusinessProfile) => ActionResult;
  importBackupData: (rawOrData: string | UsahaKuData) => ActionResult;
  clearAllData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const ALLOWED_PAYMENT_METHODS: PaymentMethod[] = [
  'Tunai',
  'QRIS',
  'Transfer Bank',
  'E-Wallet',
  'Utang / Kasbon',
];

const ALLOWED_ORDER_STATUSES: OrderStatus[] = ['menunggu', 'diproses', 'selesai', 'dibatalkan'];

const ALLOWED_NOTE_CATEGORIES: NoteCategory[] = ['umum', 'ide', 'operasional', 'belanja', 'penting'];
const ALLOWED_NOTE_COLORS: NoteColor[] = ['default', 'emerald', 'amber', 'sky', 'rose'];

function clip(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  if (!s) return fallback.slice(0, maxLen);
  return s.slice(0, maxLen);
}

function nonNeg(val: unknown, fallback = 0, max = MAX_CURRENCY_AMOUNT): number {
  return clampFiniteNumber(val, 0, max, fallback);
}

function posNum(val: unknown, fallback = 1, max = MAX_QUANTITY_AMOUNT): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : fallback;
}

function sanitizeAvatarUrl(url: unknown): string {
  return sanitizeSafeUrl(url, DEFAULT_AVATAR_URL);
}

function safeToIsoTimestamp(raw: string | undefined, fallbackIso: string): string {
  if (!raw || !raw.trim()) return fallbackIso;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallbackIso : parsed.toISOString();
}

const RECENT_LOGINS_STORAGE_KEY = 'usahaku_recent_logins_v1';
const VALID_REMEMBERED_ID_RE = /^[A-Z0-9_-]{4,64}$/;
const MAX_RECENT_LOGINS = 5;

function readRecentLogins(): RememberedLoginEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_LOGINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = safeJsonParse<unknown>(raw, 16_384);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: RememberedLoginEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const registrationId = normalizeRegistrationId(
        typeof obj.registrationId === 'string' ? obj.registrationId : ''
      );
      if (!VALID_REMEMBERED_ID_RE.test(registrationId) || seen.has(registrationId)) continue;
      seen.add(registrationId);
      const displayName = clip(obj.displayName, 80, registrationId);
      const rawDate = typeof obj.lastLoginAt === 'string' ? obj.lastLoginAt : '';
      const lastLoginAt =
        rawDate && !Number.isNaN(Date.parse(rawDate))
          ? rawDate.slice(0, 40)
          : new Date().toISOString();
      result.push({ registrationId, displayName, lastLoginAt });
      if (result.length >= MAX_RECENT_LOGINS) break;
    }
    return result;
  } catch {
    return [];
  }
}

function writeRecentLogins(entries: RememberedLoginEntry[]): void {
  try {
    localStorage.setItem(RECENT_LOGINS_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_RECENT_LOGINS)));
  } catch {
    // ignore storage quota or restricted browsing context
  }
}

async function apiFetch<T>(
  sessionToken: string | null,
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'UsahaKu-SPA');
  if (sessionToken) {
    headers.set('Authorization', `Bearer ${sessionToken}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : typeof parsed.message === 'string'
        ? parsed.message
        : 'Gagal terhubung ke server aplikasi.';
    const errCode = typeof parsed.code === 'string' ? parsed.code : undefined;
    throw new ApiRequestError(res.status, errMsg, errCode);
  }

  return parsed as T;
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Opaque session token held exclusively in React memory (never localStorage/sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);
  const backendModeRef = useRef<'server' | 'firebase'>('server');
  const directWorkspaceUidRef = useRef<string>('');
  const directResetVersionRef = useRef<number>(0);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef<number>(0);
  const lastFocusRefreshRef = useRef<number>(0);

  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthPublicStatus>({
    adminConfigured: true,
    envAdminPasscodeSet: false,
    adminIdHint: 'ADMIN',
  });
  const [authLoading, setAuthLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [pendingWrites, setPendingWrites] = useState(0);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [accessGrant, setAccessGrant] = useState<AccessGrantRecord | null>(null);
  const [adminRegistrations, setAdminRegistrations] = useState<RegistrationRecord[]>([]);
  const [recentLogins, setRecentLogins] = useState<RememberedLoginEntry[]>(() => readRecentLogins());

  const [data, setData] = useState<UsahaKuData>(() => createEmptyData());
  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const beginWrite = useCallback(() => {
    pendingWritesRef.current += 1;
    setPendingWrites(pendingWritesRef.current);
  }, []);

  const endWrite = useCallback(() => {
    pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
    setPendingWrites(pendingWritesRef.current);
  }, []);

  const hasLicenseAccess = Boolean(user && (isAdmin || accessGrant?.status === 'active'));

  if (fatalError) {
    throw fatalError;
  }

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const resetClientSession = useCallback(() => {
    sessionTokenRef.current = null;
    directWorkspaceUidRef.current = '';
    directResetVersionRef.current = 0;
    setUser(null);
    setIsAdmin(false);
    setAccessGrant(null);
    setAdminRegistrations([]);
    setData(createEmptyData());
    setActivePage('dashboard');
    setSyncLoading(false);
  }, []);

  const applyDirectSession = useCallback((state: DirectSessionState) => {
    sessionTokenRef.current = state.user.uid;
    directWorkspaceUidRef.current = state.workspaceUid;
    directResetVersionRef.current = state.resetVersion;
    setUser(state.user);
    setIsAdmin(state.isAdmin);
    setAccessGrant(state.accessGrant);
    setAdminRegistrations(state.adminRegistrations);
    if (state.isAdmin) {
      setAuthStatus((prev) => ({
        ...prev,
        adminConfigured: true,
        envAdminPasscodeSet: Boolean(state.envAdminPasscodeManaged),
        adminIdHint: state.user.registrationId || prev.adminIdHint,
      }));
    }
    setAuthError(null);
  }, []);

  const handleServerError = useCallback(
    (err: unknown, silent = false) => {
      if (
        (err instanceof ApiRequestError || err instanceof DirectBackendError) &&
        (err.status === 429 || err.code === 'QUOTA_EXCEEDED')
      ) {
        setFatalError(new Error(err.message));
        return;
      }
      if (
        err instanceof Error &&
        err.message.startsWith('{"error":') &&
        err.message.includes('"operationType"')
      ) {
        setFatalError(err);
        return;
      }
      if (
        (err instanceof ApiRequestError || err instanceof DirectBackendError) &&
        err.status === 401
      ) {
        resetClientSession();
        setAuthError(err.message || 'Sesi Anda telah berakhir. Silakan masuk kembali.');
        return;
      }
      if (!silent) {
        const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan perubahan ke cloud.';
        notify('error', 'Sinkronisasi Cloud Gagal', msg);
      }
    },
    [notify, resetClientSession]
  );

  const refreshAuthStatus = useCallback(async () => {
    try {
      if (backendModeRef.current === 'firebase') {
        const directStatus = await getDirectAuthStatus();
        setAuthStatus(directStatus);
        return;
      }
      const status = await apiFetch<AuthPublicStatus>(null, '/api/auth/status');
      setAuthStatus({
        adminConfigured: Boolean(status.adminConfigured),
        envAdminPasscodeSet: Boolean(status.envAdminPasscodeSet),
        adminIdHint: status.adminIdHint || 'ADMIN',
      });
    } catch {
      // Keep default status if check fails
    }
  }, []);

  const recordRecentLogin = useCallback((authUser: AuthSessionUser) => {
    const registrationId = normalizeRegistrationId(authUser.registrationId || '');
    if (!VALID_REMEMBERED_ID_RE.test(registrationId)) return;
    const entry: RememberedLoginEntry = {
      registrationId,
      displayName: clip(authUser.displayName, 80, registrationId),
      lastLoginAt: new Date().toISOString(),
    };
    setRecentLogins((prev) => {
      const next = [entry, ...prev.filter((item) => item.registrationId !== registrationId)].slice(
        0,
        MAX_RECENT_LOGINS
      );
      writeRecentLogins(next);
      return next;
    });
  }, []);

  const removeRecentLogin = useCallback((rawRegId: string) => {
    const registrationId = normalizeRegistrationId(rawRegId || '');
    setRecentLogins((prev) => {
      const next = prev.filter((item) => item.registrationId !== registrationId);
      writeRecentLogins(next);
      return next;
    });
  }, []);

  const loadSession = useCallback(async (): Promise<SessionPayload | null> => {
    const token = sessionTokenRef.current;
    if (!token) return null;
    if (backendModeRef.current === 'firebase') {
      const directState = await refreshDirectSession();
      if (!directState) return null;
      applyDirectSession(directState);
      return {
        user: directState.user,
        isAdmin: directState.isAdmin,
        accessGrant: directState.accessGrant,
        adminRegistrations: directState.adminRegistrations,
      };
    }
    const session = await apiFetch<SessionPayload>(token, '/api/session');
    if (session.user) {
      setUser(session.user);
    }
    setIsAdmin(Boolean(session.isAdmin));
    setAccessGrant(session.accessGrant || null);
    setAdminRegistrations(
      Array.isArray(session.adminRegistrations) ? session.adminRegistrations : []
    );
    return session;
  }, [applyDirectSession]);

  // Detect backend availability (Express server vs static GitHub Pages -> Direct Firebase) and resume session
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
      const forceDirect =
        import.meta.env.VITE_FIREBASE_DIRECT_MODE === 'true' ||
        host.endsWith('.github.io') ||
        (typeof window !== 'undefined' && window.location.protocol === 'file:');

      let useFirebaseDirect = forceDirect;
      if (!useFirebaseDirect) {
        try {
          const probeRes = await fetch('/api/auth/status', {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'UsahaKu-SPA' },
          });
          const ct = (probeRes.headers.get('content-type') || '').toLowerCase();
          if (probeRes.ok && ct.includes('application/json')) {
            const parsed = (await probeRes.json()) as Partial<AuthPublicStatus>;
            if (typeof parsed.adminIdHint === 'string') {
              if (!cancelled) {
                setAuthStatus({
                  adminConfigured: Boolean(parsed.adminConfigured),
                  envAdminPasscodeSet: Boolean(parsed.envAdminPasscodeSet),
                  adminIdHint: parsed.adminIdHint || 'ADMIN',
                });
              }
            } else {
              useFirebaseDirect = true;
            }
          } else {
            useFirebaseDirect = true;
          }
        } catch {
          useFirebaseDirect = true;
        }
      }

      backendModeRef.current = useFirebaseDirect ? 'firebase' : 'server';

      if (useFirebaseDirect) {
        await refreshAuthStatus();
        try {
          const directState = await resumeDirectSession();
          if (!cancelled && directState) {
            applyDirectSession(directState);
            recordRecentLogin(directState.user);
          }
        } catch {
          if (!cancelled) {
            resetClientSession();
          }
        }
      } else {
        try {
          const resume = await apiFetch<ResumeResponsePayload>(null, '/api/auth/resume');
          if (!cancelled && resume.authenticated && resume.token && resume.user) {
            sessionTokenRef.current = resume.token;
            setUser(resume.user);
            setIsAdmin(Boolean(resume.user.isAdmin));
            setAuthError(null);
            await loadSession();
            if (resume.rememberMe !== false) {
              recordRecentLogin(resume.user);
            }
          }
        } catch {
          if (!cancelled) {
            resetClientSession();
          }
        }
      }

      if (!cancelled) {
        setAuthLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [applyDirectSession, loadSession, recordRecentLogin, refreshAuthStatus, resetClientSession]);

  const loadBusinessData = useCallback(async (): Promise<void> => {
    const token = sessionTokenRef.current;
    if (!token) return;

    if (backendModeRef.current === 'firebase') {
      const dataUid = directWorkspaceUidRef.current || token;
      const fallbackName = user?.displayName || 'Pemilik Usaha';
      const res = await loadBusinessDataDirect(dataUid, fallbackName);
      if (res.profileExists && res.data) {
        setData({
          ...res.data,
          notes: Array.isArray(res.data.notes) ? res.data.notes : [],
        });
        return;
      }

      let localCandidate: UsahaKuData | null = null;
      try {
        const rawLocal = localStorage.getItem(STORAGE_KEY);
        if (rawLocal) {
          const parsed = validateBackupDataset(rawLocal);
          const hasRecords =
            (parsed?.products?.length || 0) > 0 ||
            (parsed?.sales?.length || 0) > 0 ||
            (parsed?.customers?.length || 0) > 0 ||
            (parsed?.suppliers?.length || 0) > 0 ||
            (parsed?.finance?.length || 0) > 0 ||
            (parsed?.orders?.length || 0) > 0 ||
            (parsed?.notes?.length || 0) > 0 ||
            (parsed?.profile?.namaUsaha && parsed.profile.namaUsaha !== 'Usaha Saya');
          if (hasRecords) {
            localCandidate = parsed;
          }
        }
      } catch {
        localCandidate = null;
      }

      await bootstrapBusinessDataDirect(dataUid, fallbackName, localCandidate);

      if (localCandidate) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
        notify(
          'success',
          'Data lokal tersinkronkan ke cloud',
          'Catatan Anda sebelumnya kini tersimpan aman di akun UsahaKu Anda.'
        );
      }

      const fresh = await loadBusinessDataDirect(dataUid, fallbackName);
      if (fresh.data) {
        setData({
          ...fresh.data,
          notes: Array.isArray(fresh.data.notes) ? fresh.data.notes : [],
        });
      }
      return;
    }

    const res = await apiFetch<DataPayload>(token, '/api/data');
    if (res.profileExists && res.data) {
      setData({
        ...res.data,
        notes: Array.isArray(res.data.notes) ? res.data.notes : [],
      });
      return;
    }

    // Check if any pre-login local cache exists
    let localCandidate: UsahaKuData | null = null;
    try {
      const rawLocal = localStorage.getItem(STORAGE_KEY);
      if (rawLocal) {
        const parsed = validateBackupDataset(rawLocal);
        const hasRecords =
          (parsed?.products?.length || 0) > 0 ||
          (parsed?.sales?.length || 0) > 0 ||
          (parsed?.customers?.length || 0) > 0 ||
          (parsed?.suppliers?.length || 0) > 0 ||
          (parsed?.finance?.length || 0) > 0 ||
          (parsed?.orders?.length || 0) > 0 ||
          (parsed?.notes?.length || 0) > 0 ||
          (parsed?.profile?.namaUsaha && parsed.profile.namaUsaha !== 'Usaha Saya');
        if (hasRecords) {
          localCandidate = parsed;
        }
      }
    } catch {
      localCandidate = null;
    }

    await apiFetch<{ ok: boolean }>(token, '/api/data/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ dataset: localCandidate }),
    });

    if (localCandidate) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      notify(
        'success',
        'Data lokal tersinkronkan ke cloud',
        'Catatan Anda sebelumnya kini tersimpan aman di akun UsahaKu Anda.'
      );
    }

    const fresh = await apiFetch<DataPayload>(token, '/api/data');
    if (fresh.data) {
      setData({
        ...fresh.data,
        notes: Array.isArray(fresh.data.notes) ? fresh.data.notes : [],
      });
    }
  }, [notify, user?.displayName]);

  // Effect: Load Business Data Once Authenticated Session Is Active
  useEffect(() => {
    if (!user || !hasLicenseAccess || !sessionTokenRef.current) {
      setSyncLoading(false);
      if (!user) {
        setData(createEmptyData());
      }
      return;
    }

    let isCancelled = false;
    const initSync = async () => {
      setSyncLoading(true);
      try {
        await loadBusinessData();
      } catch (err) {
        if (!isCancelled) {
          handleServerError(err);
        }
      } finally {
        if (!isCancelled) {
          setSyncLoading(false);
        }
      }
    };

    void initSync();

    const handleWindowFocus = () => {
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 20_000) return;
      if (!sessionTokenRef.current || pendingWritesRef.current > 0) return;
      lastFocusRefreshRef.current = now;
      void (async () => {
        await writeChainRef.current.catch(() => {});
        if (!sessionTokenRef.current || pendingWritesRef.current > 0) return;
        await Promise.all([
          loadSession().catch((err) => handleServerError(err, true)),
          loadBusinessData().catch((err) => handleServerError(err, true)),
        ]);
      })();
    };

    window.addEventListener('focus', handleWindowFocus);
    return () => {
      isCancelled = true;
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [handleServerError, hasLicenseAccess, loadBusinessData, loadSession, user]);

  useEffect(() => {
    if (pendingWrites <= 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [pendingWrites]);

  const establishSessionFromAuth = useCallback(
    async (res: AuthResponsePayload, shouldRemember = true) => {
      if (!res.ok || !res.token || !res.user) {
        throw new Error(res.error || 'Respons autentikasi tidak valid.');
      }
      sessionTokenRef.current = res.token;
      setUser(res.user);
      setIsAdmin(Boolean(res.user.isAdmin));
      setAuthError(null);
      await loadSession();
      if (shouldRemember && res.rememberMe !== false) {
        recordRecentLogin(res.user);
      }
    },
    [loadSession, recordRecentLogin]
  );

  const loginWithRegistration = useCallback(
    async (rawRegId: string, password: string, rememberMe = true): Promise<ActionResult> => {
      const registrationId = normalizeRegistrationId(rawRegId);
      if (!registrationId || !password) {
        const msg = 'ID Registrasi dan Password wajib diisi.';
        setAuthError(msg);
        return { ok: false, message: msg };
      }

      setAuthSubmitting(true);
      setAuthError(null);
      try {
        if (backendModeRef.current === 'firebase') {
          const state = await loginDirect(registrationId, password, rememberMe);
          applyDirectSession(state);
          if (rememberMe) {
            recordRecentLogin(state.user);
          }
          notify(
            'success',
            'Berhasil Masuk',
            `Selamat datang, ${state.user.displayName || registrationId}.`
          );
          return { ok: true };
        }
        const res = await apiFetch<AuthResponsePayload>(null, '/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ registrationId, password, rememberMe }),
        });
        await establishSessionFromAuth(res, rememberMe);
        notify('success', 'Berhasil Masuk', `Selamat datang, ${res.user?.displayName || registrationId}.`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal masuk. Periksa ID Registrasi dan password Anda.';
        setAuthError(msg);
        return { ok: false, message: msg };
      } finally {
        setAuthSubmitting(false);
      }
    },
    [applyDirectSession, establishSessionFromAuth, notify, recordRecentLogin]
  );

  const registerWithRegistration = useCallback(
    async (rawRegId: string, password: string, rememberMe = true): Promise<ActionResult> => {
      const registrationId = normalizeRegistrationId(rawRegId);
      if (registrationId.length < 4) {
        const msg = 'Masukkan ID Registrasi resmi yang diberikan oleh 081997525144.';
        setAuthError(msg);
        return { ok: false, message: msg };
      }
      if (password.length < 8 || password.length > 128) {
        const msg = 'Password minimal 8 karakter dan maksimal 128 karakter.';
        setAuthError(msg);
        return { ok: false, message: msg };
      }

      setAuthSubmitting(true);
      setAuthError(null);
      try {
        if (backendModeRef.current === 'firebase') {
          const state = await registerDirect(registrationId, password, rememberMe);
          applyDirectSession(state);
          if (rememberMe) {
            recordRecentLogin(state.user);
          }
          notify(
            'success',
            'Password Berhasil Dibuat & Akun Aktif!',
            `ID Registrasi ${registrationId} kini aktif.`
          );
          return { ok: true };
        }
        const res = await apiFetch<AuthResponsePayload>(null, '/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ registrationId, password, rememberMe }),
        });
        await establishSessionFromAuth(res, rememberMe);
        notify(
          'success',
          'Password Berhasil Dibuat & Akun Aktif!',
          `ID Registrasi ${registrationId} kini aktif.`
        );
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan ID Registrasi.';
        setAuthError(msg);
        return { ok: false, message: msg };
      } finally {
        setAuthSubmitting(false);
      }
    },
    [applyDirectSession, establishSessionFromAuth, notify, recordRecentLogin]
  );

  const setupFirstAdmin = useCallback(
    async (rawRegId: string, password: string, rememberMe = true): Promise<ActionResult> => {
      const registrationId = normalizeRegistrationId(rawRegId || authStatus.adminIdHint);
      if (password.length < 8 || password.length > 128) {
        const msg = 'Password Admin minimal 8 karakter dan maksimal 128 karakter.';
        setAuthError(msg);
        return { ok: false, message: msg };
      }

      setAuthSubmitting(true);
      setAuthError(null);
      try {
        if (backendModeRef.current === 'firebase') {
          const state = await setupFirstAdminDirect(registrationId, password, rememberMe);
          applyDirectSession(state);
          await refreshAuthStatus();
          if (rememberMe) {
            recordRecentLogin(state.user);
          }
          notify(
            'success',
            'Akun Admin Aktif',
            'Anda kini dapat membuat dan mengelola nomor registrasi pengguna.'
          );
          return { ok: true };
        }
        const res = await apiFetch<AuthResponsePayload>(null, '/api/auth/admin-setup', {
          method: 'POST',
          body: JSON.stringify({ registrationId, password, rememberMe }),
        });
        await establishSessionFromAuth(res, rememberMe);
        await refreshAuthStatus();
        notify('success', 'Akun Admin Aktif', 'Anda kini dapat membuat dan mengelola nomor registrasi pengguna.');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyiapkan akun Admin.';
        setAuthError(msg);
        if (
          (err instanceof ApiRequestError || err instanceof DirectBackendError) &&
          err.status === 409
        ) {
          await refreshAuthStatus();
        }
        return { ok: false, message: msg };
      } finally {
        setAuthSubmitting(false);
      }
    },
    [
      applyDirectSession,
      authStatus.adminIdHint,
      establishSessionFromAuth,
      notify,
      recordRecentLogin,
      refreshAuthStatus,
    ]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<ActionResult> => {
      const token = sessionTokenRef.current;
      if (!user || !token) {
        return { ok: false, message: 'Silakan masuk terlebih dahulu.' };
      }
      if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
        return {
          ok: false,
          message: 'Password lama wajib diisi dan password baru minimal 8 karakter.',
        };
      }

      beginWrite();
      try {
        if (backendModeRef.current === 'firebase') {
          await changePasswordDirect(currentPassword, newPassword, {
            registrationId: user.registrationId,
            isAdmin,
            resetVersion: directResetVersionRef.current,
          });
          notify(
            'success',
            'Password Berhasil Diperbarui',
            'Gunakan password baru untuk login berikutnya.'
          );
          return { ok: true };
        }
        const res = await apiFetch<{ ok: boolean; token?: string }>(
          token,
          '/api/auth/change-password',
          {
            method: 'POST',
            body: JSON.stringify({ currentPassword, newPassword }),
          }
        );
        if (res.token) {
          sessionTokenRef.current = res.token;
        }
        notify('success', 'Password Berhasil Diperbarui', 'Gunakan password baru untuk login berikutnya.');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memperbarui password.';
        notify('error', 'Gagal Mengubah Password', msg);
        return { ok: false, message: msg };
      } finally {
        endWrite();
      }
    },
    [beginWrite, endWrite, isAdmin, notify, user]
  );

  const logout = useCallback(async () => {
    await writeChainRef.current.catch(() => {});
    const token = sessionTokenRef.current;
    try {
      if (backendModeRef.current === 'firebase') {
        await logoutDirect();
      } else {
        await apiFetch(token, '/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore network failure on logout
    } finally {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      resetClientSession();
      setAuthError(null);
      notify('info', 'Anda telah keluar dari akun');
    }
  }, [notify, resetClientSession]);

  // --- MANAJEMEN NOMOR REGISTRASI (KHUSUS ADMIN) ---
  const refreshRegistrations = useCallback(async (): Promise<ActionResult> => {
    const token = sessionTokenRef.current;
    if (!user || !isAdmin || !token) {
      return { ok: false, message: 'Hanya Admin yang dapat menyinkronkan daftar registrasi.' };
    }
    try {
      await loadSession();
      return { ok: true };
    } catch (err) {
      handleServerError(err);
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal menyinkronkan daftar registrasi.',
      };
    }
  }, [handleServerError, isAdmin, loadSession, user]);

  const createRegistrations = useCallback(
    async ({
      customRegistrationId,
      count,
      plan,
      buyerLabel,
    }: {
      customRegistrationId?: string;
      count?: number;
      plan: LicensePlan;
      buyerLabel: string;
    }): Promise<ActionResult & { registrationIds?: string[] }> => {
      const token = sessionTokenRef.current;
      if (!user || !isAdmin || !token) {
        return { ok: false, message: 'Hanya Admin yang dapat membuat nomor registrasi.' };
      }

      beginWrite();
      try {
        if (backendModeRef.current === 'firebase') {
          const directRes = await createRegistrationsDirect({
            customRegistrationId: customRegistrationId
              ? normalizeRegistrationId(customRegistrationId)
              : undefined,
            count,
            plan,
            buyerLabel,
          });
          setAdminRegistrations(directRes.adminRegistrations);
          notify(
            'success',
            `${directRes.registrationIds.length} ID Registrasi berhasil dibuat`,
            'Bagikan ID Registrasi ini ke pelanggan agar mereka dapat membuat password sendiri.'
          );
          return { ok: true, registrationIds: directRes.registrationIds };
        }
        const res = await apiFetch<{
          ok: boolean;
          registrationIds?: string[];
          adminRegistrations?: RegistrationRecord[];
        }>(token, '/api/admin/registrations', {
          method: 'POST',
          body: JSON.stringify({
            customRegistrationId: customRegistrationId ? normalizeRegistrationId(customRegistrationId) : undefined,
            count,
            plan,
            buyerLabel,
          }),
        });
        if (Array.isArray(res.adminRegistrations)) {
          setAdminRegistrations(res.adminRegistrations);
        } else {
          await loadSession();
        }
        const created = res.registrationIds || [];
        notify(
          'success',
          `${created.length} ID Registrasi berhasil dibuat`,
          'Bagikan ID Registrasi ini ke pelanggan agar mereka dapat membuat password sendiri.'
        );
        return { ok: true, registrationIds: created };
      } catch (err) {
        handleServerError(err);
        await loadSession().catch(() => {});
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal membuat ID Registrasi.',
        };
      } finally {
        endWrite();
      }
    },
    [beginWrite, endWrite, handleServerError, isAdmin, loadSession, notify, user]
  );

  const updateRegistrationStatus = useCallback(
    async (
      registrationId: string,
      nextStatus: Extract<RegistrationStatus, 'active' | 'revoked'>
    ): Promise<ActionResult> => {
      const token = sessionTokenRef.current;
      if (!user || !isAdmin || !token) {
        return { ok: false, message: 'Hanya Admin yang dapat mengubah status ID Registrasi.' };
      }

      beginWrite();
      try {
        if (backendModeRef.current === 'firebase') {
          const updatedList = await updateRegistrationStatusDirect(registrationId, nextStatus);
          setAdminRegistrations(updatedList);
          notify(
            'success',
            nextStatus === 'revoked'
              ? `Akses ID ${registrationId} dinonaktifkan`
              : `Akses ID ${registrationId} diaktifkan kembali`
          );
          return { ok: true };
        }
        const res = await apiFetch<{ ok: boolean; adminRegistrations?: RegistrationRecord[] }>(
          token,
          `/api/admin/registrations/${encodeURIComponent(registrationId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ status: nextStatus }),
          }
        );
        if (Array.isArray(res.adminRegistrations)) {
          setAdminRegistrations(res.adminRegistrations);
        } else {
          await loadSession();
        }
        notify(
          'success',
          nextStatus === 'revoked'
            ? `Akses ID ${registrationId} dinonaktifkan`
            : `Akses ID ${registrationId} diaktifkan kembali`
        );
        return { ok: true };
      } catch (err) {
        handleServerError(err);
        await loadSession().catch(() => {});
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal memperbarui status ID Registrasi.',
        };
      } finally {
        endWrite();
      }
    },
    [beginWrite, endWrite, handleServerError, isAdmin, loadSession, notify, user]
  );

  const deleteRegistration = useCallback(
    async (registrationId: string): Promise<ActionResult> => {
      const token = sessionTokenRef.current;
      if (!user || !isAdmin || !token) {
        return { ok: false, message: 'Hanya Admin yang dapat menghapus ID Registrasi.' };
      }

      beginWrite();
      try {
        if (backendModeRef.current === 'firebase') {
          const updatedList = await deleteRegistrationDirect(registrationId);
          setAdminRegistrations(updatedList);
          notify('success', `ID Registrasi ${registrationId} dihapus dari aplikasi & database`);
          return { ok: true };
        }
        const res = await apiFetch<{ ok: boolean; adminRegistrations?: RegistrationRecord[] }>(
          token,
          `/api/admin/registrations/${encodeURIComponent(registrationId)}`,
          {
            method: 'DELETE',
          }
        );
        if (Array.isArray(res.adminRegistrations)) {
          setAdminRegistrations(res.adminRegistrations);
        } else {
          await loadSession();
        }
        notify('success', `ID Registrasi ${registrationId} dihapus dari aplikasi & database`);
        return { ok: true };
      } catch (err) {
        handleServerError(err);
        await loadSession().catch(() => {});
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal menghapus ID Registrasi dari database.',
        };
      } finally {
        endWrite();
      }
    },
    [beginWrite, endWrite, handleServerError, isAdmin, loadSession, notify, user]
  );

  const resetRegistrationPassword = useCallback(
    async (
      registrationId: string
    ): Promise<ActionResult & { registrationId?: string }> => {
      const token = sessionTokenRef.current;
      if (!user || !isAdmin || !token) {
        return { ok: false, message: 'Hanya Admin yang dapat mereset password ID Registrasi.' };
      }

      beginWrite();
      try {
        if (backendModeRef.current === 'firebase') {
          const directRes = await resetRegistrationPasswordDirect(registrationId);
          setAdminRegistrations(directRes.adminRegistrations);
          notify(
            'success',
            'Password Berhasil Direset',
            directRes.workspacePreserved
              ? `Password lama dinonaktifkan. Pelanggan tetap memakai ID Registrasi "${directRes.registrationId}" di tab "Buat Password" untuk membuat password baru — seluruh data usaha lama tetap aman dan otomatis terhubung.`
              : `ID Registrasi "${directRes.registrationId}" siap digunakan kembali di tab "Buat Password" untuk membuat password baru.`
          );
          return { ok: true, registrationId: directRes.registrationId };
        }
        const res = await apiFetch<{
          ok: boolean;
          registrationId?: string;
          resetVersion?: number;
          workspacePreserved?: boolean;
          adminRegistrations?: RegistrationRecord[];
        }>(token, `/api/admin/registrations/${encodeURIComponent(registrationId)}/reset`, {
          method: 'POST',
        });
        if (Array.isArray(res.adminRegistrations)) {
          setAdminRegistrations(res.adminRegistrations);
        } else {
          await loadSession();
        }
        const targetId = res.registrationId || registrationId;
        notify(
          'success',
          'Password Berhasil Direset',
          res.workspacePreserved
            ? `Password lama dinonaktifkan. Pelanggan tetap memakai ID Registrasi "${targetId}" di tab "Buat Password" untuk membuat password baru — seluruh data usaha lama tetap aman dan otomatis terhubung.`
            : `ID Registrasi "${targetId}" siap digunakan kembali di tab "Buat Password" untuk membuat password baru.`
        );
        return { ok: true, registrationId: targetId };
      } catch (err) {
        handleServerError(err);
        await loadSession().catch(() => {});
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal mereset password ID Registrasi.',
        };
      } finally {
        endWrite();
      }
    },
    [beginWrite, endWrite, handleServerError, isAdmin, loadSession, notify, user]
  );

  const enqueueServerTask = useCallback(
    (task: (token: string) => Promise<void>) => {
      const token = sessionTokenRef.current;
      if (!token) return;
      beginWrite();
      writeChainRef.current = writeChainRef.current
        .then(() => {
          const activeToken = sessionTokenRef.current;
          if (!activeToken) return Promise.resolve();
          return task(activeToken);
        })
        .catch(async (err) => {
          handleServerError(err);
          try {
            await loadBusinessData();
          } catch {
            // ignore secondary sync failure
          }
        })
        .finally(() => {
          endWrite();
        });
    },
    [beginWrite, endWrite, handleServerError, loadBusinessData]
  );

  const commitOps = useCallback(
    (ops: ServerBatchOp[]) => {
      if (!user || !sessionTokenRef.current || ops.length === 0) return;
      if (backendModeRef.current === 'firebase') {
        const dataUid = directWorkspaceUidRef.current || user.uid;
        enqueueServerTask(async () => {
          await commitOpsDirect(dataUid, ops);
        });
        return;
      }
      const isPureDeleteBatch = ops.every((op) => op.type === 'delete');
      if (isPureDeleteBatch && ops.length > 400) {
        enqueueServerTask(async (token) => {
          for (let i = 0; i < ops.length; i += 400) {
            const chunk = ops.slice(i, i + 400);
            await apiFetch(token, '/api/data/commit', {
              method: 'POST',
              body: JSON.stringify({ ops: chunk }),
            });
          }
        });
        return;
      }
      enqueueServerTask(async (token) => {
        await apiFetch(token, '/api/data/commit', {
          method: 'POST',
          body: JSON.stringify({ ops }),
        });
      });
    },
    [enqueueServerTask, user]
  );

  const lowStockProducts = useMemo(
    () => data.products.filter((p) => p.stok <= p.stokMinimum).sort((a, b) => a.stok - b.stok),
    [data.products]
  );

  const insights = useMemo(() => generateBusinessInsights(data), [data]);

  // --- PRODUK & STOK ---
  const addProduct = useCallback(
    (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): ActionResult => {
      if (!user) return { ok: false, message: 'Silakan masuk terlebih dahulu' };
      if (!input.nama.trim()) {
        notify('error', 'Nama produk wajib diisi');
        return { ok: false, message: 'Nama produk wajib diisi' };
      }
      const uid = user.uid;
      const productId = generateId('prd');
      const nowIso = new Date().toISOString();
      const stok = nonNeg(input.stok, 0);
      const sku = clip(input.sku, 60, `SKU-${Math.floor(1000 + Math.random() * 9000)}`);
      const nama = clip(input.nama, 150, 'Produk');
      const kategori = clip(input.kategori, 80, 'Umum');
      const hargaModal = nonNeg(input.hargaModal, 0);
      const hargaJual = nonNeg(input.hargaJual, 0);
      const stokMinimum = nonNeg(input.stokMinimum, 5);
      const satuan = clip(input.satuan, 30, 'pcs');

      const newProduct: Product = {
        id: productId,
        sku,
        nama,
        kategori,
        hargaModal,
        hargaJual,
        stok,
        stokMinimum,
        satuan,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const ops: ServerBatchOp[] = [
        {
          type: 'set',
          col: 'products',
          id: productId,
          data: {
            ownerId: uid,
            sku,
            nama,
            kategori,
            hargaModal,
            hargaJual,
            stok,
            stokMinimum,
            satuan,
          },
        },
      ];

      let newHist: StockHistory | null = null;
      if (stok > 0) {
        const histId = generateId('stk');
        newHist = {
          id: histId,
          productId,
          productName: nama,
          tipe: 'masuk',
          jumlah: stok,
          stokSebelum: 0,
          stokSesudah: stok,
          referensi: 'Stok Awal',
          catatan: 'Penambahan produk baru',
          tanggal: nowIso,
        };
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId,
            productName: nama,
            tipe: 'masuk',
            jumlah: stok,
            stokSebelum: 0,
            stokSesudah: stok,
            referensi: 'Stok Awal',
            catatan: 'Penambahan produk baru',
            tanggal: nowIso,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        products: [newProduct, ...prev.products],
        stockHistory: newHist ? [newHist, ...prev.stockHistory] : prev.stockHistory,
      }));

      commitOps(ops);
      notify('success', 'Produk ditambahkan', `${nama} berhasil disimpan.`);
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateProduct = useCallback(
    (id: string, input: Partial<Omit<Product, 'id' | 'createdAt'>>): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.products.find((p) => p.id === id);
      if (!existing) {
        notify('error', 'Produk tidak ditemukan');
        return { ok: false };
      }

      const uid = user.uid;
      const nowIso = new Date().toISOString();
      const nextStok =
        typeof input.stok === 'number' ? nonNeg(input.stok, existing.stok) : existing.stok;
      const nextNama = clip(input.nama ?? existing.nama, 150, existing.nama);
      const nextSku = clip(input.sku ?? existing.sku, 60, existing.sku);
      const nextKategori = clip(input.kategori ?? existing.kategori, 80, existing.kategori);
      const nextModal = nonNeg(input.hargaModal ?? existing.hargaModal, existing.hargaModal);
      const nextJual = nonNeg(input.hargaJual ?? existing.hargaJual, existing.hargaJual);
      const nextMin = nonNeg(input.stokMinimum ?? existing.stokMinimum, existing.stokMinimum);
      const nextSatuan = clip(input.satuan ?? existing.satuan, 30, existing.satuan);

      const ops: ServerBatchOp[] = [
        {
          type: 'update',
          col: 'products',
          id,
          data: {
            sku: nextSku,
            nama: nextNama,
            kategori: nextKategori,
            hargaModal: nextModal,
            hargaJual: nextJual,
            stok: nextStok,
            stokMinimum: nextMin,
            satuan: nextSatuan,
          },
        },
      ];

      let newHist: StockHistory | null = null;
      if (nextStok !== existing.stok) {
        const diff = nextStok - existing.stok;
        const histId = generateId('stk');
        const catatan = clip(`Penyesuaian stok (${diff > 0 ? `+${diff}` : diff})`, 300);
        newHist = {
          id: histId,
          productId: existing.id,
          productName: nextNama,
          tipe: 'penyesuaian',
          jumlah: Math.abs(diff),
          stokSebelum: existing.stok,
          stokSesudah: nextStok,
          referensi: 'Edit Produk',
          catatan,
          tanggal: nowIso,
        };
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: existing.id,
            productName: nextNama,
            tipe: 'penyesuaian',
            jumlah: Math.abs(diff),
            stokSebelum: existing.stok,
            stokSesudah: nextStok,
            referensi: 'Edit Produk',
            catatan,
            tanggal: nowIso,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        products: prev.products.map((p) =>
          p.id === id
            ? {
                ...p,
                sku: nextSku,
                nama: nextNama,
                kategori: nextKategori,
                hargaModal: nextModal,
                hargaJual: nextJual,
                stok: nextStok,
                stokMinimum: nextMin,
                satuan: nextSatuan,
                updatedAt: nowIso,
              }
            : p
        ),
        stockHistory: newHist ? [newHist, ...prev.stockHistory] : prev.stockHistory,
      }));

      commitOps(ops);
      notify('success', 'Produk diperbarui');
      return { ok: true };
    },
    [commitOps, data.products, notify, user]
  );

  const deleteProduct = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.products.find((p) => p.id === id);
      if (!target) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        products: prev.products.filter((p) => p.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'products', id }]);
      notify('success', 'Produk dihapus', `${target.nama} telah dihapus dari daftar produk.`);
      return { ok: true };
    },
    [commitOps, data.products, notify, user]
  );

  const adjustStock = useCallback(
    (productId: string, newStock: number, catatan: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.products.find((p) => p.id === productId);
      if (!target) return { ok: false };
      if (!Number.isFinite(newStock) || newStock < 0) {
        notify('error', 'Stok tidak boleh kurang dari 0');
        return { ok: false };
      }
      const diff = newStock - target.stok;
      if (diff === 0) {
        notify('info', 'Tidak ada perubahan stok');
        return { ok: true };
      }

      const uid = user.uid;
      const nowIso = new Date().toISOString();
      const histId = generateId('stk');
      const cleanCat = clip(catatan.trim() || `Koreksi stok (${diff > 0 ? `+${diff}` : diff})`, 300);

      const newHist: StockHistory = {
        id: histId,
        productId: target.id,
        productName: clip(target.nama, 150),
        tipe: 'penyesuaian',
        jumlah: Math.abs(diff),
        stokSebelum: target.stok,
        stokSesudah: newStock,
        referensi: 'Penyesuaian Manual',
        catatan: cleanCat,
        tanggal: nowIso,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, stok: newStock, updatedAt: nowIso } : p
        ),
        stockHistory: [newHist, ...prev.stockHistory],
      }));

      commitOps([
        { type: 'update', col: 'products', id: productId, data: { stok: newStock } },
        {
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: target.id,
            productName: clip(target.nama, 150),
            tipe: 'penyesuaian',
            jumlah: Math.abs(diff),
            stokSebelum: target.stok,
            stokSesudah: newStock,
            referensi: 'Penyesuaian Manual',
            catatan: cleanCat,
            tanggal: nowIso,
          },
        },
      ]);

      notify('success', 'Stok disesuaikan', `${target.nama} kini tersedia ${newStock} ${target.satuan}.`);
      return { ok: true };
    },
    [commitOps, data.products, notify, user]
  );

  const updateStockHistoryNote = useCallback(
    (id: string, catatan: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.stockHistory.find((h) => h.id === id);
      if (!target) return { ok: false };
      const cleanCat = clip(catatan, 300, '');

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        stockHistory: prev.stockHistory.map((h) =>
          h.id === id ? { ...h, catatan: cleanCat } : h
        ),
      }));

      commitOps([{ type: 'update', col: 'stockHistory', id, data: { catatan: cleanCat } }]);
      notify('success', 'Catatan riwayat stok diperbarui');
      return { ok: true };
    },
    [commitOps, data.stockHistory, notify, user]
  );

  const deleteStockHistory = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.stockHistory.find((h) => h.id === id);
      if (!target) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        stockHistory: prev.stockHistory.filter((h) => h.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'stockHistory', id }]);
      notify('success', 'Riwayat stok dihapus');
      return { ok: true };
    },
    [commitOps, data.stockHistory, notify, user]
  );

  const clearStockHistory = useCallback((): ActionResult => {
    if (!user) return { ok: false };
    if (data.stockHistory.length === 0) return { ok: true };

    const ops: ServerBatchOp[] = data.stockHistory.map((h) => ({
      type: 'delete',
      col: 'stockHistory',
      id: h.id,
    }));

    setData((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      stockHistory: [],
    }));

    commitOps(ops);
    notify('success', 'Semua riwayat pergerakan stok dibersihkan');
    return { ok: true };
  }, [commitOps, data.stockHistory, notify, user]);

  // --- PENJUALAN ---
  const createSale = useCallback(
    (input: CreateSaleInput): ActionResult => {
      if (!user) return { ok: false };
      if (input.items.length === 0) {
        notify('error', 'Pilih minimal 1 produk untuk dijual');
        return { ok: false, message: 'Keranjang kosong' };
      }
      if (input.items.length > 50) {
        notify('error', 'Maksimal 50 jenis produk dalam satu transaksi');
        return { ok: false };
      }

      const saleItems: SaleItem[] = [];
      const productMap = new Map<string, Product>();

      for (const reqItem of input.items) {
        const product = data.products.find((p) => p.id === reqItem.productId);
        if (!product) {
          notify('error', 'Salah satu produk tidak ditemukan');
          return { ok: false };
        }
        if (reqItem.qty <= 0) {
          notify('error', `Jumlah untuk ${product.nama} harus lebih dari 0`);
          return { ok: false };
        }
        if (product.stok < reqItem.qty) {
          notify(
            'error',
            `Stok ${product.nama} tidak mencukupi`,
            `Tersedia ${product.stok} ${product.satuan}, diminta ${reqItem.qty}.`
          );
          return { ok: false };
        }

        const subtotal = product.hargaJual * reqItem.qty;
        const modalTotal = product.hargaModal * reqItem.qty;
        productMap.set(product.id, product);
        saleItems.push({
          productId: product.id,
          productName: clip(product.nama, 150),
          satuan: clip(product.satuan, 30),
          qty: reqItem.qty,
          hargaJual: product.hargaJual,
          hargaModal: product.hargaModal,
          subtotal,
          profit: subtotal - modalTotal,
        });
      }

      if (input.metodePembayaran === 'Utang / Kasbon' && !input.customerId) {
        notify('error', 'Pilih pelanggan untuk transaksi Kasbon / Utang');
        return { ok: false };
      }

      const customer = input.customerId
        ? data.customers.find((c) => c.id === input.customerId)
        : undefined;

      const totalHarga = saleItems.reduce((sum, i) => sum + i.subtotal, 0);
      const totalModal = saleItems.reduce((sum, i) => sum + i.hargaModal * i.qty, 0);
      const totalKeuntungan = totalHarga - totalModal;
      const nowIso = safeToIsoTimestamp(input.tanggal, new Date().toISOString());
      const dateOnly = nowIso.slice(0, 10);
      const saleId = generateId('sale');
      const nomorInvoice = generateDocNumber('INV');
      const customerName = clip(
        customer ? customer.nama : input.customerName?.trim() || 'Pelanggan Umum',
        120,
        'Pelanggan Umum'
      );
      const cleanCatatan = clip(input.catatan, 300);
      const uid = user.uid;

      const newSale: Sale = {
        id: saleId,
        nomorInvoice,
        tanggal: nowIso,
        customerId: customer?.id || undefined,
        customerName,
        items: saleItems,
        totalHarga,
        totalModal,
        totalKeuntungan,
        metodePembayaran: input.metodePembayaran,
        status: 'selesai',
        catatan: cleanCatatan,
      };

      const ops: ServerBatchOp[] = [
        {
          type: 'set',
          col: 'sales',
          id: saleId,
          data: {
            ownerId: uid,
            nomorInvoice,
            tanggal: nowIso,
            customerId: customer?.id || '',
            customerName,
            items: saleItems,
            totalHarga,
            totalModal,
            totalKeuntungan,
            metodePembayaran: input.metodePembayaran,
            status: 'selesai',
            catatan: cleanCatatan,
          },
        },
      ];

      const stockDeltaByProd = new Map<string, number>();
      const newHistList: StockHistory[] = [];
      for (const item of saleItems) {
        const prod = productMap.get(item.productId)!;
        const prevStok = stockDeltaByProd.has(prod.id) ? stockDeltaByProd.get(prod.id)! : prod.stok;
        const nextStok = Math.max(0, prevStok - item.qty);
        stockDeltaByProd.set(prod.id, nextStok);
        const histId = generateId('stk');
        const histItem: StockHistory = {
          id: histId,
          productId: prod.id,
          productName: item.productName,
          tipe: 'keluar',
          jumlah: item.qty,
          stokSebelum: prevStok,
          stokSesudah: nextStok,
          referensi: nomorInvoice,
          catatan: clip(`Penjualan ke ${customerName}`, 300),
          tanggal: nowIso,
        };
        newHistList.push(histItem);
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: prod.id,
            productName: item.productName,
            tipe: 'keluar',
            jumlah: item.qty,
            stokSebelum: prevStok,
            stokSesudah: nextStok,
            referensi: nomorInvoice,
            catatan: histItem.catatan,
            tanggal: nowIso,
          },
        });
      }

      for (const [prodId, nextStok] of stockDeltaByProd.entries()) {
        ops.push({
          type: 'update',
          col: 'products',
          id: prodId,
          data: { stok: nextStok },
        });
      }

      let newDebt: DebtRecord | null = null;
      if (customer) {
        const nextTotalPembelian = customer.totalPembelian + totalHarga;
        const nextJumlahTransaksi = customer.jumlahTransaksi + 1;
        const nextTotalUtang =
          input.metodePembayaran === 'Utang / Kasbon'
            ? customer.totalUtang + totalHarga
            : customer.totalUtang;

        ops.push({
          type: 'update',
          col: 'customers',
          id: customer.id,
          data: {
            totalPembelian: nextTotalPembelian,
            jumlahTransaksi: nextJumlahTransaksi,
            totalUtang: nextTotalUtang,
          },
        });

        if (input.metodePembayaran === 'Utang / Kasbon' && totalHarga > 0) {
          const debtId = generateId('debt');
          newDebt = {
            id: debtId,
            customerId: customer.id,
            customerName: clip(customer.nama, 120),
            tipe: 'tambah_utang',
            jumlah: totalHarga,
            metode: 'Utang / Kasbon',
            catatan: clip(`Transaksi penjualan ${nomorInvoice}`, 300),
            tanggal: nowIso,
            saleId,
          };
          ops.push({
            type: 'set',
            col: 'debtRecords',
            id: debtId,
            data: {
              ownerId: uid,
              customerId: customer.id,
              customerName: newDebt.customerName,
              tipe: 'tambah_utang',
              jumlah: totalHarga,
              metode: 'Utang / Kasbon',
              catatan: newDebt.catatan,
              tanggal: nowIso,
              saleId,
            },
          });
        }
      }

      let newFin: FinanceEntry | null = null;
      if (input.metodePembayaran !== 'Utang / Kasbon' && totalHarga > 0) {
        const finId = generateId('fin');
        newFin = {
          id: finId,
          tanggal: dateOnly,
          tipe: 'pemasukan',
          kategori: 'Penjualan Produk',
          deskripsi: clip(`Penjualan ${nomorInvoice} (${customerName})`, 300),
          jumlah: totalHarga,
          metode: input.metodePembayaran,
          referensiId: saleId,
        };
        ops.push({
          type: 'set',
          col: 'finance',
          id: finId,
          data: {
            ownerId: uid,
            tanggal: dateOnly,
            tipe: 'pemasukan',
            kategori: 'Penjualan Produk',
            deskripsi: newFin.deskripsi,
            jumlah: totalHarga,
            metode: input.metodePembayaran,
            referensiId: saleId,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        sales: [newSale, ...prev.sales].sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
        products: prev.products.map((p) =>
          stockDeltaByProd.has(p.id)
            ? { ...p, stok: stockDeltaByProd.get(p.id)!, updatedAt: nowIso }
            : p
        ),
        stockHistory: [...newHistList, ...prev.stockHistory],
        customers: customer
          ? prev.customers.map((c) =>
              c.id === customer.id
                ? {
                    ...c,
                    totalPembelian: c.totalPembelian + totalHarga,
                    jumlahTransaksi: c.jumlahTransaksi + 1,
                    totalUtang:
                      input.metodePembayaran === 'Utang / Kasbon'
                        ? c.totalUtang + totalHarga
                        : c.totalUtang,
                  }
                : c
            )
          : prev.customers,
        debtRecords: newDebt ? [newDebt, ...prev.debtRecords] : prev.debtRecords,
        finance: newFin ? [newFin, ...prev.finance] : prev.finance,
      }));

      commitOps(ops);
      notify(
        'success',
        `Transaksi ${nomorInvoice} tersimpan`,
        'Stok produk dan ringkasan keuangan otomatis diperbarui di cloud.'
      );
      return { ok: true };
    },
    [commitOps, data.customers, data.products, notify, user]
  );

  const cancelSale = useCallback(
    (saleId: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.sales.find((s) => s.id === saleId);
      if (!target) {
        notify('error', 'Transaksi tidak ditemukan');
        return { ok: false };
      }
      if (target.status === 'dibatalkan') {
        notify('info', 'Transaksi ini sudah dibatalkan');
        return { ok: false };
      }

      const uid = user.uid;
      const nowIso = new Date().toISOString();
      const ops: ServerBatchOp[] = [
        { type: 'update', col: 'sales', id: saleId, data: { status: 'dibatalkan' } },
      ];

      const stockAfterByProd = new Map<string, number>();
      const newHistList: StockHistory[] = [];
      for (const item of target.items) {
        const prod = data.products.find((p) => p.id === item.productId);
        if (!prod) continue;
        const prevStok = stockAfterByProd.has(prod.id) ? stockAfterByProd.get(prod.id)! : prod.stok;
        const nextStok = prevStok + item.qty;
        stockAfterByProd.set(prod.id, nextStok);
        const histId = generateId('stk');
        const histItem: StockHistory = {
          id: histId,
          productId: prod.id,
          productName: clip(item.productName, 150),
          tipe: 'retur_batal',
          jumlah: item.qty,
          stokSebelum: prevStok,
          stokSesudah: nextStok,
          referensi: clip(target.nomorInvoice, 100),
          catatan: clip(`Pengembalian stok dari pembatalan ${target.nomorInvoice}`, 300),
          tanggal: nowIso,
        };
        newHistList.push(histItem);
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: prod.id,
            productName: histItem.productName,
            tipe: 'retur_batal',
            jumlah: item.qty,
            stokSebelum: prevStok,
            stokSesudah: nextStok,
            referensi: histItem.referensi,
            catatan: histItem.catatan,
            tanggal: nowIso,
          },
        });
      }

      for (const [prodId, nextStok] of stockAfterByProd.entries()) {
        ops.push({ type: 'update', col: 'products', id: prodId, data: { stok: nextStok } });
      }

      let newDebt: DebtRecord | null = null;
      const customer = target.customerId
        ? data.customers.find((c) => c.id === target.customerId)
        : undefined;
      if (customer) {
        ops.push({
          type: 'update',
          col: 'customers',
          id: customer.id,
          data: {
            totalPembelian: Math.max(0, customer.totalPembelian - target.totalHarga),
            jumlahTransaksi: Math.max(0, customer.jumlahTransaksi - 1),
            totalUtang:
              target.metodePembayaran === 'Utang / Kasbon'
                ? Math.max(0, customer.totalUtang - target.totalHarga)
                : customer.totalUtang,
          },
        });

        if (target.metodePembayaran === 'Utang / Kasbon' && target.totalHarga > 0) {
          const debtId = generateId('debt');
          newDebt = {
            id: debtId,
            customerId: customer.id,
            customerName: clip(target.customerName, 120),
            tipe: 'bayar_utang',
            jumlah: target.totalHarga,
            metode: 'Pembatalan Transaksi',
            catatan: clip(`Koreksi utang karena pembatalan ${target.nomorInvoice}`, 300),
            tanggal: nowIso,
            saleId: target.id,
          };
          ops.push({
            type: 'set',
            col: 'debtRecords',
            id: debtId,
            data: {
              ownerId: uid,
              customerId: customer.id,
              customerName: newDebt.customerName,
              tipe: 'bayar_utang',
              jumlah: target.totalHarga,
              metode: 'Pembatalan Transaksi',
              catatan: newDebt.catatan,
              tanggal: nowIso,
              saleId: target.id,
            },
          });
        }
      }

      const linkedFinanceIds = new Set(
        data.finance.filter((f) => f.referensiId === saleId).map((f) => f.id)
      );
      for (const finId of linkedFinanceIds) {
        ops.push({ type: 'delete', col: 'finance', id: finId });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'dibatalkan' } : s)),
        products: prev.products.map((p) =>
          stockAfterByProd.has(p.id)
            ? { ...p, stok: stockAfterByProd.get(p.id)!, updatedAt: nowIso }
            : p
        ),
        stockHistory: [...newHistList, ...prev.stockHistory],
        customers: customer
          ? prev.customers.map((c) =>
              c.id === customer.id
                ? {
                    ...c,
                    totalPembelian: Math.max(0, c.totalPembelian - target.totalHarga),
                    jumlahTransaksi: Math.max(0, c.jumlahTransaksi - 1),
                    totalUtang:
                      target.metodePembayaran === 'Utang / Kasbon'
                        ? Math.max(0, c.totalUtang - target.totalHarga)
                        : c.totalUtang,
                  }
                : c
            )
          : prev.customers,
        debtRecords: newDebt ? [newDebt, ...prev.debtRecords] : prev.debtRecords,
        finance: prev.finance.filter((f) => !linkedFinanceIds.has(f.id)),
      }));

      commitOps(ops);
      notify(
        'warning',
        `Transaksi ${target.nomorInvoice} dibatalkan`,
        'Stok barang telah dikembalikan ke gudang.'
      );
      return { ok: true };
    },
    [commitOps, data.customers, data.finance, data.products, data.sales, notify, user]
  );

  const updateSale = useCallback(
    (saleId: string, input: CreateSaleInput): ActionResult => {
      if (!user) return { ok: false };
      const target = data.sales.find((s) => s.id === saleId);
      if (!target) {
        notify('error', 'Transaksi tidak ditemukan');
        return { ok: false };
      }
      if (target.status === 'dibatalkan') {
        notify('error', 'Transaksi yang sudah dibatalkan tidak dapat diubah');
        return { ok: false };
      }
      if (input.items.length === 0) {
        notify('error', 'Pilih minimal 1 produk untuk dijual');
        return { ok: false };
      }
      if (input.items.length > 50) {
        notify('error', 'Maksimal 50 jenis produk dalam satu transaksi');
        return { ok: false };
      }
      if (input.metodePembayaran === 'Utang / Kasbon' && !input.customerId) {
        notify('error', 'Pilih pelanggan untuk transaksi Kasbon / Utang');
        return { ok: false };
      }

      const oldQtyByProd = new Map<string, number>();
      const oldItemByProd = new Map<string, SaleItem>();
      for (const oldItem of target.items) {
        oldQtyByProd.set(oldItem.productId, (oldQtyByProd.get(oldItem.productId) || 0) + oldItem.qty);
        if (!oldItemByProd.has(oldItem.productId)) {
          oldItemByProd.set(oldItem.productId, oldItem);
        }
      }

      const newQtyByProd = new Map<string, number>();
      for (const req of input.items) {
        newQtyByProd.set(req.productId, (newQtyByProd.get(req.productId) || 0) + req.qty);
      }

      const nextSaleItems: SaleItem[] = [];
      for (const reqItem of input.items) {
        if (reqItem.qty <= 0) {
          notify('error', 'Jumlah produk harus lebih dari 0');
          return { ok: false };
        }
        const prod = data.products.find((p) => p.id === reqItem.productId);
        const oldItem = oldItemByProd.get(reqItem.productId);
        if (prod) {
          const oldQty = oldQtyByProd.get(prod.id) || 0;
          const maxAvailable = prod.stok + oldQty;
          const totalRequestedForProd = newQtyByProd.get(prod.id) || 0;
          if (totalRequestedForProd > maxAvailable) {
            notify(
              'error',
              `Stok ${prod.nama} tidak mencukupi`,
              `Tersedia ${maxAvailable} ${prod.satuan}, diminta ${totalRequestedForProd}.`
            );
            return { ok: false };
          }
          const unitPrice = oldItem ? oldItem.hargaJual : prod.hargaJual;
          const unitModal = oldItem ? oldItem.hargaModal : prod.hargaModal;
          const subtotal = unitPrice * reqItem.qty;
          const modalTotal = unitModal * reqItem.qty;
          nextSaleItems.push({
            productId: prod.id,
            productName: clip(prod.nama, 150),
            satuan: clip(prod.satuan, 30),
            qty: reqItem.qty,
            hargaJual: unitPrice,
            hargaModal: unitModal,
            subtotal,
            profit: subtotal - modalTotal,
          });
        } else if (oldItem) {
          const subtotal = oldItem.hargaJual * reqItem.qty;
          const modalTotal = oldItem.hargaModal * reqItem.qty;
          nextSaleItems.push({
            ...oldItem,
            qty: reqItem.qty,
            subtotal,
            profit: subtotal - modalTotal,
          });
        } else {
          notify('error', 'Salah satu produk tidak ditemukan');
          return { ok: false };
        }
      }

      const newTotalHarga = nextSaleItems.reduce((sum, i) => sum + i.subtotal, 0);
      const newTotalModal = nextSaleItems.reduce((sum, i) => sum + i.hargaModal * i.qty, 0);
      const newTotalKeuntungan = newTotalHarga - newTotalModal;

      const customer = input.customerId
        ? data.customers.find((c) => c.id === input.customerId)
        : undefined;
      const newCustomerName = clip(
        customer ? customer.nama : input.customerName?.trim() || 'Pelanggan Umum',
        120,
        'Pelanggan Umum'
      );
      const nowIso = safeToIsoTimestamp(input.tanggal, target.tanggal);
      const dateOnly = nowIso.slice(0, 10);
      const cleanCatatan = clip(input.catatan, 300);
      const uid = user.uid;
      const updateNow = new Date().toISOString();

      const ops: ServerBatchOp[] = [
        {
          type: 'update',
          col: 'sales',
          id: saleId,
          data: {
            tanggal: clip(nowIso, 40, target.tanggal),
            customerId: customer?.id || '',
            customerName: newCustomerName,
            items: nextSaleItems,
            totalHarga: newTotalHarga,
            totalModal: newTotalModal,
            totalKeuntungan: newTotalKeuntungan,
            metodePembayaran: input.metodePembayaran,
            catatan: cleanCatatan,
          },
        },
      ];

      const prodNextStok = new Map<string, number>();
      const newHistList: StockHistory[] = [];
      const affectedProductIds = new Set<string>([
        ...Array.from(oldQtyByProd.keys()),
        ...Array.from(newQtyByProd.keys()),
      ]);
      for (const prodId of affectedProductIds) {
        const prod = data.products.find((p) => p.id === prodId);
        if (!prod) continue;
        const oldQ = oldQtyByProd.get(prodId) || 0;
        const newQ = newQtyByProd.get(prodId) || 0;
        if (oldQ === newQ) continue;
        const nextStok = Math.max(0, prod.stok + oldQ - newQ);
        prodNextStok.set(prod.id, nextStok);
        ops.push({ type: 'update', col: 'products', id: prod.id, data: { stok: nextStok } });
        const histId = generateId('stk');
        const histItem: StockHistory = {
          id: histId,
          productId: prod.id,
          productName: clip(prod.nama, 150),
          tipe: 'penyesuaian',
          jumlah: Math.abs(nextStok - prod.stok),
          stokSebelum: prod.stok,
          stokSesudah: nextStok,
          referensi: clip(target.nomorInvoice, 100),
          catatan: clip(`Edit penjualan ${target.nomorInvoice}`, 300),
          tanggal: updateNow,
        };
        newHistList.push(histItem);
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: prod.id,
            productName: histItem.productName,
            tipe: 'penyesuaian',
            jumlah: histItem.jumlah,
            stokSebelum: prod.stok,
            stokSesudah: nextStok,
            referensi: histItem.referensi,
            catatan: histItem.catatan,
            tanggal: updateNow,
          },
        });
      }

      const custDeltas = new Map<string, { pembelian: number; transaksi: number; utang: number }>();
      if (target.customerId) {
        custDeltas.set(target.customerId, {
          pembelian: -target.totalHarga,
          transaksi: -1,
          utang: target.metodePembayaran === 'Utang / Kasbon' ? -target.totalHarga : 0,
        });
      }
      if (customer) {
        const curr = custDeltas.get(customer.id) || { pembelian: 0, transaksi: 0, utang: 0 };
        custDeltas.set(customer.id, {
          pembelian: curr.pembelian + newTotalHarga,
          transaksi: curr.transaksi + 1,
          utang: curr.utang + (input.metodePembayaran === 'Utang / Kasbon' ? newTotalHarga : 0),
        });
      }
      const custUpdates = new Map<
        string,
        { totalPembelian: number; jumlahTransaksi: number; totalUtang: number }
      >();
      for (const [cId, delta] of custDeltas.entries()) {
        const cust = data.customers.find((c) => c.id === cId);
        if (!cust) continue;
        const nextVals = {
          totalPembelian: Math.max(0, cust.totalPembelian + delta.pembelian),
          jumlahTransaksi: Math.max(0, cust.jumlahTransaksi + delta.transaksi),
          totalUtang: Math.max(0, cust.totalUtang + delta.utang),
        };
        custUpdates.set(cust.id, nextVals);
        ops.push({ type: 'update', col: 'customers', id: cust.id, data: nextVals });
      }

      const linkedDebtIds = new Set(
        data.debtRecords.filter((d) => d.saleId === saleId).map((d) => d.id)
      );
      for (const debtId of linkedDebtIds) {
        ops.push({ type: 'delete', col: 'debtRecords', id: debtId });
      }
      let addedDebt: DebtRecord | null = null;
      if (customer && input.metodePembayaran === 'Utang / Kasbon' && newTotalHarga > 0) {
        const debtId = generateId('debt');
        addedDebt = {
          id: debtId,
          customerId: customer.id,
          customerName: clip(customer.nama, 120),
          tipe: 'tambah_utang',
          jumlah: newTotalHarga,
          metode: 'Utang / Kasbon',
          catatan: clip(`Transaksi penjualan ${target.nomorInvoice}`, 300),
          tanggal: nowIso,
          saleId,
        };
        ops.push({
          type: 'set',
          col: 'debtRecords',
          id: debtId,
          data: {
            ownerId: uid,
            customerId: customer.id,
            customerName: addedDebt.customerName,
            tipe: 'tambah_utang',
            jumlah: newTotalHarga,
            metode: 'Utang / Kasbon',
            catatan: addedDebt.catatan,
            tanggal: nowIso,
            saleId,
          },
        });
      }

      const linkedFinance = data.finance.filter((f) => f.referensiId === saleId);
      const removedFinIds = new Set<string>();
      let updatedFin: { id: string; fields: Partial<FinanceEntry> } | null = null;
      let addedFin: FinanceEntry | null = null;

      if (input.metodePembayaran !== 'Utang / Kasbon' && newTotalHarga > 0) {
        const desc = clip(`Penjualan ${target.nomorInvoice} (${newCustomerName})`, 300);
        if (linkedFinance.length > 0) {
          updatedFin = {
            id: linkedFinance[0].id,
            fields: {
              tanggal: dateOnly,
              tipe: 'pemasukan',
              kategori: 'Penjualan Produk',
              deskripsi: desc,
              jumlah: newTotalHarga,
              metode: input.metodePembayaran,
            },
          };
          ops.push({
            type: 'update',
            col: 'finance',
            id: linkedFinance[0].id,
            data: updatedFin.fields as Record<string, unknown>,
          });
          for (let i = 1; i < linkedFinance.length; i++) {
            removedFinIds.add(linkedFinance[i].id);
            ops.push({ type: 'delete', col: 'finance', id: linkedFinance[i].id });
          }
        } else {
          const finId = generateId('fin');
          addedFin = {
            id: finId,
            tanggal: dateOnly,
            tipe: 'pemasukan',
            kategori: 'Penjualan Produk',
            deskripsi: desc,
            jumlah: newTotalHarga,
            metode: input.metodePembayaran,
            referensiId: saleId,
          };
          ops.push({
            type: 'set',
            col: 'finance',
            id: finId,
            data: {
              ownerId: uid,
              tanggal: dateOnly,
              tipe: 'pemasukan',
              kategori: 'Penjualan Produk',
              deskripsi: desc,
              jumlah: newTotalHarga,
              metode: input.metodePembayaran,
              referensiId: saleId,
            },
          });
        }
      } else {
        for (const fin of linkedFinance) {
          removedFinIds.add(fin.id);
          ops.push({ type: 'delete', col: 'finance', id: fin.id });
        }
      }

      setData((prev) => {
        let nextFin = prev.finance
          .filter((f) => !removedFinIds.has(f.id))
          .map((f) => (updatedFin && f.id === updatedFin.id ? { ...f, ...updatedFin.fields } : f));
        if (addedFin) nextFin = [addedFin, ...nextFin];

        let nextDebts = prev.debtRecords.filter((d) => !linkedDebtIds.has(d.id));
        if (addedDebt) nextDebts = [addedDebt, ...nextDebts];

        return {
          ...prev,
          lastUpdated: updateNow,
          sales: prev.sales.map((s) =>
            s.id === saleId
              ? {
                  ...s,
                  tanggal: clip(nowIso, 40, target.tanggal),
                  customerId: customer?.id || undefined,
                  customerName: newCustomerName,
                  items: nextSaleItems,
                  totalHarga: newTotalHarga,
                  totalModal: newTotalModal,
                  totalKeuntungan: newTotalKeuntungan,
                  metodePembayaran: input.metodePembayaran,
                  catatan: cleanCatatan,
                }
              : s
          ),
          products: prev.products.map((p) =>
            prodNextStok.has(p.id)
              ? { ...p, stok: prodNextStok.get(p.id)!, updatedAt: updateNow }
              : p
          ),
          stockHistory: [...newHistList, ...prev.stockHistory],
          customers: prev.customers.map((c) =>
            custUpdates.has(c.id) ? { ...c, ...custUpdates.get(c.id)! } : c
          ),
          debtRecords: nextDebts,
          finance: nextFin,
        };
      });

      commitOps(ops);
      notify('success', `Transaksi ${target.nomorInvoice} diperbarui`);
      return { ok: true };
    },
    [commitOps, data.customers, data.debtRecords, data.finance, data.products, data.sales, notify, user]
  );

  const deleteSale = useCallback(
    (saleId: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.sales.find((s) => s.id === saleId);
      if (!target) {
        notify('error', 'Transaksi tidak ditemukan');
        return { ok: false };
      }

      const ops: ServerBatchOp[] = [{ type: 'delete', col: 'sales', id: saleId }];
      const prodNextStok = new Map<string, number>();
      let custPatch: {
        id: string;
        totalPembelian: number;
        jumlahTransaksi: number;
        totalUtang: number;
      } | null = null;

      if (target.status === 'selesai') {
        const qtyByProd = new Map<string, number>();
        for (const item of target.items) {
          qtyByProd.set(item.productId, (qtyByProd.get(item.productId) || 0) + item.qty);
        }
        for (const [prodId, qty] of qtyByProd.entries()) {
          const prod = data.products.find((p) => p.id === prodId);
          if (!prod) continue;
          const nextStok = prod.stok + qty;
          prodNextStok.set(prod.id, nextStok);
          ops.push({ type: 'update', col: 'products', id: prod.id, data: { stok: nextStok } });
        }

        if (target.customerId) {
          const customer = data.customers.find((c) => c.id === target.customerId);
          if (customer) {
            custPatch = {
              id: customer.id,
              totalPembelian: Math.max(0, customer.totalPembelian - target.totalHarga),
              jumlahTransaksi: Math.max(0, customer.jumlahTransaksi - 1),
              totalUtang:
                target.metodePembayaran === 'Utang / Kasbon'
                  ? Math.max(0, customer.totalUtang - target.totalHarga)
                  : customer.totalUtang,
            };
            ops.push({
              type: 'update',
              col: 'customers',
              id: customer.id,
              data: {
                totalPembelian: custPatch.totalPembelian,
                jumlahTransaksi: custPatch.jumlahTransaksi,
                totalUtang: custPatch.totalUtang,
              },
            });
          }
        }
      }

      const debtIds = new Set(
        data.debtRecords.filter((d) => d.saleId === saleId).map((d) => d.id)
      );
      for (const drId of debtIds) {
        ops.push({ type: 'delete', col: 'debtRecords', id: drId });
      }
      const finIds = new Set(
        data.finance.filter((f) => f.referensiId === saleId).map((f) => f.id)
      );
      for (const finId of finIds) {
        ops.push({ type: 'delete', col: 'finance', id: finId });
      }

      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        sales: prev.sales.filter((s) => s.id !== saleId),
        products: prev.products.map((p) =>
          prodNextStok.has(p.id) ? { ...p, stok: prodNextStok.get(p.id)!, updatedAt: nowIso } : p
        ),
        customers: custPatch
          ? prev.customers.map((c) =>
              c.id === custPatch!.id
                ? {
                    ...c,
                    totalPembelian: custPatch!.totalPembelian,
                    jumlahTransaksi: custPatch!.jumlahTransaksi,
                    totalUtang: custPatch!.totalUtang,
                  }
                : c
            )
          : prev.customers,
        debtRecords: prev.debtRecords.filter((d) => !debtIds.has(d.id)),
        finance: prev.finance.filter((f) => !finIds.has(f.id)),
      }));

      commitOps(ops);
      notify(
        'success',
        `Penjualan ${target.nomorInvoice} dihapus`,
        target.status === 'selesai'
          ? 'Stok produk dan catatan kas terkait telah disesuaikan.'
          : 'Riwayat transaksi dibatalkan telah dibersihkan.'
      );
      return { ok: true };
    },
    [commitOps, data.customers, data.debtRecords, data.finance, data.products, data.sales, notify, user]
  );

  const deleteCancelledSales = useCallback((): ActionResult => {
    if (!user) return { ok: false };
    const cancelled = data.sales.filter((s) => s.status === 'dibatalkan');
    if (cancelled.length === 0) return { ok: true };
    const cancelledIds = new Set(cancelled.map((s) => s.id));
    const ops: ServerBatchOp[] = [];

    for (const s of cancelled) {
      ops.push({ type: 'delete', col: 'sales', id: s.id });
    }
    const debtIds = new Set(
      data.debtRecords.filter((d) => d.saleId && cancelledIds.has(d.saleId)).map((d) => d.id)
    );
    for (const drId of debtIds) {
      ops.push({ type: 'delete', col: 'debtRecords', id: drId });
    }
    const finIds = new Set(
      data.finance.filter((f) => f.referensiId && cancelledIds.has(f.referensiId)).map((f) => f.id)
    );
    for (const finId of finIds) {
      ops.push({ type: 'delete', col: 'finance', id: finId });
    }

    setData((prev) => ({
      ...prev,
      lastUpdated: new Date().toISOString(),
      sales: prev.sales.filter((s) => !cancelledIds.has(s.id)),
      debtRecords: prev.debtRecords.filter((d) => !debtIds.has(d.id)),
      finance: prev.finance.filter((f) => !finIds.has(f.id)),
    }));

    commitOps(ops);
    notify('success', `${cancelled.length} transaksi dibatalkan telah dihapus`);
    return { ok: true };
  }, [commitOps, data.debtRecords, data.finance, data.sales, notify, user]);

  // --- PELANGGAN & UTANG ---
  const addCustomer = useCallback(
    (
      input: Omit<Customer, 'id' | 'totalPembelian' | 'jumlahTransaksi' | 'totalUtang' | 'createdAt'>
    ): ActionResult => {
      if (!user) return { ok: false };
      if (!input.nama.trim()) {
        notify('error', 'Nama pelanggan wajib diisi');
        return { ok: false };
      }
      const uid = user.uid;
      const custId = generateId('cust');
      const nowIso = new Date().toISOString();
      const nama = clip(input.nama, 120);
      const kontak = clip(input.kontak, 40);
      const alamat = clip(input.alamat, 240);
      const catatan = clip(input.catatan, 300);

      const newCustomer: Customer = {
        id: custId,
        nama,
        kontak,
        alamat,
        catatan,
        totalPembelian: 0,
        jumlahTransaksi: 0,
        totalUtang: 0,
        createdAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        customers: [newCustomer, ...prev.customers],
      }));

      commitOps([
        {
          type: 'set',
          col: 'customers',
          id: custId,
          data: {
            ownerId: uid,
            nama,
            kontak,
            alamat,
            catatan,
            totalPembelian: 0,
            jumlahTransaksi: 0,
            totalUtang: 0,
          },
        },
      ]);

      notify('success', 'Pelanggan ditambahkan', `${nama} berhasil disimpan.`);
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateCustomer = useCallback(
    (id: string, input: Partial<Omit<Customer, 'id' | 'createdAt'>>): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.customers.find((c) => c.id === id);
      if (!existing) return { ok: false };

      const fields = {
        nama: clip(input.nama ?? existing.nama, 120, existing.nama),
        kontak: clip(input.kontak ?? existing.kontak, 40),
        alamat: clip(input.alamat ?? existing.alamat, 240),
        catatan: clip(input.catatan ?? existing.catatan, 300),
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        customers: prev.customers.map((c) => (c.id === id ? { ...c, ...fields } : c)),
      }));

      commitOps([{ type: 'update', col: 'customers', id, data: fields }]);
      notify('success', 'Data pelanggan diperbarui');
      return { ok: true };
    },
    [commitOps, data.customers, notify, user]
  );

  const deleteCustomer = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.customers.find((c) => c.id === id);
      if (!target) return { ok: false };

      const linkedDebtIds = new Set(
        data.debtRecords.filter((d) => d.customerId === id).map((d) => d.id)
      );
      const ops: ServerBatchOp[] = [{ type: 'delete', col: 'customers', id }];
      for (const debtId of linkedDebtIds) {
        ops.push({ type: 'delete', col: 'debtRecords', id: debtId });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        customers: prev.customers.filter((c) => c.id !== id),
        debtRecords: prev.debtRecords.filter((d) => !linkedDebtIds.has(d.id)),
      }));

      commitOps(ops);
      notify('success', 'Pelanggan dihapus', `${target.nama} telah dihapus.`);
      return { ok: true };
    },
    [commitOps, data.customers, data.debtRecords, notify, user]
  );

  const recordDebtTransaction = useCallback(
    (
      customerId: string,
      tipe: 'tambah_utang' | 'bayar_utang',
      jumlah: number,
      metode: string,
      catatan: string
    ): ActionResult => {
      if (!user) return { ok: false };
      const customer = data.customers.find((c) => c.id === customerId);
      if (!customer) return { ok: false };
      if (!Number.isFinite(jumlah) || jumlah <= 0) {
        notify('error', 'Nominal harus lebih dari 0');
        return { ok: false };
      }
      if (tipe === 'bayar_utang' && jumlah > customer.totalUtang) {
        notify('error', 'Nominal pembayaran melebihi sisa utang pelanggan');
        return { ok: false };
      }

      const uid = user.uid;
      const nowIso = new Date().toISOString();
      const recordId = generateId('debt');
      const nextUtang =
        tipe === 'tambah_utang'
          ? customer.totalUtang + jumlah
          : Math.max(0, customer.totalUtang - jumlah);
      const cleanMetode = clip(metode, 60, 'Tunai');
      const cleanCatatan = clip(
        catatan.trim() || (tipe === 'bayar_utang' ? 'Pembayaran utang' : 'Pencatatan utang'),
        300
      );

      const newDebt: DebtRecord = {
        id: recordId,
        customerId: customer.id,
        customerName: clip(customer.nama, 120),
        tipe,
        jumlah,
        metode: cleanMetode,
        catatan: cleanCatatan,
        tanggal: nowIso,
      };

      const ops: ServerBatchOp[] = [
        { type: 'update', col: 'customers', id: customerId, data: { totalUtang: nextUtang } },
        {
          type: 'set',
          col: 'debtRecords',
          id: recordId,
          data: {
            ownerId: uid,
            customerId: customer.id,
            customerName: newDebt.customerName,
            tipe,
            jumlah,
            metode: cleanMetode,
            catatan: cleanCatatan,
            tanggal: nowIso,
            saleId: '',
          },
        },
      ];

      let newFin: FinanceEntry | null = null;
      if (tipe === 'bayar_utang') {
        const finId = generateId('fin');
        const dateOnly = toISODateLocal(new Date());
        newFin = {
          id: finId,
          tanggal: dateOnly,
          tipe: 'pemasukan',
          kategori: 'Pelunasan Piutang',
          deskripsi: clip(`Pembayaran utang dari ${customer.nama}`, 300),
          jumlah,
          metode: cleanMetode,
          referensiId: recordId,
        };
        ops.push({
          type: 'set',
          col: 'finance',
          id: finId,
          data: {
            ownerId: uid,
            tanggal: dateOnly,
            tipe: 'pemasukan',
            kategori: 'Pelunasan Piutang',
            deskripsi: newFin.deskripsi,
            jumlah,
            metode: cleanMetode,
            referensiId: recordId,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, totalUtang: nextUtang } : c
        ),
        debtRecords: [newDebt, ...prev.debtRecords],
        finance: newFin ? [newFin, ...prev.finance] : prev.finance,
      }));

      commitOps(ops);
      notify(
        'success',
        tipe === 'bayar_utang' ? 'Pembayaran utang dicatat' : 'Catatan utang ditambahkan',
        `${customer.nama} · ${metode}`
      );
      return { ok: true };
    },
    [commitOps, data.customers, notify, user]
  );

  const updateDebtRecord = useCallback(
    (
      id: string,
      input: { jumlah: number; metode: string; catatan: string; tanggal: string }
    ): ActionResult => {
      if (!user) return { ok: false };
      const record = data.debtRecords.find((d) => d.id === id);
      if (!record) return { ok: false };
      if (!Number.isFinite(input.jumlah) || input.jumlah <= 0) {
        notify('error', 'Nominal harus lebih dari 0');
        return { ok: false };
      }
      const customer = data.customers.find((c) => c.id === record.customerId);
      const nextTanggal = clip(input.tanggal, 40, record.tanggal);
      const nextMetode = clip(input.metode, 60, record.metode || 'Tunai');
      const nextCatatan = clip(input.catatan, 300, '');

      const ops: ServerBatchOp[] = [];
      let nextUtang: number | null = null;
      if (customer) {
        const computed =
          record.tipe === 'tambah_utang'
            ? Math.max(0, customer.totalUtang - record.jumlah + input.jumlah)
            : customer.totalUtang + record.jumlah - input.jumlah;
        if (computed < 0) {
          notify('error', 'Nominal pembayaran melebihi sisa utang pelanggan');
          return { ok: false };
        }
        nextUtang = computed;
        ops.push({ type: 'update', col: 'customers', id: customer.id, data: { totalUtang: computed } });
      }

      ops.push({
        type: 'update',
        col: 'debtRecords',
        id,
        data: {
          jumlah: input.jumlah,
          metode: nextMetode,
          catatan: nextCatatan,
          tanggal: nextTanggal,
        },
      });

      const linkedFinIds = new Set<string>();
      for (const fin of data.finance.filter((f) => f.referensiId === id)) {
        linkedFinIds.add(fin.id);
        ops.push({
          type: 'update',
          col: 'finance',
          id: fin.id,
          data: {
            tanggal: nextTanggal.slice(0, 10),
            jumlah: input.jumlah,
            metode: nextMetode,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        customers:
          customer && nextUtang !== null
            ? prev.customers.map((c) =>
                c.id === customer.id ? { ...c, totalUtang: nextUtang! } : c
              )
            : prev.customers,
        debtRecords: prev.debtRecords.map((d) =>
          d.id === id
            ? {
                ...d,
                jumlah: input.jumlah,
                metode: nextMetode,
                catatan: nextCatatan,
                tanggal: nextTanggal,
              }
            : d
        ),
        finance: prev.finance.map((f) =>
          linkedFinIds.has(f.id)
            ? {
                ...f,
                tanggal: nextTanggal.slice(0, 10),
                jumlah: input.jumlah,
                metode: nextMetode,
              }
            : f
        ),
      }));

      commitOps(ops);
      notify('success', 'Riwayat utang diperbarui');
      return { ok: true };
    },
    [commitOps, data.customers, data.debtRecords, data.finance, notify, user]
  );

  const deleteDebtRecord = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const record = data.debtRecords.find((d) => d.id === id);
      if (!record) return { ok: false };
      const customer = data.customers.find((c) => c.id === record.customerId);

      const ops: ServerBatchOp[] = [{ type: 'delete', col: 'debtRecords', id }];
      let nextUtang: number | null = null;
      if (customer) {
        nextUtang =
          record.tipe === 'tambah_utang'
            ? Math.max(0, customer.totalUtang - record.jumlah)
            : customer.totalUtang + record.jumlah;
        ops.push({
          type: 'update',
          col: 'customers',
          id: customer.id,
          data: { totalUtang: nextUtang },
        });
      }

      const finIds = new Set(
        data.finance.filter((f) => f.referensiId === id).map((f) => f.id)
      );
      for (const finId of finIds) {
        ops.push({ type: 'delete', col: 'finance', id: finId });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        customers:
          customer && nextUtang !== null
            ? prev.customers.map((c) =>
                c.id === customer.id ? { ...c, totalUtang: nextUtang! } : c
              )
            : prev.customers,
        debtRecords: prev.debtRecords.filter((d) => d.id !== id),
        finance: prev.finance.filter((f) => !finIds.has(f.id)),
      }));

      commitOps(ops);
      notify('success', 'Catatan utang dihapus');
      return { ok: true };
    },
    [commitOps, data.customers, data.debtRecords, data.finance, notify, user]
  );

  // --- PEMASOK ---
  const addSupplier = useCallback(
    (input: Omit<Supplier, 'id' | 'createdAt'>): ActionResult => {
      if (!user) return { ok: false };
      if (!input.nama.trim()) {
        notify('error', 'Nama pemasok wajib diisi');
        return { ok: false };
      }
      const uid = user.uid;
      const supId = generateId('sup');
      const nowIso = new Date().toISOString();
      const nama = clip(input.nama, 120);
      const kontak = clip(input.kontak, 40);
      const alamat = clip(input.alamat, 240);
      const catatan = clip(input.catatan, 300);
      const produkDisediakan = (input.produkDisediakan || [])
        .slice(0, 50)
        .map((x) => clip(x, 100))
        .filter(Boolean);

      const newSup: Supplier = {
        id: supId,
        nama,
        kontak,
        alamat,
        produkDisediakan,
        catatan,
        createdAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        suppliers: [newSup, ...prev.suppliers],
      }));

      commitOps([
        {
          type: 'set',
          col: 'suppliers',
          id: supId,
          data: {
            ownerId: uid,
            nama,
            kontak,
            alamat,
            produkDisediakan,
            catatan,
          },
        },
      ]);

      notify('success', 'Pemasok ditambahkan', nama);
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateSupplier = useCallback(
    (id: string, input: Partial<Omit<Supplier, 'id' | 'createdAt'>>): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.suppliers.find((s) => s.id === id);
      if (!existing) return { ok: false };
      const produkDisediakan = (input.produkDisediakan ?? existing.produkDisediakan)
        .slice(0, 50)
        .map((x) => clip(x, 100))
        .filter(Boolean);

      const fields = {
        nama: clip(input.nama ?? existing.nama, 120, existing.nama),
        kontak: clip(input.kontak ?? existing.kontak, 40),
        alamat: clip(input.alamat ?? existing.alamat, 240),
        produkDisediakan,
        catatan: clip(input.catatan ?? existing.catatan, 300),
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, ...fields } : s)),
      }));

      commitOps([{ type: 'update', col: 'suppliers', id, data: fields }]);
      notify('success', 'Data pemasok diperbarui');
      return { ok: true };
    },
    [commitOps, data.suppliers, notify, user]
  );

  const deleteSupplier = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.suppliers.find((s) => s.id === id);
      if (!target) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        suppliers: prev.suppliers.filter((s) => s.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'suppliers', id }]);
      notify('success', 'Pemasok dihapus', target.nama);
      return { ok: true };
    },
    [commitOps, data.suppliers, notify, user]
  );

  // --- PEMBELIAN ---
  const createPurchase = useCallback(
    (input: CreatePurchaseInput): ActionResult => {
      if (!user) return { ok: false };
      const supplier = data.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        notify('error', 'Pilih pemasok terlebih dahulu');
        return { ok: false };
      }
      if (input.items.length === 0) {
        notify('error', 'Tambahkan minimal 1 produk yang dibeli');
        return { ok: false };
      }
      if (input.items.length > 50) {
        notify('error', 'Maksimal 50 jenis produk dalam satu pembelian');
        return { ok: false };
      }

      const purchaseItems: PurchaseItem[] = [];
      const productMap = new Map<string, Product>();

      for (const req of input.items) {
        const prod = data.products.find((p) => p.id === req.productId);
        if (!prod) return { ok: false };
        if (req.qty <= 0 || req.hargaBeliSatuan < 0) {
          notify('error', `Periksa jumlah dan harga beli untuk ${prod.nama}`);
          return { ok: false };
        }
        productMap.set(prod.id, prod);
        purchaseItems.push({
          productId: prod.id,
          productName: clip(prod.nama, 150),
          satuan: clip(prod.satuan, 30),
          qty: req.qty,
          hargaBeliSatuan: req.hargaBeliSatuan,
          subtotal: req.qty * req.hargaBeliSatuan,
        });
      }

      const totalBiaya = purchaseItems.reduce((sum, i) => sum + i.subtotal, 0);
      const nowIso = safeToIsoTimestamp(input.tanggal, new Date().toISOString());
      const dateOnly = nowIso.slice(0, 10);
      const nomorPO = generateDocNumber('PO');
      const purchaseId = generateId('pur');
      const uid = user.uid;
      const cleanMetode = clip(input.metodePembayaran, 60, 'Tunai');
      const cleanCatatan = clip(input.catatan, 300);

      const newPurchase: Purchase = {
        id: purchaseId,
        nomorPO,
        tanggal: nowIso,
        supplierId: supplier.id,
        supplierName: clip(supplier.nama, 120),
        items: purchaseItems,
        totalBiaya,
        metodePembayaran: cleanMetode,
        catatan: cleanCatatan,
      };

      const ops: ServerBatchOp[] = [
        {
          type: 'set',
          col: 'purchases',
          id: purchaseId,
          data: {
            ownerId: uid,
            nomorPO,
            tanggal: nowIso,
            supplierId: supplier.id,
            supplierName: newPurchase.supplierName,
            items: purchaseItems,
            totalBiaya,
            metodePembayaran: cleanMetode,
            catatan: cleanCatatan,
          },
        },
      ];

      const prodUpdates = new Map<string, { stok: number; hargaModal?: number }>();
      const newHistList: StockHistory[] = [];
      for (const item of purchaseItems) {
        const prod = productMap.get(item.productId)!;
        const currStok = prodUpdates.has(prod.id) ? prodUpdates.get(prod.id)!.stok : prod.stok;
        const nextStok = currStok + item.qty;
        prodUpdates.set(
          prod.id,
          input.updateHargaModal
            ? { stok: nextStok, hargaModal: item.hargaBeliSatuan }
            : { stok: nextStok }
        );

        const histId = generateId('stk');
        const histItem: StockHistory = {
          id: histId,
          productId: prod.id,
          productName: item.productName,
          tipe: 'masuk',
          jumlah: item.qty,
          stokSebelum: currStok,
          stokSesudah: nextStok,
          referensi: nomorPO,
          catatan: clip(`Pembelian dari ${supplier.nama}`, 300),
          tanggal: nowIso,
        };
        newHistList.push(histItem);
        ops.push({
          type: 'set',
          col: 'stockHistory',
          id: histId,
          data: {
            ownerId: uid,
            productId: prod.id,
            productName: item.productName,
            tipe: 'masuk',
            jumlah: item.qty,
            stokSebelum: currStok,
            stokSesudah: nextStok,
            referensi: nomorPO,
            catatan: histItem.catatan,
            tanggal: nowIso,
          },
        });
      }

      for (const [prodId, patch] of prodUpdates.entries()) {
        ops.push({ type: 'update', col: 'products', id: prodId, data: patch });
      }

      let newFin: FinanceEntry | null = null;
      if (totalBiaya > 0) {
        const finId = generateId('fin');
        newFin = {
          id: finId,
          tanggal: dateOnly,
          tipe: 'pengeluaran',
          kategori: 'Pembelian Stok',
          deskripsi: clip(`Pembelian ${nomorPO} (${supplier.nama})`, 300),
          jumlah: totalBiaya,
          metode: cleanMetode,
          referensiId: purchaseId,
        };
        ops.push({
          type: 'set',
          col: 'finance',
          id: finId,
          data: {
            ownerId: uid,
            tanggal: dateOnly,
            tipe: 'pengeluaran',
            kategori: 'Pembelian Stok',
            deskripsi: newFin.deskripsi,
            jumlah: totalBiaya,
            metode: cleanMetode,
            referensiId: purchaseId,
          },
        });
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        purchases: [newPurchase, ...prev.purchases].sort((a, b) =>
          b.tanggal.localeCompare(a.tanggal)
        ),
        products: prev.products.map((p) =>
          prodUpdates.has(p.id) ? { ...p, ...prodUpdates.get(p.id)!, updatedAt: nowIso } : p
        ),
        stockHistory: [...newHistList, ...prev.stockHistory],
        finance: newFin ? [newFin, ...prev.finance] : prev.finance,
      }));

      commitOps(ops);
      notify(
        'success',
        `Pembelian ${nomorPO} dicatat`,
        'Stok produk bertambah dan pengeluaran keuangan tercatat otomatis.'
      );
      return { ok: true };
    },
    [commitOps, data.products, data.suppliers, notify, user]
  );

  const updatePurchase = useCallback(
    (purchaseId: string, input: CreatePurchaseInput): ActionResult => {
      if (!user) return { ok: false };
      const target = data.purchases.find((p) => p.id === purchaseId);
      if (!target) {
        notify('error', 'Data pembelian tidak ditemukan');
        return { ok: false };
      }
      const supplier = data.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        notify('error', 'Pilih pemasok terlebih dahulu');
        return { ok: false };
      }
      if (input.items.length === 0) {
        notify('error', 'Tambahkan minimal 1 produk yang dibeli');
        return { ok: false };
      }
      if (input.items.length > 50) {
        notify('error', 'Maksimal 50 jenis produk dalam satu pembelian');
        return { ok: false };
      }

      const oldQtyByProd = new Map<string, number>();
      const oldItemByProd = new Map<string, PurchaseItem>();
      for (const it of target.items) {
        oldQtyByProd.set(it.productId, (oldQtyByProd.get(it.productId) || 0) + it.qty);
        if (!oldItemByProd.has(it.productId)) oldItemByProd.set(it.productId, it);
      }

      const newQtyByProd = new Map<string, number>();
      const latestCostByProd = new Map<string, number>();
      const nextItems: PurchaseItem[] = [];

      for (const req of input.items) {
        if (req.qty <= 0 || req.hargaBeliSatuan < 0) {
          notify('error', 'Periksa jumlah dan harga beli satuan produk');
          return { ok: false };
        }
        const prod = data.products.find((p) => p.id === req.productId);
        const oldIt = oldItemByProd.get(req.productId);
        if (!prod && !oldIt) {
          notify('error', 'Salah satu produk tidak ditemukan');
          return { ok: false };
        }
        newQtyByProd.set(req.productId, (newQtyByProd.get(req.productId) || 0) + req.qty);
        latestCostByProd.set(req.productId, req.hargaBeliSatuan);
        nextItems.push({
          productId: req.productId,
          productName: clip(prod ? prod.nama : oldIt!.productName, 150),
          satuan: clip(prod ? prod.satuan : oldIt!.satuan, 30),
          qty: req.qty,
          hargaBeliSatuan: req.hargaBeliSatuan,
          subtotal: req.qty * req.hargaBeliSatuan,
        });
      }

      const totalBiaya = nextItems.reduce((sum, i) => sum + i.subtotal, 0);
      const nowIso = safeToIsoTimestamp(input.tanggal, target.tanggal);
      const dateOnly = nowIso.slice(0, 10);
      const uid = user.uid;
      const cleanMetode = clip(input.metodePembayaran, 60, 'Tunai');
      const cleanCatatan = clip(input.catatan, 300);

      const ops: ServerBatchOp[] = [
        {
          type: 'update',
          col: 'purchases',
          id: purchaseId,
          data: {
            tanggal: clip(nowIso, 40, target.tanggal),
            supplierId: supplier.id,
            supplierName: clip(supplier.nama, 120),
            items: nextItems,
            totalBiaya,
            metodePembayaran: cleanMetode,
            catatan: cleanCatatan,
          },
        },
      ];

      const prodUpdates = new Map<string, { stok: number; hargaModal?: number }>();
      const affectedProds = new Set<string>([
        ...Array.from(oldQtyByProd.keys()),
        ...Array.from(newQtyByProd.keys()),
      ]);
      for (const prodId of affectedProds) {
        const prod = data.products.find((p) => p.id === prodId);
        if (!prod) continue;
        const oldQ = oldQtyByProd.get(prodId) || 0;
        const newQ = newQtyByProd.get(prodId) || 0;
        const nextStok = Math.max(0, prod.stok - oldQ + newQ);
        const shouldUpdateModal = input.updateHargaModal && latestCostByProd.has(prodId);
        if (nextStok === prod.stok && !shouldUpdateModal) continue;
        const patch = shouldUpdateModal
          ? { stok: nextStok, hargaModal: latestCostByProd.get(prodId)! }
          : { stok: nextStok };
        prodUpdates.set(prod.id, patch);
        ops.push({ type: 'update', col: 'products', id: prod.id, data: patch });
      }

      const linkedFinance = data.finance.filter((f) => f.referensiId === purchaseId);
      const removedFinIds = new Set<string>();
      let updatedFin: { id: string; fields: Partial<FinanceEntry> } | null = null;
      let addedFin: FinanceEntry | null = null;

      if (totalBiaya > 0) {
        const desc = clip(`Pembelian ${target.nomorPO} (${supplier.nama})`, 300);
        if (linkedFinance.length > 0) {
          updatedFin = {
            id: linkedFinance[0].id,
            fields: {
              tanggal: dateOnly,
              tipe: 'pengeluaran',
              kategori: 'Pembelian Stok',
              deskripsi: desc,
              jumlah: totalBiaya,
              metode: cleanMetode,
            },
          };
          ops.push({
            type: 'update',
            col: 'finance',
            id: linkedFinance[0].id,
            data: updatedFin.fields as Record<string, unknown>,
          });
          for (let i = 1; i < linkedFinance.length; i++) {
            removedFinIds.add(linkedFinance[i].id);
            ops.push({ type: 'delete', col: 'finance', id: linkedFinance[i].id });
          }
        } else {
          const finId = generateId('fin');
          addedFin = {
            id: finId,
            tanggal: dateOnly,
            tipe: 'pengeluaran',
            kategori: 'Pembelian Stok',
            deskripsi: desc,
            jumlah: totalBiaya,
            metode: cleanMetode,
            referensiId: purchaseId,
          };
          ops.push({
            type: 'set',
            col: 'finance',
            id: finId,
            data: {
              ownerId: uid,
              tanggal: dateOnly,
              tipe: 'pengeluaran',
              kategori: 'Pembelian Stok',
              deskripsi: desc,
              jumlah: totalBiaya,
              metode: cleanMetode,
              referensiId: purchaseId,
            },
          });
        }
      } else {
        for (const fin of linkedFinance) {
          removedFinIds.add(fin.id);
          ops.push({ type: 'delete', col: 'finance', id: fin.id });
        }
      }

      const updateNow = new Date().toISOString();
      setData((prev) => {
        let nextFin = prev.finance
          .filter((f) => !removedFinIds.has(f.id))
          .map((f) => (updatedFin && f.id === updatedFin.id ? { ...f, ...updatedFin.fields } : f));
        if (addedFin) nextFin = [addedFin, ...nextFin];

        return {
          ...prev,
          lastUpdated: updateNow,
          purchases: prev.purchases.map((p) =>
            p.id === purchaseId
              ? {
                  ...p,
                  tanggal: clip(nowIso, 40, target.tanggal),
                  supplierId: supplier.id,
                  supplierName: clip(supplier.nama, 120),
                  items: nextItems,
                  totalBiaya,
                  metodePembayaran: cleanMetode,
                  catatan: cleanCatatan,
                }
              : p
          ),
          products: prev.products.map((p) =>
            prodUpdates.has(p.id) ? { ...p, ...prodUpdates.get(p.id)!, updatedAt: updateNow } : p
          ),
          finance: nextFin,
        };
      });

      commitOps(ops);
      notify('success', `Pembelian ${target.nomorPO} diperbarui`);
      return { ok: true };
    },
    [commitOps, data.finance, data.products, data.purchases, data.suppliers, notify, user]
  );

  const deletePurchase = useCallback(
    (purchaseId: string): ActionResult => {
      if (!user) return { ok: false };
      const target = data.purchases.find((p) => p.id === purchaseId);
      if (!target) return { ok: false };

      const ops: ServerBatchOp[] = [{ type: 'delete', col: 'purchases', id: purchaseId }];
      const qtyByProd = new Map<string, number>();
      for (const item of target.items) {
        qtyByProd.set(item.productId, (qtyByProd.get(item.productId) || 0) + item.qty);
      }

      const prodNextStok = new Map<string, number>();
      for (const [prodId, qty] of qtyByProd.entries()) {
        const prod = data.products.find((p) => p.id === prodId);
        if (!prod) continue;
        const nextStok = Math.max(0, prod.stok - qty);
        prodNextStok.set(prod.id, nextStok);
        ops.push({ type: 'update', col: 'products', id: prod.id, data: { stok: nextStok } });
      }

      const finIds = new Set(
        data.finance.filter((f) => f.referensiId === purchaseId).map((f) => f.id)
      );
      for (const finId of finIds) {
        ops.push({ type: 'delete', col: 'finance', id: finId });
      }

      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        purchases: prev.purchases.filter((p) => p.id !== purchaseId),
        products: prev.products.map((p) =>
          prodNextStok.has(p.id) ? { ...p, stok: prodNextStok.get(p.id)!, updatedAt: nowIso } : p
        ),
        finance: prev.finance.filter((f) => !finIds.has(f.id)),
      }));

      commitOps(ops);
      notify(
        'success',
        `Pembelian ${target.nomorPO} dihapus`,
        'Stok barang dan catatan kas terkait telah disesuaikan.'
      );
      return { ok: true };
    },
    [commitOps, data.finance, data.products, data.purchases, notify, user]
  );

  // --- KEUANGAN ---
  const addFinanceEntry = useCallback(
    (input: Omit<FinanceEntry, 'id'>): ActionResult => {
      if (!user) return { ok: false };
      if (!input.deskripsi.trim() || !Number.isFinite(input.jumlah) || input.jumlah <= 0) {
        notify('error', 'Deskripsi dan nominal transaksi keuangan harus valid');
        return { ok: false };
      }
      const uid = user.uid;
      const finId = generateId('fin');
      const tanggal = clip(input.tanggal, 40, toISODateLocal(new Date()));
      const tipe: FinanceEntry['tipe'] = input.tipe === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
      const kategori = clip(input.kategori, 80, 'Lainnya');
      const deskripsi = clip(input.deskripsi, 300);
      const metode = clip(input.metode, 60, 'Tunai');
      const referensiId = clip(input.referensiId, 128, '');

      const newEntry: FinanceEntry = {
        id: finId,
        tanggal,
        tipe,
        kategori,
        deskripsi,
        jumlah: input.jumlah,
        metode,
        referensiId: referensiId || undefined,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        finance: [newEntry, ...prev.finance].sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
      }));

      commitOps([
        {
          type: 'set',
          col: 'finance',
          id: finId,
          data: {
            ownerId: uid,
            tanggal,
            tipe,
            kategori,
            deskripsi,
            jumlah: input.jumlah,
            metode,
            referensiId,
          },
        },
      ]);

      notify('success', tipe === 'pemasukan' ? 'Pemasukan dicatat' : 'Pengeluaran dicatat');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateFinanceEntry = useCallback(
    (id: string, input: Partial<Omit<FinanceEntry, 'id'>>): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.finance.find((f) => f.id === id);
      if (!existing) return { ok: false };
      const nextDeskripsi = clip(input.deskripsi ?? existing.deskripsi, 300);
      const nextJumlah = input.jumlah !== undefined ? Number(input.jumlah) : existing.jumlah;
      if (!nextDeskripsi || !Number.isFinite(nextJumlah) || nextJumlah <= 0) {
        notify('error', 'Deskripsi dan nominal transaksi keuangan harus valid');
        return { ok: false };
      }

      const fields = {
        tanggal: clip(input.tanggal ?? existing.tanggal, 40, existing.tanggal),
        tipe: ((input.tipe ?? existing.tipe) === 'pemasukan'
          ? 'pemasukan'
          : 'pengeluaran') as FinanceEntry['tipe'],
        kategori: clip(input.kategori ?? existing.kategori, 80, existing.kategori),
        deskripsi: nextDeskripsi,
        jumlah: nextJumlah,
        metode: clip(input.metode ?? existing.metode, 60, existing.metode || 'Tunai'),
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        finance: prev.finance.map((f) => (f.id === id ? { ...f, ...fields } : f)),
      }));

      commitOps([{ type: 'update', col: 'finance', id, data: fields }]);
      notify('success', 'Catatan keuangan diperbarui');
      return { ok: true };
    },
    [commitOps, data.finance, notify, user]
  );

  const deleteFinanceEntry = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        finance: prev.finance.filter((f) => f.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'finance', id }]);
      notify('success', 'Catatan keuangan dihapus');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  // --- PESANAN & AGENDA ---
  const addOrder = useCallback(
    (input: Omit<OrderAgenda, 'id'>): ActionResult => {
      if (!user) return { ok: false };
      if (!input.judul.trim()) {
        notify('error', 'Judul pesanan atau agenda wajib diisi');
        return { ok: false };
      }
      const uid = user.uid;
      const ordId = generateId('ord');
      const status = ALLOWED_ORDER_STATUSES.includes(input.status) ? input.status : 'menunggu';
      const judul = clip(input.judul, 160);
      const customerId = clip(input.customerId, 128, '');
      const customerName = clip(input.customerName, 120, 'Umum');
      const kontak = clip(input.kontak, 40);
      const produkRingkasan = clip(input.produkRingkasan, 240);
      const estimasiNilai = nonNeg(input.estimasiNilai, 0);
      const tanggalPesan = clip(input.tanggalPesan, 40, toISODateLocal(new Date()));
      const tenggatWaktu = clip(input.tenggatWaktu, 40, toISODateLocal(new Date()));
      const catatan = clip(input.catatan, 300);
      const tipe: OrderAgenda['tipe'] = input.tipe === 'pengingat' ? 'pengingat' : 'pesanan';

      const newOrder: OrderAgenda = {
        id: ordId,
        judul,
        customerId: customerId || undefined,
        customerName,
        kontak,
        produkRingkasan,
        estimasiNilai,
        status,
        tanggalPesan,
        tenggatWaktu,
        catatan,
        tipe,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        orders: [...prev.orders, newOrder].sort((a, b) =>
          a.tenggatWaktu.localeCompare(b.tenggatWaktu)
        ),
      }));

      commitOps([
        {
          type: 'set',
          col: 'orders',
          id: ordId,
          data: {
            ownerId: uid,
            judul,
            customerId,
            customerName,
            kontak,
            produkRingkasan,
            estimasiNilai,
            status,
            tanggalPesan,
            tenggatWaktu,
            catatan,
            tipe,
          },
        },
      ]);

      notify('success', 'Pesanan / agenda ditambahkan');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateOrder = useCallback(
    (id: string, input: Partial<Omit<OrderAgenda, 'id'>>): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.orders.find((o) => o.id === id);
      if (!existing) return { ok: false };
      if (existing.status === 'dibatalkan') {
        notify('error', 'Pesanan yang sudah dibatalkan tidak dapat diubah');
        return { ok: false };
      }
      const nextStatus = input.status ?? existing.status;

      const fields = {
        judul: clip(input.judul ?? existing.judul, 160, existing.judul),
        customerId: clip(input.customerId ?? existing.customerId, 128, ''),
        customerName: clip(input.customerName ?? existing.customerName, 120, existing.customerName),
        kontak: clip(input.kontak ?? existing.kontak, 40),
        produkRingkasan: clip(input.produkRingkasan ?? existing.produkRingkasan, 240),
        estimasiNilai: nonNeg(input.estimasiNilai ?? existing.estimasiNilai, existing.estimasiNilai),
        status: ALLOWED_ORDER_STATUSES.includes(nextStatus) ? nextStatus : existing.status,
        tanggalPesan: clip(input.tanggalPesan ?? existing.tanggalPesan, 40, existing.tanggalPesan),
        tenggatWaktu: clip(input.tenggatWaktu ?? existing.tenggatWaktu, 40, existing.tenggatWaktu),
        catatan: clip(input.catatan ?? existing.catatan, 300),
        tipe: ((input.tipe ?? existing.tipe) === 'pengingat'
          ? 'pengingat'
          : 'pesanan') as OrderAgenda['tipe'],
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        orders: prev.orders.map((o) =>
          o.id === id
            ? {
                ...o,
                ...fields,
                customerId: fields.customerId || undefined,
              }
            : o
        ),
      }));

      commitOps([{ type: 'update', col: 'orders', id, data: fields }]);
      notify('success', 'Pesanan / agenda diperbarui');
      return { ok: true };
    },
    [commitOps, data.orders, notify, user]
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderStatus): ActionResult => {
      if (!user) return { ok: false };
      const existing = data.orders.find((o) => o.id === id);
      if (!existing) return { ok: false };
      if (existing.status === 'dibatalkan') {
        notify('error', 'Pesanan yang sudah dibatalkan tidak dapat diubah');
        return { ok: false };
      }

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        orders: prev.orders.map((o) => (o.id === id ? { ...o, status } : o)),
      }));

      commitOps([{ type: 'update', col: 'orders', id, data: { status } }]);
      notify('success', 'Status pesanan diperbarui');
      return { ok: true };
    },
    [commitOps, data.orders, notify, user]
  );

  const deleteOrder = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        orders: prev.orders.filter((o) => o.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'orders', id }]);
      notify('success', 'Pesanan / agenda dihapus');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  // --- CATATAN USAHA ---
  const addNote = useCallback(
    (input: {
      judul: string;
      isi: string;
      kategori: NoteCategory;
      warna: NoteColor;
      disematkan: boolean;
      tanggal?: string;
    }): ActionResult => {
      if (!user) return { ok: false };
      if (!input.judul.trim() && !input.isi.trim()) {
        notify('error', 'Judul atau isi catatan wajib diisi');
        return { ok: false };
      }

      const uid = user.uid;
      const noteId = generateId('note');
      const nowIso = new Date().toISOString();
      const judul = clip(input.judul.trim() || 'Catatan Tanpa Judul', 500, 'Catatan');
      const isi = clip(input.isi, 250000, '');
      const kategori: NoteCategory = ALLOWED_NOTE_CATEGORIES.includes(input.kategori)
        ? input.kategori
        : 'umum';
      const warna: NoteColor = ALLOWED_NOTE_COLORS.includes(input.warna)
        ? input.warna
        : 'default';
      const disematkan = Boolean(input.disematkan);
      const tanggal = clip(input.tanggal, 40, toISODateLocal(new Date()));

      const newNote: BusinessNote = {
        id: noteId,
        judul,
        isi,
        kategori,
        warna,
        disematkan,
        tanggal,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        notes: [newNote, ...(prev.notes || [])].sort(
          (a, b) =>
            Number(b.disematkan) - Number(a.disematkan) ||
            b.updatedAt.localeCompare(a.updatedAt)
        ),
      }));

      commitOps([
        {
          type: 'set',
          col: 'notes',
          id: noteId,
          data: {
            ownerId: uid,
            judul,
            isi,
            kategori,
            warna,
            disematkan,
            tanggal,
          },
        },
      ]);

      notify('success', 'Catatan disimpan', `"${judul}" ditambahkan ke daftar catatan.`);
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const updateNote = useCallback(
    (
      id: string,
      input: Partial<{
        judul: string;
        isi: string;
        kategori: NoteCategory;
        warna: NoteColor;
        disematkan: boolean;
        tanggal: string;
      }>
    ): ActionResult => {
      if (!user) return { ok: false };
      const existing = (data.notes || []).find((n) => n.id === id);
      if (!existing) return { ok: false };

      const nextJudulRaw = input.judul !== undefined ? input.judul : existing.judul;
      const nextIsiRaw = input.isi !== undefined ? input.isi : existing.isi;
      if (!nextJudulRaw.trim() && !nextIsiRaw.trim()) {
        notify('error', 'Judul atau isi catatan wajib diisi');
        return { ok: false };
      }

      const nowIso = new Date().toISOString();
      const fields = {
        judul: clip(nextJudulRaw.trim() || 'Catatan Tanpa Judul', 500, existing.judul),
        isi: clip(nextIsiRaw, 250000, ''),
        kategori: ALLOWED_NOTE_CATEGORIES.includes(input.kategori ?? existing.kategori)
          ? (input.kategori ?? existing.kategori)
          : existing.kategori,
        warna: ALLOWED_NOTE_COLORS.includes(input.warna ?? existing.warna)
          ? (input.warna ?? existing.warna)
          : existing.warna,
        disematkan:
          input.disematkan !== undefined ? Boolean(input.disematkan) : existing.disematkan,
        tanggal: clip(input.tanggal ?? existing.tanggal, 40, existing.tanggal),
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        notes: (prev.notes || [])
          .map((n) => (n.id === id ? { ...n, ...fields, updatedAt: nowIso } : n))
          .sort(
            (a, b) =>
              Number(b.disematkan) - Number(a.disematkan) ||
              b.updatedAt.localeCompare(a.updatedAt)
          ),
      }));

      commitOps([{ type: 'update', col: 'notes', id, data: fields }]);
      notify('success', 'Catatan diperbarui');
      return { ok: true };
    },
    [commitOps, data.notes, notify, user]
  );

  const togglePinNote = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };
      const existing = (data.notes || []).find((n) => n.id === id);
      if (!existing) return { ok: false };

      const nextPin = !existing.disematkan;
      const nowIso = new Date().toISOString();

      setData((prev) => ({
        ...prev,
        lastUpdated: nowIso,
        notes: (prev.notes || [])
          .map((n) => (n.id === id ? { ...n, disematkan: nextPin, updatedAt: nowIso } : n))
          .sort(
            (a, b) =>
              Number(b.disematkan) - Number(a.disematkan) ||
              b.updatedAt.localeCompare(a.updatedAt)
          ),
      }));

      commitOps([{ type: 'update', col: 'notes', id, data: { disematkan: nextPin } }]);
      notify('info', nextPin ? 'Catatan disematkan' : 'Semat catatan dilepas');
      return { ok: true };
    },
    [commitOps, data.notes, notify, user]
  );

  const deleteNote = useCallback(
    (id: string): ActionResult => {
      if (!user) return { ok: false };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        notes: (prev.notes || []).filter((n) => n.id !== id),
      }));

      commitOps([{ type: 'delete', col: 'notes', id }]);
      notify('success', 'Catatan dihapus');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  // --- PENGATURAN & BACKUP ---
  const updateProfile = useCallback(
    (profile: BusinessProfile): ActionResult => {
      if (!user) return { ok: false };
      if (!profile.namaUsaha.trim() || !profile.namaPemilik.trim()) {
        notify('error', 'Nama usaha dan nama pemilik wajib diisi');
        return { ok: false };
      }

      const fields = {
        namaUsaha: clip(profile.namaUsaha, 120, 'Usaha Saya'),
        taglineUsaha: clip(profile.taglineUsaha, 200),
        kategoriUsaha: clip(profile.kategoriUsaha, 80, 'UMKM'),
        alamat: clip(profile.alamat, 240),
        telepon: clip(profile.telepon, 40),
        namaPemilik: clip(profile.namaPemilik, 100, 'Pemilik Usaha'),
        emailPemilik: clip(profile.emailPemilik, 120),
        avatarUrl: sanitizeAvatarUrl(profile.avatarUrl),
        batasStokMenipisDefault: Math.min(
          10000,
          Math.max(0, Math.round(nonNeg(profile.batasStokMenipisDefault, 5)))
        ),
      };

      setData((prev) => ({
        ...prev,
        lastUpdated: new Date().toISOString(),
        profile: {
          ...prev.profile,
          ...fields,
          mataUang: 'IDR',
        },
      }));

      commitOps([{ type: 'update', col: 'profile', id: 'business', data: fields }]);
      notify('success', 'Profil usaha & pengguna disimpan');
      return { ok: true };
    },
    [commitOps, notify, user]
  );

  const importBackupData = useCallback(
    (rawOrData: string | UsahaKuData): ActionResult => {
      if (!user || !hasLicenseAccess) return { ok: false };
      try {
        const parsed = validateBackupDataset(rawOrData);

        setData({
          ...parsed,
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          lastUpdated: new Date().toISOString(),
        });

        enqueueServerTask(async (token) => {
          if (backendModeRef.current === 'firebase') {
            const dataUid = directWorkspaceUidRef.current || user.uid;
            await importBusinessDataDirect(dataUid, user.displayName || 'Pemilik Usaha', parsed);
          } else {
            await apiFetch(token, '/api/data/import', {
              method: 'POST',
              body: JSON.stringify({ dataset: parsed }),
            });
          }
          await loadBusinessData();
        });

        notify('success', 'Data backup sedang dipulihkan ke cloud');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        notify(
          'error',
          'Gagal membaca file backup',
          msg && msg.length <= 160 ? msg : 'File rusak atau format tidak dikenali.'
        );
        return { ok: false };
      }
    },
    [enqueueServerTask, hasLicenseAccess, loadBusinessData, notify, user]
  );

  const clearAllData = useCallback(() => {
    if (!user || !hasLicenseAccess) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }

    setData((prev) => ({
      ...createEmptyData(),
      profile: prev.profile,
      lastUpdated: new Date().toISOString(),
    }));

    enqueueServerTask(async (token) => {
      if (backendModeRef.current === 'firebase') {
        const dataUid = directWorkspaceUidRef.current || user.uid;
        await deleteAllBusinessDataDirect(dataUid);
      } else {
        await apiFetch(token, '/api/data/all', { method: 'DELETE' });
      }
    });

    notify('warning', 'Seluruh data transaksi dan produk telah dikosongkan dari cloud');
  }, [enqueueServerTask, hasLicenseAccess, notify, user]);

  return (
    <StoreContext.Provider
      value={{
        user,
        authStatus,
        authLoading,
        authSubmitting,
        authError,
        clearAuthError,
        syncLoading,
        isSyncingWrite: pendingWrites > 0,
        recentLogins,
        removeRecentLogin,
        loginWithRegistration,
        registerWithRegistration,
        setupFirstAdmin,
        changePassword,
        logout,
        isAdmin,
        hasLicenseAccess,
        accessGrant,
        adminRegistrations,
        refreshRegistrations,
        createRegistrations,
        updateRegistrationStatus,
        resetRegistrationPassword,
        deleteRegistration,
        data,
        activePage,
        setActivePage,
        insights,
        lowStockProducts,
        toasts,
        notify,
        dismissToast,
        addProduct,
        updateProduct,
        deleteProduct,
        adjustStock,
        updateStockHistoryNote,
        deleteStockHistory,
        clearStockHistory,
        createSale,
        updateSale,
        cancelSale,
        deleteSale,
        deleteCancelledSales,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        recordDebtTransaction,
        updateDebtRecord,
        deleteDebtRecord,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        createPurchase,
        updatePurchase,
        deletePurchase,
        addFinanceEntry,
        updateFinanceEntry,
        deleteFinanceEntry,
        addOrder,
        updateOrder,
        updateOrderStatus,
        deleteOrder,
        addNote,
        updateNote,
        togglePinNote,
        deleteNote,
        updateProfile,
        importBackupData,
        clearAllData,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus digunakan di dalam StoreProvider');
  return ctx;
}
