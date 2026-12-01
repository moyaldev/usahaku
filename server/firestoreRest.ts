import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface ServerFirebaseConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
}

let cachedConfig: ServerFirebaseConfig | null = null;

export function getServerFirebaseConfig(): ServerFirebaseConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<ServerFirebaseConfig>;
  if (!parsed.projectId || !parsed.apiKey || !parsed.authDomain) {
    throw new Error('Server configuration is incomplete.');
  }
  cachedConfig = {
    projectId: String(parsed.projectId),
    apiKey: String(parsed.apiKey),
    authDomain: String(parsed.authDomain),
    firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)'),
  };
  return cachedConfig;
}

export function sha256HexServer(message: string): string {
  return crypto.createHash('sha256').update(message, 'utf8').digest('hex');
}

export class FirestoreRestError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export interface RestWriteSpec {
  type: 'set' | 'update' | 'delete';
  docPath: string;
  data?: Record<string, unknown>;
  serverTimestampFields?: string[];
  mustExist?: boolean;
}

export interface IdentitySessionTokens {
  uid: string;
  idToken: string;
  refreshToken: string;
  expiresInSec: number;
}

const UPSTREAM_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = UPSTREAM_TIMEOUT_MS
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new FirestoreRestError(
        504,
        'UPSTREAM_TIMEOUT',
        'Koneksi ke layanan cloud melebihi batas waktu. Silakan coba lagi.'
      );
    }
    throw new FirestoreRestError(
      502,
      'UPSTREAM_UNREACHABLE',
      'Gagal terhubung ke layanan cloud. Periksa koneksi server.'
    );
  } finally {
    clearTimeout(timer);
  }
}

function mapIdentityError(status: number, rawBody: string): FirestoreRestError {
  let reason = '';
  try {
    const parsed = JSON.parse(rawBody) as { error?: { message?: string } };
    reason = String(parsed.error?.message || '').toUpperCase();
  } catch {
    reason = rawBody.toUpperCase();
  }

  if (reason.includes('EMAIL_EXISTS')) {
    return new FirestoreRestError(
      409,
      'ALREADY_REGISTERED',
      'ID Registrasi ini sudah diaktifkan. Silakan login menggunakan password Anda.'
    );
  }
  if (
    reason.includes('INVALID_LOGIN_CREDENTIALS') ||
    reason.includes('INVALID_PASSWORD') ||
    reason.includes('EMAIL_NOT_FOUND')
  ) {
    return new FirestoreRestError(
      401,
      'INVALID_CREDENTIALS',
      'ID Registrasi atau password salah, atau ID belum diaktifkan.'
    );
  }
  if (reason.includes('USER_DISABLED')) {
    return new FirestoreRestError(
      403,
      'USER_DISABLED',
      'Akses akun ini sedang dinonaktifkan oleh admin.'
    );
  }
  if (reason.includes('WEAK_PASSWORD')) {
    return new FirestoreRestError(
      400,
      'WEAK_PASSWORD',
      'Password terlalu lemah. Gunakan minimal 8 karakter kombinasi huruf dan angka.'
    );
  }
  if (reason.includes('TOO_MANY_ATTEMPTS_TRY_LATER') || status === 429) {
    return new FirestoreRestError(
      429,
      'TOO_MANY_ATTEMPTS',
      'Terlalu banyak percobaan login. Silakan tunggu beberapa menit lalu coba lagi.'
    );
  }
  if (reason.includes('OPERATION_NOT_ALLOWED') || reason.includes('PASSWORD_LOGIN_DISABLED')) {
    return new FirestoreRestError(
      503,
      'AUTH_PROVIDER_DISABLED',
      'Layanan autentikasi password belum aktif pada proyek.'
    );
  }
  return new FirestoreRestError(
    502,
    'AUTH_SERVICE_ERROR',
    'Terjadi gangguan layanan autentikasi. Silakan coba lagi.'
  );
}

export async function signUpPasswordRest(
  internalEmail: string,
  password: string
): Promise<IdentitySessionTokens> {
  const cfg = getServerFirebaseConfig();
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: internalEmail,
      password,
      returnSecureToken: true,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw mapIdentityError(res.status, text);
  }
  const data = JSON.parse(text) as {
    localId: string;
    idToken: string;
    refreshToken: string;
    expiresIn: string;
  };
  return {
    uid: data.localId,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresInSec: Math.max(300, Number(data.expiresIn) || 3600),
  };
}

export async function signInPasswordRest(
  internalEmail: string,
  password: string
): Promise<IdentitySessionTokens> {
  const cfg = getServerFirebaseConfig();
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: internalEmail,
      password,
      returnSecureToken: true,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw mapIdentityError(res.status, text);
  }
  const data = JSON.parse(text) as {
    localId: string;
    idToken: string;
    refreshToken: string;
    expiresIn: string;
  };
  return {
    uid: data.localId,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresInSec: Math.max(300, Number(data.expiresIn) || 3600),
  };
}

export async function refreshIdTokenRest(refreshToken: string): Promise<IdentitySessionTokens> {
  const cfg = getServerFirebaseConfig();
  const url = `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new FirestoreRestError(401, 'UNAUTHENTICATED', 'Sesi Anda telah berakhir. Silakan login kembali.');
  }
  const data = JSON.parse(text) as {
    user_id: string;
    id_token: string;
    refresh_token: string;
    expires_in: string;
  };
  return {
    uid: data.user_id,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresInSec: Math.max(300, Number(data.expires_in) || 3600),
  };
}

export async function updatePasswordRest(
  idToken: string,
  newPassword: string
): Promise<{ idToken: string; refreshToken: string; expiresInSec: number }> {
  const cfg = getServerFirebaseConfig();
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      password: newPassword,
      returnSecureToken: true,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw mapIdentityError(res.status, text);
  }
  const data = JSON.parse(text) as {
    idToken: string;
    refreshToken: string;
    expiresIn: string;
  };
  return {
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresInSec: Math.max(300, Number(data.expiresIn) || 3600),
  };
}

export async function deleteAuthUserRest(idToken: string): Promise<void> {
  const cfg = getServerFirebaseConfig();
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${encodeURIComponent(cfg.apiKey)}`;
  await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  }).catch(() => {});
}

function getBaseUrl(): string {
  const cfg = getServerFirebaseConfig();
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents`;
}

function getDocumentResourceName(docPath: string): string {
  const cfg = getServerFirebaseConfig();
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const cleanPath = docPath.replace(/^\/+/, '');
  return `projects/${cfg.projectId}/databases/${dbId}/documents/${cleanPath}`;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      return { integerValue: '0' };
    }
    if (Number.isInteger(val) && Math.abs(val) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function fromFirestoreValue(val?: FirestoreValue): unknown {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDocument(doc: FirestoreDocument): {
  id: string;
  data: Record<string, unknown>;
} {
  const parts = doc.name.split('/');
  const id = parts[parts.length - 1] || '';
  const data: Record<string, unknown> = {};
  const fields = doc.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    data[k] = fromFirestoreValue(v);
  }
  return { id, data };
}

function mapRestError(status: number, rawBody: string): FirestoreRestError {
  const lower = rawBody.toLowerCase();
  if (lower.includes('quota exceeded') || status === 429) {
    return new FirestoreRestError(
      429,
      'QUOTA_EXCEEDED',
      'Kuota harian layanan penyimpanan cloud tercapai. Silakan coba lagi nanti.'
    );
  }
  if (status === 403 || lower.includes('permission_denied') || lower.includes('insufficient permissions')) {
    return new FirestoreRestError(
      403,
      'PERMISSION_DENIED',
      'Akses ke data ditolak oleh aturan keamanan.'
    );
  }
  if (status === 401 || lower.includes('unauthenticated')) {
    return new FirestoreRestError(
      401,
      'UNAUTHENTICATED',
      'Sesi login tidak valid atau telah kedaluwarsa. Silakan masuk kembali.'
    );
  }
  if (status === 404 || lower.includes('not_found')) {
    return new FirestoreRestError(404, 'NOT_FOUND', 'Data tidak ditemukan.');
  }
  if (status === 409 || lower.includes('already_exists') || lower.includes('failed_precondition')) {
    return new FirestoreRestError(
      409,
      'CONFLICT',
      'Data mengalami perubahan bersamaan atau sudah tidak tersedia.'
    );
  }
  if (status === 400 || lower.includes('invalid_argument')) {
    return new FirestoreRestError(400, 'INVALID_ARGUMENT', 'Format data tidak valid.');
  }
  return new FirestoreRestError(
    502,
    'STORAGE_ERROR',
    'Terjadi gangguan sinkronisasi penyimpanan cloud. Silakan coba lagi.'
  );
}

export async function getDocRest(
  idToken: string,
  docPath: string
): Promise<{ exists: boolean; id: string; data: Record<string, unknown> | null }> {
  const cleanPath = docPath.replace(/^\/+/, '');
  const url = `${getBaseUrl()}/${cleanPath}`;
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (res.status === 404) {
    const parts = cleanPath.split('/');
    return { exists: false, id: parts[parts.length - 1] || '', data: null };
  }

  const text = await res.text();
  if (!res.ok) {
    throw mapRestError(res.status, text);
  }

  const parsed = JSON.parse(text) as FirestoreDocument;
  const decoded = fromFirestoreDocument(parsed);
  return { exists: true, id: decoded.id, data: decoded.data };
}

export async function runQueryRest(
  idToken: string,
  parentPath: string,
  collectionId: string,
  ownerIdFilter?: string
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  const cleanParent = parentPath.replace(/^\/+/, '');
  const base = getBaseUrl();
  const url = cleanParent ? `${base}/${cleanParent}:runQuery` : `${base}:runQuery`;

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId }],
  };

  if (ownerIdFilter) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: 'ownerId' },
        op: 'EQUAL',
        value: { stringValue: ownerIdFilter },
      },
    };
  }

  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ structuredQuery }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw mapRestError(res.status, text);
  }

  const rows = JSON.parse(text) as Array<{ document?: FirestoreDocument }>;
  const results: { id: string; data: Record<string, unknown> }[] = [];
  for (const row of rows) {
    if (row.document) {
      results.push(fromFirestoreDocument(row.document));
    }
  }
  return results;
}

export async function commitRest(idToken: string, writes: RestWriteSpec[]): Promise<void> {
  if (writes.length === 0) return;
  const cfg = getServerFirebaseConfig();
  const dbId = encodeURIComponent(cfg.firestoreDatabaseId || '(default)');
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${dbId}/documents:commit`;

  const CHUNK_SIZE = 400;
  for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
    const chunk = writes.slice(i, i + CHUNK_SIZE);
    const restWrites = chunk.map((w) => {
      const name = getDocumentResourceName(w.docPath);
      if (w.type === 'delete') {
        return { delete: name };
      }

      const rawData = { ...(w.data || {}) };
      const tsFields = Array.from(new Set(w.serverTimestampFields || []));
      for (const tsField of tsFields) {
        delete rawData[tsField];
      }

      const fields = toFirestoreFields(rawData);
      const writeObj: Record<string, unknown> = {
        update: {
          name,
          fields,
        },
      };

      if (w.type === 'update') {
        writeObj.updateMask = {
          fieldPaths: Object.keys(fields),
        };
        writeObj.currentDocument = { exists: true };
      } else if (w.mustExist === false) {
        writeObj.currentDocument = { exists: false };
      }

      if (tsFields.length > 0) {
        writeObj.updateTransforms = tsFields.map((fieldPath) => ({
          fieldPath,
          setToServerValue: 'REQUEST_TIME',
        }));
      }

      return writeObj;
    });

    const res = await fetchWithTimeout(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: restWrites }),
    });

    const text = await res.text();
    if (!res.ok) {
      throw mapRestError(res.status, text);
    }
  }
}
