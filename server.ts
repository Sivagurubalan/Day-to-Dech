import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {GoogleGenAI} from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import {createServer as createViteServer} from 'vite';
import {registerSmartNewsRoutes} from './server/newsEngine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const SESSION_COOKIE_NAME = 'dtd_session';
// Keep session active for 1 year unless the user explicitly signs out in Settings
const SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;

// Derive AES-256-GCM key & HMAC signing secret (falls back to ephemeral CSPRNG in dev)
const MASTER_SECRET =
  process.env.SESSION_SECRET?.trim() ||
  process.env.DAYTODECH_ENCRYPTION_KEY?.trim() ||
  crypto.randomBytes(32).toString('hex');
const ENC_KEY = crypto.createHash('sha256').update(MASTER_SECRET).digest();

// Read public Firebase web config for verifying Google/Firebase ID tokens on the server
let FIREBASE_API_KEY = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {apiKey?: string};
    FIREBASE_API_KEY = raw.apiKey ?? '';
  }
} catch {
  FIREBASE_API_KEY = '';
}

interface EncryptedEnvelope {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

function encryptJson(payload: unknown): EncryptedEnvelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptJson<T>(env: EncryptedEnvelope): T {
  const iv = Buffer.from(env.iv, 'base64');
  const tag = Buffer.from(env.tag, 'base64');
  const data = Buffer.from(env.data, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

interface StoredUser {
  id: string;
  email: string | null;
  phoneNumber: string | null;
  name: string;
  avatarUrl: string | null;
  authProvider: 'google' | 'password';
  googleId: string | null;
  emailVerified: boolean;
  role: string;
  createdAt: string;
  lastLoginAt: string;
}

interface DbUserRow {
  id: string;
  username_key: string;
  name: string;
  email: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  auth_provider: 'google' | 'password';
  google_id: string | null;
  email_verified: number;
  role: string;
  password_hash: string | null;
  created_at: string;
  last_login_at: string;
}

interface SessionRecord {
  sub: string;
  jti: string;
  exp: number;
  tokenHash: string;
  user: StoredUser;
}

// Persistent server-side SQLite database (secret credential hashes & sessions never leave the server)
const DB_DIR = path.resolve(__dirname, 'data');
fs.mkdirSync(DB_DIR, {recursive: true, mode: 0o700});
const DB_PATH = path.join(DB_DIR, 'daytodech.db');
const authDb = new DatabaseSync(DB_PATH);
try {
  fs.chmodSync(DB_PATH, 0o600);
} catch {
  // Filesystem may ignore chmod
}

authDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT,
    phone_number TEXT,
    avatar_url TEXT,
    auth_provider TEXT NOT NULL CHECK (auth_provider IN ('google', 'password')),
    google_id TEXT,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'user',
    password_hash TEXT,
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    jti TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    revoked_at INTEGER,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspace_sync (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    envelope TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspace_backups (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    checksum TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    confirmed_at TEXT NOT NULL,
    envelope TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS analyzed_emails (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gmail_message_id TEXT,
    thread_id TEXT,
    account_email TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    sender TEXT NOT NULL,
    subject TEXT NOT NULL,
    snippet TEXT NOT NULL,
    body TEXT NOT NULL,
    received_at TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    category_key TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 0.85,
    needs_review INTEGER NOT NULL DEFAULT 0,
    priority TEXT NOT NULL DEFAULT 'Low',
    importance_score INTEGER NOT NULL DEFAULT 30,
    importance_tier TEXT NOT NULL DEFAULT 'low',
    is_important INTEGER NOT NULL DEFAULT 0,
    importance_reason TEXT NOT NULL DEFAULT '',
    urgent_signals_json TEXT NOT NULL DEFAULT '[]',
    deadline TEXT,
    verdict TEXT NOT NULL DEFAULT 'authentic',
    trust_score INTEGER NOT NULL DEFAULT 85,
    spam_signals_json TEXT NOT NULL DEFAULT '[]',
    estimated_minutes INTEGER NOT NULL DEFAULT 5,
    estimated_duration TEXT NOT NULL DEFAULT '5 min',
    summary TEXT NOT NULL DEFAULT '',
    recommended_action TEXT NOT NULL DEFAULT '',
    analysis_engine TEXT NOT NULL DEFAULT 'gemini',
    analyzed_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_analyzed_emails_user_gmail
    ON analyzed_emails (user_id, gmail_message_id)
    WHERE gmail_message_id IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_analyzed_emails_user_received
    ON analyzed_emails (user_id, received_at DESC);
`);

// Safe additive migrations for rich Gmail HTML rendering (preserves all existing emails)
{
  const cols = authDb.prepare('PRAGMA table_info(analyzed_emails)').all() as unknown as Array<{name: string}>;
  const existing = new Set(cols.map((c) => c.name));
  if (!existing.has('body_html')) {
    authDb.exec('ALTER TABLE analyzed_emails ADD COLUMN body_html TEXT');
  }
  if (!existing.has('to_header')) {
    authDb.exec('ALTER TABLE analyzed_emails ADD COLUMN to_header TEXT');
  }
  if (!existing.has('attachments_json')) {
    authDb.exec("ALTER TABLE analyzed_emails ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]'");
  }
}

function mapDbUser(row: DbUserRow): StoredUser {
  return {
    id: row.id,
    email: row.email,
    phoneNumber: row.phone_number,
    name: row.name,
    avatarUrl: row.avatar_url,
    authProvider: row.auth_provider,
    googleId: row.google_id,
    emailVerified: Boolean(row.email_verified),
    role: row.role,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

function normalizeNameKey(name: string): string {
  return `name:${name.trim().replace(/\s+/g, ' ').toLowerCase()}`;
}

function sanitizeAccountName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/\s+/g, ' ');
}

function validateNewPassword(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (password.length > 128) return 'Password must be 128 characters or fewer.';
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

function scryptAsync(password: string, saltHex: string, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      Buffer.from(saltHex, 'hex'),
      SCRYPT_KEYLEN,
      {N: n, r, p},
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      },
    );
  });
}

async function hashPassword(password: string): Promise<string> {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, saltHex, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${saltHex}$${derived.toString('hex')}`;
}

const DUMMY_SCRYPT_HASH =
  `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${'00'.repeat(16)}$${'00'.repeat(SCRYPT_KEYLEN)}`;

async function verifyPassword(password: string, storedHash: string | null): Promise<boolean> {
  const candidate = storedHash || DUMMY_SCRYPT_HASH;
  const parts = candidate.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltHex = parts[4];
  const expectedHex = parts[5];
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || !saltHex || !expectedHex) {
    return false;
  }
  try {
    const derived = await scryptAsync(password, saltHex, n, r, p);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    const match = crypto.timingSafeEqual(derived, expected);
    return Boolean(storedHash) && match;
  } catch {
    return false;
  }
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Prepared parameterized SQL statements
const stmtFindUserByKey = authDb.prepare('SELECT * FROM users WHERE username_key = ? LIMIT 1');
const stmtFindUserById = authDb.prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
const stmtInsertUser = authDb.prepare(`
  INSERT INTO users (
    id, username_key, name, email, phone_number, avatar_url,
    auth_provider, google_id, email_verified, role, password_hash, created_at, last_login_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtUpdateUserLogin = authDb.prepare(`
  UPDATE users SET name = ?, avatar_url = ?, google_id = ?, last_login_at = ? WHERE id = ?
`);
const stmtTouchLogin = authDb.prepare('UPDATE users SET last_login_at = ? WHERE id = ?');
const stmtInsertSession = authDb.prepare(`
  INSERT INTO sessions (token_hash, jti, user_id, expires_at, revoked_at, created_at)
  VALUES (?, ?, ?, ?, NULL, ?)
`);
const stmtFindSessionWithUser = authDb.prepare(`
  SELECT
    s.token_hash AS s_token_hash,
    s.jti AS s_jti,
    s.expires_at AS s_expires_at,
    s.revoked_at AS s_revoked_at,
    u.*
  FROM sessions s
  INNER JOIN users u ON u.id = s.user_id
  WHERE s.token_hash = ?
  LIMIT 1
`);
const stmtRevokeSession = authDb.prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ?');
const stmtUpsertSync = authDb.prepare(`
  INSERT INTO workspace_sync (user_id, envelope, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(user_id) DO UPDATE SET envelope = excluded.envelope, updated_at = excluded.updated_at
`);
const stmtGetSync = authDb.prepare('SELECT envelope FROM workspace_sync WHERE user_id = ? LIMIT 1');
const stmtUpsertBackup = authDb.prepare(`
  INSERT INTO workspace_backups (user_id, id, checksum, size_bytes, confirmed_at, envelope)
  VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(user_id) DO UPDATE SET
    id = excluded.id,
    checksum = excluded.checksum,
    size_bytes = excluded.size_bytes,
    confirmed_at = excluded.confirmed_at,
    envelope = excluded.envelope
`);
const stmtGetBackup = authDb.prepare(
  'SELECT id, checksum, size_bytes, confirmed_at FROM workspace_backups WHERE user_id = ? LIMIT 1',
);

// Sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(bucketKey: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (rateBuckets.get(bucketKey) ?? []).filter((ts) => now - ts < windowMs);
  if (list.length >= limit) {
    rateBuckets.set(bucketKey, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(bucketKey, list);
  return true;
}

function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || proto === 'https';
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secureAttrs = isSecureRequest(req)
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly${secureAttrs}`,
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const secureAttrs = isSecureRequest(req)
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly${secureAttrs}`,
  );
}

function verifySameOriginCsrf(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'Day-to-Dech') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost) && originHost === expectedHost;
  } catch {
    return false;
  }
}

function issueDbSession(user: StoredUser): {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + SESSION_TTL_SECONDS;
  const rawToken = `dtd_${crypto.randomBytes(32).toString('base64url')}`;
  const tokenHash = hashSessionToken(rawToken);
  const jti = crypto.randomBytes(12).toString('hex');
  stmtInsertSession.run(tokenHash, jti, user.id, expSec, new Date().toISOString());
  return {
    accessToken: rawToken,
    refreshToken: '',
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

function lookupSessionByToken(rawToken: string | null | undefined): SessionRecord | null {
  if (!rawToken || rawToken.length < 16) return null;
  const tokenHash = hashSessionToken(rawToken.trim());
  const row = stmtFindSessionWithUser.get(tokenHash) as
    | (DbUserRow & {
        s_token_hash: string;
        s_jti: string;
        s_expires_at: number;
        s_revoked_at: number | null;
      })
    | undefined;
  if (!row) return null;
  if (row.s_revoked_at !== null) return null;
  if (Math.floor(Date.now() / 1000) > row.s_expires_at) return null;
  return {
    sub: row.id,
    jti: row.s_jti,
    exp: row.s_expires_at,
    tokenHash: row.s_token_hash,
    user: mapDbUser(row),
  };
}

function verifySessionRequest(
  req: Request,
  options?: {allowCookie?: boolean; requireCsrfOnCookie?: boolean},
): SessionRecord | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const parsed = lookupSessionByToken(authHeader.slice(7));
    if (parsed) return parsed;
  }
  if (options?.allowCookie !== false) {
    const cookieToken = readCookie(req, SESSION_COOKIE_NAME);
    if (cookieToken) {
      if (options?.requireCsrfOnCookie && !verifySameOriginCsrf(req)) {
        return null;
      }
      return lookupSessionByToken(cookieToken);
    }
  }
  return null;
}

function upsertGoogleUser(identity: {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}): {user: StoredUser; isReturning: boolean} {
  const key = `google:${identity.email.toLowerCase()}`;
  const now = new Date().toISOString();
  const existing = stmtFindUserByKey.get(key) as DbUserRow | undefined;
  if (existing) {
    stmtUpdateUserLogin.run(
      identity.name,
      identity.picture ?? existing.avatar_url,
      identity.sub,
      now,
      existing.id,
    );
    const updated = stmtFindUserById.get(existing.id) as unknown as DbUserRow;
    return {user: mapDbUser(updated), isReturning: true};
  }
  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  stmtInsertUser.run(
    id,
    key,
    identity.name,
    identity.email,
    null,
    identity.picture,
    'google',
    identity.sub,
    1,
    'user',
    null,
    now,
    now,
  );
  const inserted = stmtFindUserById.get(id) as unknown as DbUserRow;
  return {user: mapDbUser(inserted), isReturning: false};
}

// Verify Google OAuth access token or Firebase ID token against Google servers
async function verifyGoogleIdentity(params: {
  accessToken?: string;
  idToken?: string;
}): Promise<{sub: string; email: string; name: string; picture: string | null} | null> {
  if (params.accessToken) {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {Authorization: `Bearer ${params.accessToken}`},
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          sub?: string;
          email?: string;
          name?: string;
          picture?: string;
          email_verified?: boolean;
        };
        if (data.sub && data.email) {
          return {
            sub: data.sub,
            email: data.email,
            name: data.name || data.email.split('@')[0],
            picture: data.picture ?? null,
          };
        }
      }
    } catch {
      // Fallback to Firebase ID token lookup below
    }
  }

  if (params.idToken && FIREBASE_API_KEY) {
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({idToken: params.idToken}),
          signal: AbortSignal.timeout(7000),
        },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          users?: Array<{
            localId?: string;
            email?: string;
            displayName?: string;
            photoUrl?: string;
          }>;
        };
        const u = data.users?.[0];
        if (u?.localId && u.email) {
          return {
            sub: u.localId,
            email: u.email,
            name: u.displayName || u.email.split('@')[0],
            picture: u.photoUrl ?? null,
          };
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

// Cleanup stale rate-limit buckets and in-memory caches periodically
const MAX_SERVER_RATE_BUCKETS = 2000;
const MAX_REVERSE_GEOCODE_CACHE = 500;
const MAX_LOCAL_NEWS_CACHE = 150;
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of rateBuckets.entries()) {
    const active = list.filter((ts) => now - ts < 15 * 60_000);
    if (active.length === 0) rateBuckets.delete(k);
    else rateBuckets.set(k, active);
  }
  while (rateBuckets.size > MAX_SERVER_RATE_BUCKETS) {
    const oldest = rateBuckets.keys().next().value;
    if (!oldest) break;
    rateBuckets.delete(oldest);
  }
  for (const [k, entry] of reverseGeocodeCache.entries()) {
    if (now - entry.at > 24 * 60 * 60_000) reverseGeocodeCache.delete(k);
  }
  while (reverseGeocodeCache.size > MAX_REVERSE_GEOCODE_CACHE) {
    const oldest = reverseGeocodeCache.keys().next().value;
    if (!oldest) break;
    reverseGeocodeCache.delete(oldest);
  }
  for (const [k, entry] of localNewsCache.entries()) {
    if (now - entry.at > 20 * 60_000) localNewsCache.delete(k);
  }
  while (localNewsCache.size > MAX_LOCAL_NEWS_CACHE) {
    const oldest = localNewsCache.keys().next().value;
    if (!oldest) break;
    localNewsCache.delete(oldest);
  }
}, 60_000).unref();

const geminiKey = process.env.GEMINI_API_KEY?.trim();
const aiClient = geminiKey
  ? new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    })
  : null;

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({limit: '2mb'}));

// Security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---- Health & Provider Discovery ----
app.get('/ping', (_req: Request, res: Response) => {
  res.json({ok: true, service: 'day-to-dech', ts: new Date().toISOString()});
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    encryption: 'AES-256-GCM',
    googleAuthConfigured: Boolean(FIREBASE_API_KEY),
    aiEnabled: Boolean(aiClient),
    uptimeSec: Math.round(process.uptime()),
  });
});

app.get('/v1/auth/providers', (_req: Request, res: Response) => {
  res.json({
    google: {
      enabled: Boolean(FIREBASE_API_KEY),
    },
    password: {
      enabled: true,
    },
  });
});

// ---- Local Account Registration (Name + Password + Confirm Password) ----
app.post('/v1/auth/register', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`register:${clientIp}`, 12, 60_000)) {
    res.status(429).json({error: 'Too many account attempts. Please wait a minute.'});
    return;
  }

  const name = sanitizeAccountName(req.body?.name);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (name.length < 2 || name.length > 60) {
    res.status(400).json({error: 'Name must be between 2 and 60 characters.'});
    return;
  }

  const pwError = validateNewPassword(password);
  if (pwError) {
    res.status(400).json({error: pwError});
    return;
  }

  if (password !== confirmPassword) {
    res.status(400).json({error: 'Passwords do not match. Please re-enter the same password.'});
    return;
  }

  const usernameKey = normalizeNameKey(name);
  const existing = stmtFindUserByKey.get(usernameKey) as DbUserRow | undefined;
  if (existing) {
    res.status(409).json({
      error: 'An account with this name already exists. Switch to Sign in instead.',
    });
    return;
  }

  const passwordHash = await hashPassword(password);
  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date().toISOString();

  try {
    stmtInsertUser.run(
      id,
      usernameKey,
      name,
      null,
      null,
      null,
      'password',
      null,
      0,
      'user',
      passwordHash,
      now,
      now,
    );
  } catch {
    res.status(409).json({
      error: 'An account with this name already exists. Switch to Sign in instead.',
    });
    return;
  }

  const row = stmtFindUserById.get(id) as unknown as DbUserRow;
  const user = mapDbUser(row);
  const session = issueDbSession(user);
  setSessionCookie(req, res, session.accessToken);
  res.status(201).json({user, ...session});
});

// ---- Local Account Sign-In (Name + Password) ----
app.post('/v1/auth/login', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`login:${clientIp}`, 15, 60_000)) {
    res.status(429).json({error: 'Too many sign-in attempts. Please wait a minute.'});
    return;
  }

  const name = sanitizeAccountName(req.body?.name);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2 || !password || password.length > 128) {
    res.status(400).json({error: 'Please enter both your name and password.'});
    return;
  }

  const usernameKey = normalizeNameKey(name);
  const row = stmtFindUserByKey.get(usernameKey) as DbUserRow | undefined;
  const valid = await verifyPassword(
    password,
    row && row.auth_provider === 'password' ? row.password_hash : null,
  );

  if (!row || !valid) {
    res.status(401).json({error: 'Incorrect name or password.'});
    return;
  }

  const now = new Date().toISOString();
  stmtTouchLogin.run(now, row.id);
  const updated = stmtFindUserById.get(row.id) as unknown as DbUserRow;
  const user = mapDbUser(updated);
  const session = issueDbSession(user);
  setSessionCookie(req, res, session.accessToken);
  res.json({user, ...session});
});

// ---- Google OAuth Session Exchange ----
app.post('/v1/auth/google-session', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`google:${clientIp}`, 20, 60_000)) {
    res.status(429).json({error: 'Too many sign-in attempts. Please wait a minute.'});
    return;
  }

  const accessToken =
    typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : undefined;
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : undefined;

  if (!accessToken && !idToken) {
    res.status(400).json({error: 'Google authentication token is required.'});
    return;
  }

  const identity = await verifyGoogleIdentity({accessToken, idToken});
  if (!identity) {
    res.status(401).json({error: 'Could not verify Google account credentials.'});
    return;
  }

  const {user, isReturning} = upsertGoogleUser(identity);
  const session = issueDbSession(user);
  setSessionCookie(req, res, session.accessToken);
  res.json({user, ...session, isReturning});
});

// ---- Session Inspection & Sign-Out ----
app.get('/v1/auth/me', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Session expired or unauthorized.'});
    return;
  }
  const rawToken =
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : readCookie(req, SESSION_COOKIE_NAME)) || '';
  res.json({
    user: auth.user,
    accessToken: rawToken,
    refreshToken: '',
    expiresAt: new Date(auth.exp * 1000).toISOString(),
  });
});

app.post('/v1/auth/logout', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (auth) {
    stmtRevokeSession.run(Math.floor(Date.now() / 1000), auth.tokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ok: true});
});

// ---- Encrypted Workspace Sync & Backups (persisted in SQLite) ----
app.post('/v1/sync/:userId/push', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  const userId = String(req.params.userId || '');
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (auth.sub !== userId) {
    res.status(403).json({error: 'Forbidden: cannot access another user workspace.'});
    return;
  }
  const syncedAt = new Date().toISOString();
  const envelope = encryptJson({snapshot: req.body?.snapshot ?? {}, pushedAt: syncedAt});
  stmtUpsertSync.run(userId, JSON.stringify(envelope), syncedAt);
  res.json({ok: true, syncedAt, encryption: 'AES-256-GCM'});
});

app.get('/v1/sync/:userId/pull', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true});
  const userId = String(req.params.userId || '');
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (auth.sub !== userId) {
    res.status(403).json({error: 'Forbidden: cannot access another user workspace.'});
    return;
  }
  const row = stmtGetSync.get(userId) as {envelope: string} | undefined;
  if (!row) {
    res.json({snapshot: null, pushedAt: null});
    return;
  }
  try {
    res.json(decryptJson(JSON.parse(row.envelope) as EncryptedEnvelope));
  } catch {
    res.json({snapshot: null, pushedAt: null});
  }
});

app.post('/v1/backups/:userId', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  const userId = String(req.params.userId || '');
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (auth.sub !== userId) {
    res.status(403).json({error: 'Forbidden: cannot modify another user backups.'});
    return;
  }
  const serialized = JSON.stringify(req.body?.snapshot ?? {});
  const checksum = crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 16);
  const id = `bkp_${crypto.randomBytes(5).toString('hex')}`;
  const sizeBytes = Buffer.byteLength(serialized, 'utf8');
  const confirmedAt = new Date().toISOString();
  const envelope = encryptJson(req.body?.snapshot ?? {});
  stmtUpsertBackup.run(userId, id, checksum, sizeBytes, confirmedAt, JSON.stringify(envelope));
  res.json({id, checksum, sizeBytes, confirmedAt});
});

app.get('/v1/backups/:userId/latest', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true});
  const userId = String(req.params.userId || '');
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (auth.sub !== userId) {
    res.status(403).json({error: 'Forbidden.'});
    return;
  }
  const row = stmtGetBackup.get(userId) as
    | {id: string; checksum: string; size_bytes: number; confirmed_at: string}
    | undefined;
  if (!row) {
    res.json({receipt: null});
    return;
  }
  res.json({
    receipt: {
      id: row.id,
      checksum: row.checksum,
      sizeBytes: row.size_bytes,
      confirmedAt: row.confirmed_at,
    },
  });
});

// ---- Server-side Reverse Geocoding & Live Multi-Source News ----

interface GeocodeResult {
  streetAddress: string;
  neighborhood: string;
  city: string;
  district: string;
  state: string;
  country: string;
  countryCode: string;
  postalCode: string;
  displayName: string;
  source: string;
}

const reverseGeocodeCache = new Map<string, {at: number; value: GeocodeResult}>();
const REVERSE_CACHE_TTL_MS = 10 * 60_000;

function sanitizeHttpUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    // ignore malformed URL
  }
  return undefined;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    })
    .replace(/&#(\d+);/g, (match, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&bull;/gi, '•')
    .replace(/&middot;/gi, '·')
    .replace(/&copy;/gi, '©')
    .replace(/&reg;/gi, '®')
    .replace(/&trade;/gi, '™')
    .replace(/&euro;/gi, '€')
    .replace(/&pound;/gi, '£')
    .replace(/&times;/gi, '×');
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractXmlAttr(block: string, tag: string, attr: string): string {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function cleanHeadlineTitle(rawTitle: string, sourceName: string): string {
  const clean = stripTags(rawTitle);
  if (sourceName) {
    const suffix = ` - ${sourceName}`;
    if (clean.endsWith(suffix) && clean.length > suffix.length + 12) {
      return clean.slice(0, -suffix.length).trim();
    }
  }
  return clean;
}

function classifyNewsTopic(text: string): {
  category: 'civic' | 'weather' | 'community' | 'health' | 'economy';
  imageKey: 'civic' | 'weather' | 'community';
} {
  const lower = text.toLowerCase();
  if (/(rain|storm|cyclone|flood|weather|monsoon|heatwave|temperature|humidity|aqi|fog|forecast|wind)/.test(lower)) {
    return {category: 'weather', imageKey: 'weather'};
  }
  if (/(health|hospital|clinic|doctor|vaccine|dengue|medical|wellness|patient|drug|pharma)/.test(lower)) {
    return {category: 'health', imageKey: 'community'};
  }
  if (/(market|stock|economy|bank|rupee|inflation|trade|business|startup|job|tax|price|fuel|gst|finance)/.test(lower)) {
    return {category: 'economy', imageKey: 'civic'};
  }
  if (/(police|court|election|minister|govt|government|municipality|metro|train|bus|road|traffic|bridge|water|power|school|university|exam|civic|highway)/.test(lower)) {
    return {category: 'civic', imageKey: 'civic'};
  }
  return {category: 'community', imageKey: 'community'};
}

function describeWmoCode(code?: number): string {
  if (typeof code !== 'number') return 'Live conditions';
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code >= 66 && code <= 67) return 'Freezing rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Mixed conditions';
}

function describeAqi(aqi?: number | null): string {
  if (typeof aqi !== 'number' || !Number.isFinite(aqi)) return '';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Sensitive groups';
  if (aqi <= 200) return 'Unhealthy';
  return 'Very unhealthy';
}

function inferCountryCode(rawCode: string, lat?: number, lon?: number): string {
  const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned.length === 2) return cleaned;
  // Rough bounding box check for India if coordinates are provided without countryCode
  if (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= 6 &&
    lat <= 37.5 &&
    lon >= 68 &&
    lon <= 97.5
  ) {
    return 'IN';
  }
  return 'IN';
}

interface ParsedRssArticle {
  title: string;
  summary: string;
  url: string;
  source: string;
  sourceDomain?: string;
  publishedAt: string;
  imageUrl?: string;
}

async function fetchGoogleNewsRss(
  rssUrl: string,
  maxItems = 8,
): Promise<ParsedRssArticle[]> {
  try {
    const resp = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Day-to-Dech/1.0 (+news-briefing)',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return [];
    const xml = await resp.text();
    const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    const articles: ParsedRssArticle[] = [];

    for (const block of itemMatches) {
      if (articles.length >= maxItems) break;
      const sourceRaw = stripTags(extractXmlTag(block, 'source'));
      const sourceHref = sanitizeHttpUrl(extractXmlAttr(block, 'source', 'url'));
      const rawTitle = extractXmlTag(block, 'title');
      const title = cleanHeadlineTitle(rawTitle, sourceRaw);
      const link = sanitizeHttpUrl(stripTags(extractXmlTag(block, 'link')));
      if (!title || !link) continue;

      const rawDesc = extractXmlTag(block, 'description');
      const descClean = stripTags(rawDesc);
      // Google News RSS descriptions often repeat just the title + publisher; keep only useful extra text
      let summary = descClean;
      if (!summary || summary.toLowerCase().startsWith(title.toLowerCase().slice(0, 28))) {
        summary = sourceRaw
          ? `Live coverage reported by ${sourceRaw}. Open the full article to read complete details.`
          : 'Live news update. Open the full article to read complete details.';
      }
      if (summary.length > 260) {
        summary = `${summary.slice(0, 257).trimEnd()}...`;
      }

      const pubRaw = stripTags(extractXmlTag(block, 'pubDate'));
      const parsedDate = pubRaw ? new Date(pubRaw) : null;
      const publishedAt =
        parsedDate && Number.isFinite(parsedDate.getTime())
          ? parsedDate.toISOString()
          : new Date().toISOString();

      const imgCandidate =
        sanitizeHttpUrl(extractXmlAttr(block, 'media:content', 'url')) ||
        sanitizeHttpUrl(extractXmlAttr(block, 'media:thumbnail', 'url')) ||
        sanitizeHttpUrl(extractXmlAttr(block, 'enclosure', 'url')) ||
        (() => {
          const decodedDesc = decodeHtmlEntities(rawDesc);
          const m = decodedDesc.match(/<img[^>]+src=["']([^"']+)["']/i);
          return m ? sanitizeHttpUrl(m[1]) : undefined;
        })();

      let sourceDomain: string | undefined;
      if (sourceHref) {
        try {
          sourceDomain = new URL(sourceHref).hostname.replace(/^www\./, '');
        } catch {
          sourceDomain = undefined;
        }
      }

      articles.push({
        title,
        summary,
        url: link,
        source: sourceRaw || sourceDomain || 'Google News',
        sourceDomain,
        publishedAt,
        imageUrl: imgCandidate,
      });
    }
    return articles;
  } catch {
    return [];
  }
}

app.get('/v1/location/reverse', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    res.status(400).json({error: 'Valid latitude and longitude are required.'});
    return;
  }

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached && Date.now() - cached.at < REVERSE_CACHE_TTL_MS) {
    res.json(cached.value);
    return;
  }

  // Primary: OpenStreetMap Nominatim (zoom=18 street-level detail)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lon.toFixed(6))}&zoom=18&addressdetails=1&accept-language=en`;
    const nomRes = await fetch(nomUrl, {
      headers: {
        'User-Agent': 'Day-to-Dech/1.0 (personal-workspace-location-resolver)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (nomRes.ok) {
      const data = (await nomRes.json()) as {
        display_name?: string;
        address?: Record<string, string>;
      };
      const addr = data.address ?? {};
      const streetAddress = [addr.house_number, addr.road || addr.pedestrian || addr.footway]
        .filter(Boolean)
        .join(' ');
      const neighborhood =
        addr.neighbourhood ||
        addr.suburb ||
        addr.quarter ||
        addr.residential ||
        addr.hamlet ||
        '';
      const city =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.city_district ||
        '';
      const district =
        addr.state_district ||
        addr.county ||
        addr.city_district ||
        city ||
        '';
      const state = addr.state || addr.region || '';
      const country = addr.country || '';
      const countryCode = (addr.country_code || '').toUpperCase();
      const postalCode = addr.postcode || '';
      const result: GeocodeResult = {
        streetAddress,
        neighborhood,
        city,
        district,
        state,
        country,
        countryCode,
        postalCode,
        displayName:
          data.display_name ||
          [streetAddress, neighborhood, city, district, state, postalCode].filter(Boolean).join(', '),
        source: 'OpenStreetMap Nominatim',
      };
      reverseGeocodeCache.set(cacheKey, {at: Date.now(), value: result});
      res.json(result);
      return;
    }
  } catch {
    // Fall through to BigDataCloud
  }

  // Fallback: BigDataCloud client reverse geocoder
  try {
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
      lat.toFixed(6),
    )}&longitude=${encodeURIComponent(lon.toFixed(6))}&localityLanguage=en`;
    const bdcRes = await fetch(bdcUrl, {
      headers: {Accept: 'application/json'},
      signal: AbortSignal.timeout(5000),
    });
    if (bdcRes.ok) {
      const bdc = (await bdcRes.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        countryName?: string;
        countryCode?: string;
        postcode?: string;
        localityInfo?: {
          administrative?: Array<{name?: string; adminLevel?: number}>;
        };
      };
      const admins = bdc.localityInfo?.administrative ?? [];
      const districtAdmin =
        admins.find((a) => a.adminLevel === 5 || a.adminLevel === 6)?.name ||
        bdc.city ||
        bdc.locality ||
        '';
      const result: GeocodeResult = {
        streetAddress: '',
        neighborhood: bdc.locality || '',
        city: bdc.city || bdc.locality || '',
        district: districtAdmin,
        state: bdc.principalSubdivision || '',
        country: bdc.countryName || '',
        countryCode: (bdc.countryCode || '').toUpperCase(),
        postalCode: bdc.postcode || '',
        displayName: [bdc.locality, bdc.city, districtAdmin, bdc.principalSubdivision, bdc.countryName]
          .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
          .join(', '),
        source: 'BigDataCloud',
      };
      reverseGeocodeCache.set(cacheKey, {at: Date.now(), value: result});
      res.json(result);
      return;
    }
  } catch {
    // Both upstream providers unavailable
  }

  res.status(502).json({error: 'Reverse geocoding services are temporarily unavailable.'});
});

interface NewsCacheEntry {
  at: number;
  payload: {
    items: Record<string, unknown>[];
    meta: {
      fetchedAt: string;
      sources: string[];
      liveCount: number;
      countryCode: string;
      queryArea: string;
      weatherLive: boolean;
    };
  };
}

const localNewsCache = new Map<string, NewsCacheEntry>();
const NEWS_CACHE_TTL_MS = 5 * 60_000;

app.get('/v1/news/local', async (req: Request, res: Response) => {
  const area = String(req.query.area || '').trim().slice(0, 60);
  const city = String(req.query.city || area).trim().slice(0, 60);
  const district = String(req.query.district || '').trim().slice(0, 60);
  const state = String(req.query.state || '').trim().slice(0, 60);
  const force = req.query.force === '1' || req.query.force === 'true';
  const latRaw = req.query.lat !== undefined ? Number(req.query.lat) : NaN;
  const lonRaw = req.query.lon !== undefined ? Number(req.query.lon) : NaN;
  const hasCoords =
    Number.isFinite(latRaw) && Number.isFinite(lonRaw) && Math.abs(latRaw) <= 90 && Math.abs(lonRaw) <= 180;

  const countryCode = inferCountryCode(
    String(req.query.countryCode || ''),
    hasCoords ? latRaw : undefined,
    hasCoords ? lonRaw : undefined,
  );
  const hl = `en-${countryCode}`;
  const ceid = `${countryCode}:en`;

  const displayArea =
    area && area.toLowerCase() !== 'your area'
      ? area
      : city && city.toLowerCase() !== 'your area'
        ? city
        : district || state || (countryCode === 'IN' ? 'India' : 'Top Stories');

  const cacheKey = `${displayArea.toLowerCase()}|${city.toLowerCase()}|${district.toLowerCase()}|${state.toLowerCase()}|${countryCode}|${hasCoords ? `${latRaw.toFixed(2)},${lonRaw.toFixed(2)}` : 'nocoords'}`;
  const cached = localNewsCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.at < NEWS_CACHE_TTL_MS) {
    res.json(cached.payload);
    return;
  }

  // Build targeted Google News RSS queries
  const nearbyQuery =
    city && area && city.toLowerCase() !== area.toLowerCase()
      ? `${area} ${city}`
      : city || area || (countryCode === 'IN' ? 'India news' : 'local news');
  const districtQuery = [district, state].filter(Boolean).join(' ').trim() || state || nearbyQuery;

  const nearbyRssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    `${nearbyQuery} when:7d`,
  )}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`;
  const districtRssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    `${districtQuery} news when:7d`,
  )}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`;
  const topRssUrl = `https://news.google.com/rss?hl=${encodeURIComponent(
    hl,
  )}&gl=${encodeURIComponent(countryCode)}&ceid=${encodeURIComponent(ceid)}`;

  const weatherPromise = hasCoords
    ? fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
          latRaw.toFixed(4),
        )}&longitude=${encodeURIComponent(
          lonRaw.toFixed(4),
        )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=auto`,
        {signal: AbortSignal.timeout(5000)},
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    : Promise.resolve(null);

  const aqiPromise = hasCoords
    ? fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(
          latRaw.toFixed(4),
        )}&longitude=${encodeURIComponent(
          lonRaw.toFixed(4),
        )}&current=us_aqi,pm2_5&timezone=auto`,
        {signal: AbortSignal.timeout(5000)},
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    : Promise.resolve(null);

  const [nearbySettled, districtSettled, topSettled, weatherData, aqiData] =
    await Promise.allSettled([
      fetchGoogleNewsRss(nearbyRssUrl, 6),
      districtQuery.toLowerCase() !== nearbyQuery.toLowerCase()
        ? fetchGoogleNewsRss(districtRssUrl, 6)
        : Promise.resolve([]),
      fetchGoogleNewsRss(topRssUrl, 6),
      weatherPromise,
      aqiPromise,
    ]);

  const nearbyArticles = nearbySettled.status === 'fulfilled' ? nearbySettled.value : [];
  const districtArticles = districtSettled.status === 'fulfilled' ? districtSettled.value : [];
  const topArticles = topSettled.status === 'fulfilled' ? topSettled.value : [];

  const items: Record<string, unknown>[] = [];
  const usedSources = new Set<string>();
  const seenKeys = new Set<string>();
  let weatherLive = false;

  // 1) Live Open-Meteo weather + AQI briefing item when coordinates exist
  const wJson =
    weatherData.status === 'fulfilled'
      ? (weatherData.value as {
          current?: {
            temperature_2m?: number;
            apparent_temperature?: number;
            relative_humidity_2m?: number;
            precipitation?: number;
            weather_code?: number;
            wind_speed_10m?: number;
            time?: string;
          };
        } | null)
      : null;
  const aJson =
    aqiData.status === 'fulfilled'
      ? (aqiData.value as {
          current?: {us_aqi?: number; pm2_5?: number};
        } | null)
      : null;

  if (wJson?.current && typeof wJson.current.temperature_2m === 'number') {
    weatherLive = true;
    const temp = Math.round(wJson.current.temperature_2m * 10) / 10;
    const feels =
      typeof wJson.current.apparent_temperature === 'number'
        ? Math.round(wJson.current.apparent_temperature * 10) / 10
        : temp;
    const humidity =
      typeof wJson.current.relative_humidity_2m === 'number'
        ? Math.round(wJson.current.relative_humidity_2m)
        : undefined;
    const wind =
      typeof wJson.current.wind_speed_10m === 'number'
        ? Math.round(wJson.current.wind_speed_10m * 10) / 10
        : undefined;
    const precip =
      typeof wJson.current.precipitation === 'number'
        ? Math.round(wJson.current.precipitation * 10) / 10
        : undefined;
    const condition = describeWmoCode(wJson.current.weather_code);
    const aqiUs = typeof aJson?.current?.us_aqi === 'number' ? Math.round(aJson.current.us_aqi) : null;
    const pm25 = typeof aJson?.current?.pm2_5 === 'number' ? Math.round(aJson.current.pm2_5 * 10) / 10 : null;
    const aqiLabel = describeAqi(aqiUs);

    const summaryParts = [
      `${condition} at ${temp}°C (feels like ${feels}°C)`,
      humidity !== undefined ? `${humidity}% humidity` : '',
      wind !== undefined ? `wind ${wind} km/h` : '',
      aqiUs !== null ? `US AQI ${aqiUs} (${aqiLabel})` : '',
    ].filter(Boolean);

    const bodyParts = [
      `Live weather reading for ${displayArea} (${latRaw.toFixed(4)}, ${lonRaw.toFixed(4)}): ${condition}.`,
      `Current temperature is ${temp}°C and feels like ${feels}°C.`,
      humidity !== undefined ? `Relative humidity is ${humidity}%.` : '',
      wind !== undefined ? `Surface wind speed is ${wind} km/h.` : '',
      precip !== undefined ? `Precipitation is ${precip} mm.` : '',
      aqiUs !== null
        ? `Air quality index (US AQI) is ${aqiUs} (${aqiLabel})${pm25 !== null ? ` with PM2.5 at ${pm25} µg/m³` : ''}.`
        : '',
    ].filter(Boolean);

    usedSources.add('Open-Meteo');
    items.push({
      id: `live_weather_${latRaw.toFixed(3)}_${lonRaw.toFixed(3)}`,
      scope: 'nearby',
      category: 'weather',
      title: `${displayArea}: ${condition}, ${Math.round(temp)}°C${aqiUs !== null ? ` · AQI ${aqiUs}` : ''}`,
      summary: `${summaryParts.join(' · ')}.`,
      body: bodyParts.join(' '),
      source: 'Open-Meteo Live',
      sourceDomain: 'open-meteo.com',
      url: `https://open-meteo.com/en/docs#latitude=${latRaw.toFixed(4)}&longitude=${lonRaw.toFixed(4)}`,
      isLive: true,
      locationLabel: `${displayArea} · Live GPS`,
      publishedAt: wJson.current.time
        ? new Date(wJson.current.time).toISOString()
        : new Date().toISOString(),
      imageKey: 'weather',
      weatherMetrics: {
        temperatureC: temp,
        feelsLikeC: feels,
        humidityPct: humidity,
        windKmh: wind,
        precipitationMm: precip,
        condition,
        aqiUs,
        pm25,
      },
    });
  }

  const pushArticle = (article: ParsedRssArticle, scope: 'nearby' | 'district', label: string) => {
    const key = article.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 48);
    if (!key || seenKeys.has(key) || seenKeys.has(article.url)) return;
    seenKeys.add(key);
    seenKeys.add(article.url);
    usedSources.add(article.source);
    const topic = classifyNewsTopic(`${article.title} ${article.summary}`);
    items.push({
      id: `rss_${scope}_${key.slice(0, 20)}_${items.length}`,
      scope,
      category: topic.category,
      title: article.title,
      summary: article.summary,
      body: article.summary,
      source: article.source,
      sourceDomain: article.sourceDomain,
      url: article.url,
      imageUrl: article.imageUrl,
      isLive: true,
      locationLabel: label,
      publishedAt: article.publishedAt,
      imageKey: topic.imageKey,
    });
  };

  for (const a of nearbyArticles.slice(0, 4)) {
    pushArticle(a, 'nearby', `${displayArea} · Live`);
  }
  for (const a of districtArticles.slice(0, 4)) {
    pushArticle(a, 'district', `${district || state || countryCode} · Live`);
  }
  if (items.length < 6) {
    for (const a of topArticles) {
      if (items.length >= 8) break;
      pushArticle(a, items.filter((x) => x.scope === 'nearby').length < 3 ? 'nearby' : 'district', `${countryCode} Top News · Live`);
    }
  }

  const liveCount = items.length;

  // Transparent offline notice only if all live sources failed
  if (items.length === 0) {
    items.push({
      id: `news_offline_${Date.now()}`,
      scope: 'district',
      category: 'civic',
      title: `Live news feeds temporarily unreachable for ${displayArea}`,
      summary:
        'Could not reach Google News or Open-Meteo right now. Check your network connection or click Refresh to retry.',
      body: 'Live web feeds could not be fetched on this attempt. Day-to-Dech does not substitute fake local headlines when live news sources are unreachable. Tap Refresh to try fetching again.',
      source: 'Offline notice',
      isLive: false,
      locationLabel: displayArea,
      publishedAt: new Date().toISOString(),
      imageKey: 'civic',
    });
  }

  // Sort non-weather RSS articles newest first while keeping live weather card first if present
  const weatherItems = items.filter((x) => String(x.id).startsWith('live_weather_'));
  const newsItems = items
    .filter((x) => !String(x.id).startsWith('live_weather_'))
    .sort((a, b) => new Date(String(b.publishedAt)).getTime() - new Date(String(a.publishedAt)).getTime());

  const payload = {
    items: [...weatherItems, ...newsItems],
    meta: {
      fetchedAt: new Date().toISOString(),
      sources: Array.from(usedSources).slice(0, 8),
      liveCount,
      countryCode,
      queryArea: displayArea,
      weatherLive,
    },
  };

  if (liveCount > 0) {
    localNewsCache.set(cacheKey, {at: Date.now(), payload});
    if (localNewsCache.size > 40) {
      const oldestKey = localNewsCache.keys().next().value;
      if (oldestKey) localNewsCache.delete(oldestKey);
    }
  }

  res.json(payload);
});

// ---- Universal Fast Companion AI (Streaming + Multi-turn + Google Search Grounding) ----
const COMPANION_SYSTEM_INSTRUCTION = `You are "Companion", an ultra-capable, fast, accurate personal assistant inside Day-to-Dech.
You can answer ANY question — general knowledge, science, math, coding, writing, translation, career advice, health basics, live current events, weather, travel, and personal workspace planning.
Guidelines:
- Answer directly, clearly, and accurately right away (skip filler intros).
- Use the provided Workspace Context whenever the user asks about their tasks, emails, reminders, focus time, notes, location, or local news.
- Respect privacy: if the Email Vault is marked locked, do NOT invent email contents — politely note they can unlock it with their PIN.
- When answering general/world/technical questions, give well-structured, concise answers with bullet points or short code blocks when genuinely helpful.
- For complex or long questions, cover the essential facts thoroughly without unnecessary fluff.`;

interface CompanionHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

function sanitizeHistory(raw: unknown): CompanionHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-10)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as {role?: unknown; text?: unknown};
      const role = obj.role === 'assistant' ? 'assistant' : obj.role === 'user' ? 'user' : null;
      const text = typeof obj.text === 'string' ? obj.text.trim().slice(0, 2000) : '';
      if (!role || !text) return null;
      return {role, text};
    })
    .filter((t): t is CompanionHistoryTurn => t !== null);
}

function shouldUseWebSearch(question: string, requested?: boolean): boolean {
  if (requested !== true) return false;
  // Skip web search for purely internal workspace questions to keep replies blazing fast
  const pureWorkspace =
    /^(what should i prioritize|summarize my (important )?emails|my reminders|my focus|my streak|my alerts|my habits|my notes)/i.test(
      question.trim(),
    );
  return !pureWorkspace;
}

function buildCompanionInput(
  question: string,
  contextSummary: string,
  history: CompanionHistoryTurn[],
): string {
  const parts: string[] = [];
  if (contextSummary.trim()) {
    parts.push(`[Workspace Context — use only when relevant]\n${contextSummary.trim().slice(0, 4000)}`);
  }
  if (history.length > 0) {
    const transcript = history
      .map((h) => `${h.role === 'user' ? 'User' : 'Companion'}: ${h.text}`)
      .join('\n');
    parts.push(`[Recent Conversation]\n${transcript}`);
  }
  parts.push(`[Current Question]\n${question}`);
  return parts.join('\n\n');
}

function extractSafeSources(steps: unknown): Array<{url: string; title?: string}> {
  const byUrl = new Map<string, {url: string; title?: string}>();
  if (!Array.isArray(steps)) return [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {type?: string; content?: unknown[]};
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as {type?: string; annotations?: unknown[]};
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as {type?: string; url?: unknown; title?: unknown};
        if (a.type === 'url_citation' && typeof a.url === 'string') {
          try {
            const parsed = new URL(a.url);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              const title = typeof a.title === 'string' ? a.title.trim().slice(0, 120) : undefined;
              if (!byUrl.has(a.url)) byUrl.set(a.url, {url: a.url, title});
            }
          } catch {
            // Skip malformed URL
          }
        }
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 6);
}

app.post('/v1/companion/ask', async (req: Request, res: Response) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
  const contextSummary =
    typeof req.body?.contextSummary === 'string' ? req.body.contextSummary : '';
  const history = sanitizeHistory(req.body?.history);
  const useWebSearch = shouldUseWebSearch(
    question,
    typeof req.body?.useWebSearch === 'boolean' ? req.body.useWebSearch : undefined,
  );

  if (!question) {
    res.status(400).json({error: 'Question is required.'});
    return;
  }
  if (!aiClient) {
    res.status(503).json({error: 'AI backend not configured', fallback: true});
    return;
  }
  const startedAt = Date.now();
  const runOnce = async (withSearch: boolean) =>
    aiClient.interactions.create({
      model: 'gemini-helium',
      system_instruction: COMPANION_SYSTEM_INSTRUCTION,
      input: buildCompanionInput(question, contextSummary, history),
      ...(withSearch ? {tools: [{type: 'google_search' as const}]} : {}),
      generation_config: {thinking_level: 'minimal'},
      store: false,
    });

  try {
    let interaction;
    let searchUsed = useWebSearch;
    try {
      interaction = await runOnce(useWebSearch);
    } catch {
      if (!useWebSearch) throw new Error('Generation failed');
      searchUsed = false;
      interaction = await runOnce(false);
    }
    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({error: 'Empty response', fallback: true});
      return;
    }
    const sources = searchUsed ? extractSafeSources(interaction.steps) : [];
    res.json({
      text,
      engine: 'gemini',
      sources,
      webGrounded: sources.length > 0,
      responseTimeMs: Date.now() - startedAt,
    });
  } catch {
    res.status(502).json({error: 'Generation failed', fallback: true});
  }
});

app.post('/v1/companion/ask-stream', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`companion:${clientIp}`, 40, 60_000)) {
    res.status(429).json({error: 'Too many requests. Please wait a moment.'});
    return;
  }
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 4000) : '';
  const contextSummary =
    typeof req.body?.contextSummary === 'string' ? req.body.contextSummary : '';
  const history = sanitizeHistory(req.body?.history);
  const useWebSearch = shouldUseWebSearch(
    question,
    typeof req.body?.useWebSearch === 'boolean' ? req.body.useWebSearch : undefined,
  );

  if (!question) {
    res.status(400).json({error: 'Question is required.'});
    return;
  }
  if (!aiClient) {
    res.status(503).json({error: 'AI backend not configured', fallback: true});
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let closed = false;
  res.on('close', () => {
    if (!res.writableEnded) closed = true;
  });

  const startedAt = Date.now();
  const streamFromGemini = async (withSearch: boolean) => {
    const stream = await aiClient.interactions.create({
      model: 'gemini-helium',
      system_instruction: COMPANION_SYSTEM_INSTRUCTION,
      input: buildCompanionInput(question, contextSummary, history),
      ...(withSearch ? {tools: [{type: 'google_search' as const}]} : {}),
      generation_config: {thinking_level: 'minimal'},
      stream: true,
      store: false,
    });

    let emittedAny = false;
    let sources: Array<{url: string; title?: string}> = [];
    for await (const event of stream) {
      if (closed) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        emittedAny = true;
        sendEvent('delta', {text: event.delta.text});
      } else if (event.event_type === 'interaction.completed') {
        const finalSteps = (event as {interaction?: {steps?: unknown}}).interaction?.steps;
        if (withSearch && finalSteps) {
          sources = extractSafeSources(finalSteps);
        }
      }
    }
    return {emittedAny, sources};
  };

  try {
    let result: {emittedAny: boolean; sources: Array<{url: string; title?: string}>};
    try {
      result = await streamFromGemini(useWebSearch);
    } catch {
      if (!useWebSearch || closed) throw new Error('Generation failed');
      result = await streamFromGemini(false);
    }

    if (!closed) {
      sendEvent('done', {
        engine: 'gemini',
        sources: result.sources,
        webGrounded: result.sources.length > 0,
        responseTimeMs: Date.now() - startedAt,
      });
      res.end();
    }
  } catch {
    if (!closed) {
      sendEvent('error', {error: 'Generation failed', fallback: true});
      res.end();
    }
  }
});

// ---- AI Email Intelligence Pipeline: Email API -> Backend -> Processor -> AI Engine -> DB ----
const EMAIL_CATEGORY_KEYS = ['work', 'personal', 'education', 'finance', 'promotions', 'spam'] as const;
type EmailCategoryKey = (typeof EMAIL_CATEGORY_KEYS)[number];
type EmailPriorityLevel = 'High' | 'Medium' | 'Low';

const ALLOWED_EMAIL_CATEGORIES = new Set<string>(EMAIL_CATEGORY_KEYS);
const ALLOWED_VERDICTS = new Set(['authentic', 'suspicious', 'fake_spam']);
const ALLOWED_PRIORITIES = new Set<string>(['High', 'Medium', 'Low']);

interface DbEmailRow {
  id: string;
  user_id: string;
  gmail_message_id: string | null;
  thread_id: string | null;
  account_email: string | null;
  source: 'gmail' | 'manual';
  sender: string;
  to_header: string | null;
  subject: string;
  snippet: string;
  body: string;
  body_html: string | null;
  attachments_json: string;
  received_at: string;
  read: number;
  category_key: string;
  confidence: number;
  needs_review: number;
  priority: string;
  importance_score: number;
  importance_tier: string;
  is_important: number;
  importance_reason: string;
  urgent_signals_json: string;
  deadline: string | null;
  verdict: string;
  trust_score: number;
  spam_signals_json: string;
  estimated_minutes: number;
  estimated_duration: string;
  summary: string;
  recommended_action: string;
  analysis_engine: string;
  analyzed_at: string;
  created_at: string;
}

const stmtListUserEmails = authDb.prepare(`
  SELECT * FROM analyzed_emails
  WHERE user_id = ?
  ORDER BY received_at DESC
  LIMIT 250
`);

const stmtFindEmailByIdForUser = authDb.prepare(`
  SELECT * FROM analyzed_emails
  WHERE id = ? AND user_id = ?
  LIMIT 1
`);

const stmtFindGmailIdsForUser = authDb.prepare(`
  SELECT gmail_message_id, CASE WHEN body_html IS NOT NULL AND body_html != '' THEN 1 ELSE 0 END AS has_html
  FROM analyzed_emails
  WHERE user_id = ? AND gmail_message_id IS NOT NULL
`);

const stmtUpdateEmailRichContent = authDb.prepare(`
  UPDATE analyzed_emails
  SET body_html = ?, to_header = ?, attachments_json = ?
  WHERE id = ? AND user_id = ?
`);

const stmtUpsertAnalyzedEmail = authDb.prepare(`
  INSERT INTO analyzed_emails (
    id, user_id, gmail_message_id, thread_id, account_email, source,
    sender, to_header, subject, snippet, body, body_html, attachments_json, received_at, read,
    category_key, confidence, needs_review, priority, importance_score, importance_tier,
    is_important, importance_reason, urgent_signals_json, deadline,
    verdict, trust_score, spam_signals_json,
    estimated_minutes, estimated_duration, summary, recommended_action,
    analysis_engine, analyzed_at, created_at
  ) VALUES (
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?
  )
  ON CONFLICT(id) DO UPDATE SET
    sender = excluded.sender,
    to_header = COALESCE(excluded.to_header, analyzed_emails.to_header),
    subject = excluded.subject,
    snippet = excluded.snippet,
    body = excluded.body,
    body_html = COALESCE(excluded.body_html, analyzed_emails.body_html),
    attachments_json = CASE
      WHEN excluded.attachments_json IS NOT NULL AND excluded.attachments_json != '[]' THEN excluded.attachments_json
      ELSE analyzed_emails.attachments_json
    END,
    category_key = excluded.category_key,
    confidence = excluded.confidence,
    needs_review = excluded.needs_review,
    priority = excluded.priority,
    importance_score = excluded.importance_score,
    importance_tier = excluded.importance_tier,
    is_important = excluded.is_important,
    importance_reason = excluded.importance_reason,
    urgent_signals_json = excluded.urgent_signals_json,
    deadline = excluded.deadline,
    verdict = excluded.verdict,
    trust_score = excluded.trust_score,
    spam_signals_json = excluded.spam_signals_json,
    estimated_minutes = excluded.estimated_minutes,
    estimated_duration = excluded.estimated_duration,
    summary = excluded.summary,
    recommended_action = excluded.recommended_action,
    analysis_engine = excluded.analysis_engine,
    analyzed_at = excluded.analyzed_at
  WHERE analyzed_emails.user_id = excluded.user_id
`);

const stmtDeleteEmailForUser = authDb.prepare(
  'DELETE FROM analyzed_emails WHERE id = ? AND user_id = ?',
);

const stmtDeleteSpamForUser = authDb.prepare(
  "DELETE FROM analyzed_emails WHERE user_id = ? AND (category_key = 'spam' OR verdict = 'fake_spam')",
);

const stmtPatchEmailForUser = authDb.prepare(`
  UPDATE analyzed_emails
  SET
    read = ?,
    is_important = ?,
    category_key = ?,
    priority = ?,
    importance_tier = ?,
    importance_score = ?,
    importance_reason = ?,
    verdict = ?,
    trust_score = ?,
    spam_signals_json = ?,
    recommended_action = ?,
    needs_review = ?
  WHERE id = ? AND user_id = ?
`);

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function mapLegacyCategoryKey(raw: string): EmailCategoryKey {
  const k = raw.toLowerCase().trim();
  if (ALLOWED_EMAIL_CATEGORIES.has(k)) return k as EmailCategoryKey;
  if (k === 'utility_bills' || k === 'bills' || k === 'billing' || k === 'bank') return 'finance';
  if (k === 'client_threads' || k === 'clients' || k === 'job') return 'work';
  if (k === 'newsletters' || k === 'marketing' || k === 'promo') return 'promotions';
  if (k === 'spam_fake' || k === 'fake' || k === 'junk' || k === 'phishing') return 'spam';
  if (k === 'school' || k === 'university' || k === 'study' || k === 'learning') return 'education';
  return 'personal';
}

function categoryIdForKey(key: EmailCategoryKey): string {
  return `cat-${key}`;
}

function mapDbEmail(row: DbEmailRow) {
  const catKey = mapLegacyCategoryKey(row.category_key);
  const priority: EmailPriorityLevel = ALLOWED_PRIORITIES.has(row.priority)
    ? (row.priority as EmailPriorityLevel)
    : row.importance_score >= 65
      ? 'High'
      : row.importance_score >= 38
        ? 'Medium'
        : 'Low';
  return {
    id: row.id,
    userId: row.user_id,
    gmailMessageId: row.gmail_message_id,
    threadId: row.thread_id,
    accountEmail: row.account_email,
    source: row.source,
    categoryId: categoryIdForKey(catKey),
    categoryKey: catKey,
    sender: row.sender,
    toHeader: row.to_header || null,
    subject: row.subject,
    snippet: row.snippet,
    body: row.body,
    bodyHtml: row.body_html || null,
    attachments: safeJsonArray(row.attachments_json || '[]'),
    receivedAt: row.received_at,
    read: Boolean(row.read),
    confidence: row.confidence,
    needsReview: Boolean(row.needs_review),
    priority,
    isImportant: Boolean(row.is_important),
    importanceScore: row.importance_score,
    importanceTier: row.importance_tier as 'critical' | 'high' | 'medium' | 'low',
    importanceReason: row.importance_reason || undefined,
    urgentSignals: safeJsonArray(row.urgent_signals_json),
    deadline: row.deadline || null,
    verdict: (ALLOWED_VERDICTS.has(row.verdict) ? row.verdict : 'authentic') as
      | 'authentic'
      | 'suspicious'
      | 'fake_spam',
    trustScore: row.trust_score,
    spamSignals: safeJsonArray(row.spam_signals_json),
    estimatedMinutes: row.estimated_minutes,
    estimatedDuration: row.estimated_duration,
    summary: row.summary || row.snippet,
    recommendedAction: row.recommended_action || undefined,
    analysisEngine: row.analysis_engine === 'local-rules' ? 'local-rules' : 'gemini',
    analyzedAt: row.analyzed_at,
  };
}

interface RawEmailInput {
  id: string;
  sender: string;
  toHeader?: string | null;
  subject: string;
  body: string;
  bodyHtml?: string | null;
  attachments?: string[];
  receivedAt?: string;
  gmailMessageId?: string | null;
  threadId?: string | null;
  accountEmail?: string | null;
  source?: 'gmail' | 'manual';
  labels?: string[];
  read?: boolean;
}

interface NormalizedEmailAnalysis {
  id: string;
  categoryKey: EmailCategoryKey;
  confidence: number;
  needsReview: boolean;
  verdict: 'authentic' | 'suspicious' | 'fake_spam';
  trustScore: number;
  spamSignals: string[];
  isImportant: boolean;
  priority: EmailPriorityLevel;
  importanceScore: number;
  importanceTier: 'critical' | 'high' | 'medium' | 'low';
  importanceReason: string;
  urgentSignals: string[];
  estimatedMinutes: number;
  estimatedDuration: string;
  deadline: string;
  summary: string;
  recommendedAction: string;
  engine: 'gemini';
}

function formatMins(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs}h ${rem}m`;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeEmailAnalysis(
  raw: Record<string, unknown>,
  fallbackId: string,
): NormalizedEmailAnalysis {
  const verdictRaw = typeof raw.verdict === 'string' ? raw.verdict.toLowerCase().trim() : 'authentic';
  let verdict = (ALLOWED_VERDICTS.has(verdictRaw) ? verdictRaw : 'authentic') as
    | 'authentic'
    | 'suspicious'
    | 'fake_spam';

  let categoryKey = mapLegacyCategoryKey(
    typeof raw.categoryKey === 'string' ? raw.categoryKey : 'personal',
  );

  let trustScore = Math.round(clampNum(raw.trustScore, 0, 100, verdict === 'fake_spam' ? 12 : 88));
  let importanceScore = Math.round(clampNum(raw.importanceScore, 0, 100, 40));

  const priorityRaw = typeof raw.priority === 'string' ? raw.priority.trim().toLowerCase() : '';
  let priority: EmailPriorityLevel =
    priorityRaw === 'high'
      ? 'High'
      : priorityRaw === 'medium'
        ? 'Medium'
        : priorityRaw === 'low'
          ? 'Low'
          : importanceScore >= 65
            ? 'High'
            : importanceScore >= 38
              ? 'Medium'
              : 'Low';

  let isImportant = typeof raw.isImportant === 'boolean' ? raw.isImportant : priority === 'High';
  let needsReview = Boolean(raw.needsReview);
  const estimatedMinutes = Math.round(clampNum(raw.estimatedMinutes, 1, 480, 5));
  const confidence = Number(clampNum(raw.confidence, 0, 1, 0.85).toFixed(2));
  const spamSignals = Array.isArray(raw.spamSignals)
    ? raw.spamSignals
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 160))
        .slice(0, 8)
    : [];
  let urgentSignals = Array.isArray(raw.urgentSignals)
    ? raw.urgentSignals
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 140))
        .slice(0, 6)
    : [];

  // Hard safety invariant: Spam/phishing emails stay in Spam with Low priority and are never Important
  if (verdict === 'fake_spam' || categoryKey === 'spam') {
    categoryKey = 'spam';
    verdict = 'fake_spam';
    isImportant = false;
    needsReview = false;
    priority = 'Low';
    importanceScore = Math.min(importanceScore, 15);
    trustScore = Math.min(trustScore, 35);
    urgentSignals = [];
  } else if (categoryKey === 'promotions' && importanceScore < 65) {
    isImportant = false;
    priority = 'Low';
  }

  const importanceTier: 'critical' | 'high' | 'medium' | 'low' =
    categoryKey === 'spam'
      ? 'low'
      : priority === 'High'
        ? importanceScore >= 85
          ? 'critical'
          : 'high'
        : priority === 'Medium'
          ? 'medium'
          : 'low';

  const importanceReason =
    typeof raw.importanceReason === 'string' && raw.importanceReason.trim()
      ? raw.importanceReason.trim().slice(0, 260)
      : categoryKey === 'spam'
        ? 'Flagged as spam or phishing — not marked important.'
        : priority === 'High'
          ? 'Requires timely review or action based on sender and content.'
          : priority === 'Medium'
            ? 'Useful update to review soon, without an urgent deadline.'
            : 'Routine or informational message with low urgency.';

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : fallbackId,
    categoryKey,
    confidence,
    needsReview,
    verdict,
    trustScore,
    spamSignals,
    isImportant,
    priority,
    importanceScore,
    importanceTier,
    importanceReason,
    urgentSignals,
    estimatedMinutes,
    estimatedDuration: formatMins(estimatedMinutes),
    deadline: typeof raw.deadline === 'string' ? raw.deadline.trim().slice(0, 120) : '',
    summary: typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 320) : '',
    recommendedAction:
      typeof raw.recommendedAction === 'string' ? raw.recommendedAction.trim().slice(0, 240) : '',
    engine: 'gemini',
  };
}

function persistAnalyzedEmail(
  userId: string,
  email: RawEmailInput,
  analysis: NormalizedEmailAnalysis,
) {
  const now = new Date().toISOString();
  const cleanBody = (email.body || email.subject).trim();
  const snippet =
    cleanBody.replace(/\s+/g, ' ').slice(0, 180) + (cleanBody.length > 180 ? '…' : '');
  const receivedAt = email.receivedAt && Number.isFinite(new Date(email.receivedAt).getTime())
    ? new Date(email.receivedAt).toISOString()
    : now;

  stmtUpsertAnalyzedEmail.run(
    email.id,
    userId,
    email.gmailMessageId ?? null,
    email.threadId ?? null,
    email.accountEmail ?? null,
    email.source ?? 'manual',
    email.sender,
    email.toHeader ?? null,
    email.subject,
    snippet,
    cleanBody,
    email.bodyHtml ?? null,
    JSON.stringify(Array.isArray(email.attachments) ? email.attachments.slice(0, 30) : []),
    receivedAt,
    email.read ? 1 : 0,
    analysis.categoryKey,
    analysis.confidence,
    analysis.needsReview ? 1 : 0,
    analysis.priority,
    analysis.importanceScore,
    analysis.importanceTier,
    analysis.isImportant ? 1 : 0,
    analysis.importanceReason,
    JSON.stringify(analysis.urgentSignals),
    analysis.deadline || null,
    analysis.verdict,
    analysis.trustScore,
    JSON.stringify(analysis.spamSignals),
    analysis.estimatedMinutes,
    analysis.estimatedDuration,
    analysis.summary || snippet,
    analysis.recommendedAction,
    analysis.engine,
    now,
    now,
  );
  const row = stmtFindEmailByIdForUser.get(email.id, userId) as unknown as DbEmailRow | undefined;
  return row ? mapDbEmail(row) : null;
}

const EMAIL_ANALYSIS_SYSTEM_INSTRUCTION = `You are Day-to-Dech's AI Email Intelligence & Security Engine.
Analyze EVERY email in FULL — sender address & domain, subject, complete body content, and overall context (plus any Gmail labels provided).
Perform these exact steps for each email:

1. Category Detection — choose categoryKey strictly from these 6 categories:
   - "work": Jobs, colleagues, managers, clients, projects, interviews, meetings, deliverables, business ops.
   - "personal": Friends, family, healthcare/clinic updates, travel bookings, personal account security/login alerts, everyday life.
   - "education": Schools, universities, professors, courses, exams, assignments, grades, scholarships, learning platforms.
   - "finance": Bills, invoices, banking alerts, payments, receipts, taxes, payroll, investments, credit cards, insurance.
   - "promotions": Newsletters, store sales, discounts, coupons, marketing campaigns, product digests, offers.
   - "spam": Phishing, scams, fake urgency, lookalike sender domains, lottery/prize bait, OTP/password theft, unsolicited junk.

2. Priority & Importance Detection:
   - Assign priority strictly from: "High", "Medium", or "Low".
   - Assign importanceScore integer from 0 to 100 ("High" = 65-100, "Medium" = 38-64, "Low" = 0-37).
   - Detect urgent requests, deadlines, bills due, exam dates, interviews, security alerts, and important updates; list them in urgentSignals (empty array if none).
   - Set isImportant = true when the email is authentic/suspicious AND warrants the user's attention (typically High priority or critical deadline/update).
   - If verdict is "fake_spam" OR categoryKey is "spam": priority MUST be "Low", isImportant MUST be false, and urgentSignals MUST be [].

3. Importance Explanation (MANDATORY):
   - In importanceReason, write 1 clear plain-language sentence explaining *why* the email is marked important (or why it is low priority / spam), referencing concrete sender/deadline/context signals from the email.

4. Authenticity & Spam Check:
   - verdict: "authentic", "suspicious", or "fake_spam".
   - trustScore: 0 (obvious scam/phishing) to 100 (verified legitimate).
   - spamSignals: list concrete red flags if suspicious or fake_spam (empty array if authentic).

5. Summary, Deadline & Action:
   - deadline: exact deadline phrase if present (empty string if none).
   - estimatedMinutes: realistic integer >= 1 to read and complete the needed action.
   - summary: concise 1-2 sentence summary of the email.
   - recommendedAction: one clear next step for the user.`;

const EMAIL_ANALYSIS_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    id: {type: 'string'},
    categoryKey: {
      type: 'string',
      enum: ['work', 'personal', 'education', 'finance', 'promotions', 'spam'],
    },
    confidence: {type: 'number'},
    needsReview: {type: 'boolean'},
    verdict: {type: 'string', enum: ['authentic', 'suspicious', 'fake_spam']},
    trustScore: {type: 'number'},
    spamSignals: {type: 'array', items: {type: 'string'}},
    isImportant: {type: 'boolean'},
    priority: {type: 'string', enum: ['High', 'Medium', 'Low']},
    importanceScore: {type: 'number'},
    importanceReason: {type: 'string'},
    urgentSignals: {type: 'array', items: {type: 'string'}},
    estimatedMinutes: {type: 'integer'},
    deadline: {type: 'string'},
    summary: {type: 'string'},
    recommendedAction: {type: 'string'},
  },
  required: [
    'id',
    'categoryKey',
    'confidence',
    'needsReview',
    'verdict',
    'trustScore',
    'spamSignals',
    'isImportant',
    'priority',
    'importanceScore',
    'importanceReason',
    'urgentSignals',
    'estimatedMinutes',
    'deadline',
    'summary',
    'recommendedAction',
  ],
};

function sanitizeRawEmail(input: unknown, idx: number): RawEmailInput | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  const subject = typeof obj.subject === 'string' ? obj.subject.trim().slice(0, 500) : '';
  const body = typeof obj.body === 'string' ? obj.body.trim().slice(0, 20000) : '';
  const sender = typeof obj.sender === 'string' ? obj.sender.trim().slice(0, 240) : 'unknown@sender';
  const id =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim().slice(0, 120)
      : `mail_${crypto.randomBytes(6).toString('hex')}_${idx}`;
  if (!subject && !body) return null;
  return {
    id,
    sender,
    subject: subject || '(No subject)',
    body,
    receivedAt: typeof obj.receivedAt === 'string' ? obj.receivedAt : new Date().toISOString(),
    source: obj.source === 'gmail' ? 'gmail' : 'manual',
    gmailMessageId: typeof obj.gmailMessageId === 'string' ? obj.gmailMessageId : null,
    threadId: typeof obj.threadId === 'string' ? obj.threadId : null,
    accountEmail: typeof obj.accountEmail === 'string' ? obj.accountEmail : null,
    read: Boolean(obj.read),
  };
}

// ---- Email Processing Module (Gmail API fetch + MIME decoding + HTML stripping) ----
interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailMessagePart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {data?: string; size?: number; attachmentId?: string};
  parts?: GmailMessagePart[];
}

interface GmailMessagePayload {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
}

function decodeBase64Url(data?: string): string {
  if (!data) return '';
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

function stripEmailHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/**
 * Sanitize untrusted email HTML while preserving full visual appearance:
 * layouts, tables, styles, colors, links, Unicode emojis/characters, and images.
 * Strips scripts, active embeds, event handlers, and dangerous URL schemes.
 */
function sanitizeEmailHtml(rawHtml: string): string {
  let html = rawHtml
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/<iframe\b[^>]*\/?>/gi, '')
    .replace(/<object\b[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/<applet\b[\s\S]*?<\/applet>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<link\b[^>]*>/gi, '');

  // Strip inline JS event handlers (onclick, onerror, onload, etc.)
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize dangerous javascript:/vbscript:/data:text/html URLs while keeping https/http/mailto/tel/data:image
  html = html.replace(
    /\b(href|src|action|background)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (_m, attr: string, _full: string, dq?: string, sq?: string, bare?: string) => {
      const val = (dq ?? sq ?? bare ?? '').trim();
      const lower = val.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (
        lower.startsWith('javascript:') ||
        lower.startsWith('vbscript:') ||
        (lower.startsWith('data:') && !lower.startsWith('data:image/'))
      ) {
        return `${attr}="#"`;
      }
      return `${attr}="${val.replace(/"/g, '&quot;')}"`;
    },
  );

  return html.trim().slice(0, 250000);
}

function extractHeaderValue(headers: GmailHeader[] | undefined, name: string): string {
  if (!Array.isArray(headers)) return '';
  const target = name.toLowerCase();
  return headers.find((h) => h.name?.toLowerCase() === target)?.value?.trim() || '';
}

interface ExtractedGmailContent {
  text: string;
  html: string | null;
  attachments: string[];
}

async function extractGmailMessageContent(
  part: GmailMessagePart | undefined,
  messageId?: string,
  gmailToken?: string,
): Promise<ExtractedGmailContent> {
  if (!part) return {text: '', html: null, attachments: []};
  const plainChunks: string[] = [];
  const htmlChunks: string[] = [];
  const cidMap = new Map<string, string>();
  const cidFetchQueue: Array<{cid: string; mime: string; attachmentId: string}> = [];
  const attachments: string[] = [];

  const walk = (node: GmailMessagePart) => {
    const mime = (node.mimeType || '').toLowerCase();
    const contentId = extractHeaderValue(node.headers, 'Content-ID').replace(/^<|>$/g, '').trim();
    const disposition = extractHeaderValue(node.headers, 'Content-Disposition').toLowerCase();
    const isInlineImage = mime.startsWith('image/') && Boolean(contentId);

    if (isInlineImage) {
      if (node.body?.data && node.body.data.length <= 280000) {
        const b64 = node.body.data.replace(/-/g, '+').replace(/_/g, '/');
        cidMap.set(contentId.toLowerCase(), `data:${mime};base64,${b64}`);
      } else if (
        node.body?.attachmentId &&
        messageId &&
        gmailToken &&
        cidFetchQueue.length < 8 &&
        (node.body.size ?? 0) <= 220000
      ) {
        cidFetchQueue.push({cid: contentId.toLowerCase(), mime, attachmentId: node.body.attachmentId});
      }
    } else if (node.filename && node.filename.trim() && !disposition.startsWith('inline')) {
      attachments.push(node.filename.trim().slice(0, 120));
    }

    if (mime === 'text/plain' && node.body?.data && !node.filename) {
      plainChunks.push(decodeBase64Url(node.body.data));
    } else if (mime === 'text/html' && node.body?.data && !node.filename) {
      htmlChunks.push(decodeBase64Url(node.body.data));
    }

    if (Array.isArray(node.parts)) {
      for (const child of node.parts) walk(child);
    }
  };
  walk(part);

  // Fetch small inline CID images (logos/embedded photos) in parallel when Gmail stores them by attachmentId
  if (cidFetchQueue.length > 0 && messageId && gmailToken) {
    await Promise.all(
      cidFetchQueue.map(async (item) => {
        try {
          const attRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(item.attachmentId)}`,
            {
              headers: {Authorization: `Bearer ${gmailToken}`},
              signal: AbortSignal.timeout(5000),
            },
          );
          if (!attRes.ok) return;
          const attJson = (await attRes.json()) as {data?: string};
          if (attJson.data && attJson.data.length <= 320000) {
            const b64 = attJson.data.replace(/-/g, '+').replace(/_/g, '/');
            cidMap.set(item.cid, `data:${item.mime};base64,${b64}`);
          }
        } catch {
          // Leave image skipped if inline fetch times out
        }
      }),
    );
  }

  let html: string | null = null;
  if (htmlChunks.length > 0) {
    let combinedHtml = htmlChunks.join('\n');
    if (cidMap.size > 0) {
      combinedHtml = combinedHtml.replace(/cid:([^\s"'<>)]+)/gi, (orig, rawCid: string) => {
        const key = rawCid.replace(/^<|>$/g, '').trim().toLowerCase();
        return cidMap.get(key) ?? orig;
      });
    }
    html = sanitizeEmailHtml(combinedHtml);
  }

  const text =
    plainChunks.length > 0
      ? plainChunks.join('\n').trim().slice(0, 14000)
      : htmlChunks.length > 0
        ? stripEmailHtml(htmlChunks.join('\n')).slice(0, 14000)
        : '';

  return {text, html, attachments: Array.from(new Set(attachments))};
}

function parseGmailApiError(status: number, bodyText: string): {status: number; code: string; message: string} {
  let apiMessage = '';
  let apiReason = '';
  let apiStatus = '';
  let consumer = '';
  let activationUrl = '';
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: {
        message?: string;
        status?: string;
        errors?: Array<{reason?: string; message?: string}>;
        details?: Array<{
          reason?: string;
          metadata?: {consumer?: string; activationUrl?: string; service?: string};
        }>;
      };
    };
    apiMessage = String(parsed.error?.message || '');
    apiStatus = String(parsed.error?.status || '');
    apiReason = String(
      parsed.error?.errors?.[0]?.reason ||
        parsed.error?.details?.[0]?.reason ||
        '',
    );
    for (const d of parsed.error?.details ?? []) {
      if (!consumer && d?.metadata?.consumer) consumer = String(d.metadata.consumer);
      if (!activationUrl && d?.metadata?.activationUrl) activationUrl = String(d.metadata.activationUrl);
    }
  } catch {
    apiMessage = bodyText.slice(0, 240);
  }

  const combined = `${apiStatus} ${apiReason} ${apiMessage} ${bodyText}`.toLowerCase();
  console.warn('[gmail-api] HTTP', status, apiStatus || apiReason || 'error', consumer, apiMessage.slice(0, 240));

  if (status === 401) {
    return {
      status: 401,
      code: 'GMAIL_AUTH_REQUIRED',
      message: 'Gmail access session expired. Please reconnect your Gmail account.',
    };
  }
  if (status === 403) {
    if (
      combined.includes('service_disabled') ||
      combined.includes('accessnotconfigured') ||
      combined.includes('gmail api has not been used') ||
      combined.includes('gmail api is disabled')
    ) {
      const projectMatch = consumer.match(/projects\/([a-zA-Z0-9-]+)/) || apiMessage.match(/project\s+([a-zA-Z0-9-]+)/i);
      const reportedProject = projectMatch?.[1] || 'the OAuth client project';
      const detail = apiMessage ? ` Google reported: "${apiMessage.slice(0, 220)}"` : '';
      const urlNote = activationUrl ? ` Direct link: ${activationUrl}` : '';
      return {
        status: 403,
        code: 'GMAIL_API_DISABLED',
        message: `Gmail API is reported disabled for project ${reportedProject}.${detail}${urlNote} Double-check the project switcher in Google Cloud Console matches project ${reportedProject}, then click Reconnect Gmail after waiting 2–3 minutes.`,
      };
    }
    if (
      combined.includes('insufficient') ||
      combined.includes('scope') ||
      combined.includes('access_token_scope_insufficient')
    ) {
      return {
        status: 403,
        code: 'GMAIL_SCOPE_REQUIRED',
        message:
          'Gmail read permission was not granted. Click Reconnect Gmail and make sure to check the box allowing Day-to-Dech to view your email messages.',
      };
    }
    if (
      combined.includes('ratelimitexceeded') ||
      combined.includes('userratelimitexceeded') ||
      combined.includes('quotaexceeded')
    ) {
      return {
        status: 429,
        code: 'GMAIL_RATE_LIMIT',
        message: 'Gmail API quota or rate limit reached. Please wait a minute and try syncing again.',
      };
    }
    if (
      combined.includes('domainnotallowed') ||
      combined.includes('admin_policy') ||
      combined.includes('failedprecondition') ||
      combined.includes('mail service not enabled')
    ) {
      return {
        status: 403,
        code: 'GMAIL_ACCOUNT_POLICY',
        message:
          'This Google account does not allow third-party Gmail access (often a Workspace/school policy or Gmail service disabled). Try a personal @gmail.com account or paste emails directly.',
      };
    }
    const detail = apiMessage ? ` (${apiMessage.slice(0, 140)})` : '';
    return {
      status: 403,
      code: 'GMAIL_FORBIDDEN',
      message: `Gmail API access was denied for this account${detail}. Make sure Gmail API is enabled in Google Cloud Console and the Gmail read permission checkbox is checked.`,
    };
  }
  if (status === 429) {
    return {
      status: 429,
      code: 'GMAIL_RATE_LIMIT',
      message: 'Gmail rate limit reached. Please try syncing again in a moment.',
    };
  }
  return {
    status: 502,
    code: 'GMAIL_UPSTREAM_ERROR',
    message: 'Could not read messages from Gmail right now. Please try again.',
  };
}

async function runAiClassificationBatch(emails: RawEmailInput[]): Promise<NormalizedEmailAnalysis[]> {
  if (!aiClient) {
    throw new Error('AI_NOT_CONFIGURED');
  }
  const formatted = emails
    .map(
      (e, i) =>
        `--- EMAIL ${i + 1} ---\nID: ${e.id}\nSender: ${e.sender}\nSubject: ${e.subject}\n${
          e.labels && e.labels.length > 0 ? `Gmail Labels: ${e.labels.join(', ')}\n` : ''
        }Full Body:\n${(e.body || '(Empty body)').slice(0, 6000)}`,
    )
    .join('\n\n');

  const interaction = await aiClient.interactions.create({
    model: 'gemini-helium',
    system_instruction: EMAIL_ANALYSIS_SYSTEM_INSTRUCTION,
    input: `Analyze ALL ${emails.length} emails below in FULL (sender, subject, content, and context). Classify strictly into Work, Personal, Education, Finance, Promotions, or Spam, detect High/Medium/Low priority, and explain why each is marked important. Return a JSON array with exactly ${emails.length} objects preserving each exact ID:\n\n${formatted}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: EMAIL_ANALYSIS_ITEM_SCHEMA,
      },
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI_EMPTY_RESPONSE');
  }
  const parsed = JSON.parse(text) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('AI_INVALID_JSON');
  }
  const byId = new Map<string, NormalizedEmailAnalysis>();
  parsed.forEach((row, idx) => {
    if (row && typeof row === 'object') {
      const norm = normalizeEmailAnalysis(row as Record<string, unknown>, emails[idx]?.id ?? `mail_${idx}`);
      byId.set(norm.id, norm);
    }
  });
  return emails.map((e, idx) => {
    const matched = byId.get(e.id);
    if (matched) return matched;
    const positional = parsed[idx];
    if (positional && typeof positional === 'object') {
      return normalizeEmailAnalysis(positional as Record<string, unknown>, e.id);
    }
    throw new Error('AI_INCOMPLETE_BATCH');
  });
}

function handleAiError(err: unknown, res: Response): void {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'AI_NOT_CONFIGURED') {
    res.status(503).json({error: 'AI classification engine is not configured on the server.'});
    return;
  }
  const statusMatch = msg.match(/\b(400|403|429)\b/);
  if (statusMatch) {
    const code = Number(statusMatch[1]);
    res.status(code).json({
      error:
        code === 429
          ? 'AI classification rate limit reached. Please retry in a moment.'
          : 'AI classification request was rejected. Please check API access and try again.',
    });
    return;
  }
  res.status(502).json({error: 'AI Email Classification Engine failed. Please try again.'});
}

// List analyzed emails persisted in SQLite for the authenticated user
app.get('/v1/emails', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const categoryFilter = typeof req.query.category === 'string' ? req.query.category.toLowerCase().trim() : '';
  const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
  const senderFilter = typeof req.query.sender === 'string' ? req.query.sender.toLowerCase().trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.toLowerCase().trim() : '';

  const rows = stmtListUserEmails.all(auth.sub) as unknown as DbEmailRow[];
  let emails = rows.map(mapDbEmail);
  if (categoryFilter && categoryFilter !== 'all') {
    emails = emails.filter((e) => e.categoryKey === categoryFilter);
  }
  if (priorityFilter && priorityFilter !== 'all') {
    emails = emails.filter((e) => e.priority.toLowerCase() === priorityFilter.toLowerCase());
  }
  if (senderFilter) {
    emails = emails.filter((e) => e.sender.toLowerCase().includes(senderFilter));
  }
  if (q) {
    emails = emails.filter(
      (e) =>
        e.subject.toLowerCase().includes(q) ||
        e.sender.toLowerCase().includes(q) ||
        e.body.toLowerCase().includes(q) ||
        (e.importanceReason ?? '').toLowerCase().includes(q) ||
        (e.summary ?? '').toLowerCase().includes(q),
    );
  }
  res.json({emails});
});

// On-demand rich HTML + inline images fetch for previously synced Gmail emails
app.post('/v1/emails/:id/fetch-html', async (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const emailId = String(req.params.id || '').trim();
  const row = stmtFindEmailByIdForUser.get(emailId, auth.sub) as unknown as DbEmailRow | undefined;
  if (!row) {
    res.status(404).json({error: 'Email not found.'});
    return;
  }
  if (row.body_html) {
    res.json({email: mapDbEmail(row)});
    return;
  }
  if (!row.gmail_message_id) {
    res.status(400).json({error: 'This email does not have a linked Gmail message.'});
    return;
  }
  const gmailToken =
    typeof req.headers['x-gmail-access-token'] === 'string'
      ? req.headers['x-gmail-access-token'].trim()
      : '';
  if (!gmailToken) {
    res.status(401).json({
      code: 'GMAIL_AUTH_REQUIRED',
      error: 'Connect Gmail to load the original layout and images.',
    });
    return;
  }
  try {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(row.gmail_message_id)}?format=full`,
      {
        headers: {Authorization: `Bearer ${gmailToken}`},
        signal: AbortSignal.timeout(9000),
      },
    );
    if (!msgRes.ok) {
      const errBody = await msgRes.text();
      const mapped = parseGmailApiError(msgRes.status, errBody);
      res.status(mapped.status).json({code: mapped.code, error: mapped.message});
      return;
    }
    const msg = (await msgRes.json()) as GmailMessagePayload;
    const toHeader = extractHeaderValue(msg.payload?.headers, 'To') || row.to_header || null;
    const extracted = await extractGmailMessageContent(msg.payload, row.gmail_message_id, gmailToken);
    stmtUpdateEmailRichContent.run(
      extracted.html ?? '',
      toHeader,
      JSON.stringify(extracted.attachments),
      row.id,
      auth.sub,
    );
    const updated = stmtFindEmailByIdForUser.get(row.id, auth.sub) as unknown as DbEmailRow;
    res.json({email: mapDbEmail(updated)});
  } catch (err) {
    console.error('[gmail-html-fetch] error:', err instanceof Error ? err.message : err);
    res.status(502).json({error: 'Could not load original email formatting right now.'});
  }
});

// Full pipeline: Gmail API -> Backend -> Email Processing Module -> AI Engine -> SQLite DB
app.post('/v1/emails/sync-gmail', async (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Please sign in to sync your Gmail account.'});
    return;
  }
  if (!checkRateLimit(`gmail_sync:${auth.sub}`, 12, 60_000)) {
    res.status(429).json({error: 'Gmail sync rate limit reached. Please wait a moment.'});
    return;
  }

  const gmailToken =
    typeof req.headers['x-gmail-access-token'] === 'string'
      ? req.headers['x-gmail-access-token'].trim()
      : '';
  if (!gmailToken) {
    res.status(401).json({
      code: 'GMAIL_AUTH_REQUIRED',
      error: 'Connect your Gmail account first to sync emails.',
    });
    return;
  }

  const maxResults = Math.max(1, Math.min(25, Number(req.body?.maxResults) || 15));
  const rescan = Boolean(req.body?.rescan);

  try {
    // 1. Verify Gmail profile & email address
    const profileRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: {Authorization: `Bearer ${gmailToken}`},
      signal: AbortSignal.timeout(8000),
    });
    if (!profileRes.ok) {
      const errBody = await profileRes.text();
      const mapped = parseGmailApiError(profileRes.status, errBody);
      res.status(mapped.status).json({code: mapped.code, error: mapped.message});
      return;
    }
    const profile = (await profileRes.json()) as {emailAddress?: string};
    const accountEmail = profile.emailAddress || auth.user.email || 'gmail';

    // 2. Fetch recent message IDs (includes INBOX & SPAM so AI can showcase Spam separately)
    const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&includeSpamTrash=false&labelIds=INBOX`;
    const listRes = await fetch(listUrl, {
      headers: {Authorization: `Bearer ${gmailToken}`},
      signal: AbortSignal.timeout(10000),
    });
    if (!listRes.ok) {
      const errBody = await listRes.text();
      const mapped = parseGmailApiError(listRes.status, errBody);
      res.status(mapped.status).json({code: mapped.code, error: mapped.message});
      return;
    }
    const listData = (await listRes.json()) as {messages?: Array<{id: string; threadId?: string}>};
    const messageRefs = Array.isArray(listData.messages) ? listData.messages : [];

    // Check which Gmail message IDs are already persisted in SQLite (and whether they have rich HTML)
    const existingRows = stmtFindGmailIdsForUser.all(auth.sub) as unknown as Array<{
      gmail_message_id: string;
      has_html: number;
    }>;
    const existingIds = new Set(existingRows.map((r) => r.gmail_message_id));
    const missingHtmlIds = new Set(existingRows.filter((r) => !r.has_html).map((r) => r.gmail_message_id));
    const toFetch = rescan
      ? messageRefs
      : messageRefs.filter((m) => !existingIds.has(m.id));
    const toBackfillHtml = rescan
      ? []
      : messageRefs.filter((m) => existingIds.has(m.id) && missingHtmlIds.has(m.id)).slice(0, 15);

    // Backfill rich HTML/images/attachments for already-analyzed Gmail messages without re-running AI
    if (toBackfillHtml.length > 0) {
      for (let i = 0; i < toBackfillHtml.length; i += 5) {
        const batch = toBackfillHtml.slice(i, i + 5);
        await Promise.all(
          batch.map(async (ref) => {
            try {
              const msgRes = await fetch(
                `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
                {
                  headers: {Authorization: `Bearer ${gmailToken}`},
                  signal: AbortSignal.timeout(9000),
                },
              );
              if (!msgRes.ok) return;
              const msg = (await msgRes.json()) as GmailMessagePayload;
              const toHeader = extractHeaderValue(msg.payload?.headers, 'To') || null;
              const extracted = await extractGmailMessageContent(msg.payload, ref.id, gmailToken);
              const stableDbId = `gm_${crypto
                .createHash('sha256')
                .update(`${auth.sub}:${ref.id}`)
                .digest('hex')
                .slice(0, 20)}`;
              stmtUpdateEmailRichContent.run(
                extracted.html ?? '',
                toHeader,
                JSON.stringify(extracted.attachments),
                stableDbId,
                auth.sub,
              );
            } catch {
              // Skip individual backfill failures
            }
          }),
        );
      }
    }

    // 3. Email Processing Module: fetch & decode full MIME payloads (text + rich HTML + inline images)
    const processed: RawEmailInput[] = [];
    for (let i = 0; i < toFetch.length; i += 5) {
      const batch = toFetch.slice(i, i + 5);
      const fetched = await Promise.all(
        batch.map(async (ref): Promise<RawEmailInput | null> => {
          try {
            const msgRes = await fetch(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(ref.id)}?format=full`,
              {
                headers: {Authorization: `Bearer ${gmailToken}`},
                signal: AbortSignal.timeout(9000),
              },
            );
            if (!msgRes.ok) return null;
            const msg = (await msgRes.json()) as GmailMessagePayload;
            const headers = msg.payload?.headers;
            const fromHeader = extractHeaderValue(headers, 'From') || 'unknown@sender';
            const toHeader = extractHeaderValue(headers, 'To') || null;
            const subjectHeader = extractHeaderValue(headers, 'Subject') || '(No subject)';
            const dateHeader = extractHeaderValue(headers, 'Date');
            const internalMs = msg.internalDate ? Number(msg.internalDate) : NaN;
            const receivedAt = Number.isFinite(internalMs)
              ? new Date(internalMs).toISOString()
              : dateHeader && Number.isFinite(new Date(dateHeader).getTime())
                ? new Date(dateHeader).toISOString()
                : new Date().toISOString();
            const extracted = await extractGmailMessageContent(msg.payload, ref.id, gmailToken);
            const fallbackSnippet = msg.snippet ? decodeHtmlEntities(msg.snippet).trim() : '';
            const body = extracted.text || fallbackSnippet || subjectHeader;
            const labels = Array.isArray(msg.labelIds) ? msg.labelIds : [];
            const isUnread = labels.includes('UNREAD');
            const stableDbId = `gm_${crypto
              .createHash('sha256')
              .update(`${auth.sub}:${ref.id}`)
              .digest('hex')
              .slice(0, 20)}`;

            return {
              id: stableDbId,
              gmailMessageId: ref.id,
              threadId: msg.threadId ?? ref.threadId ?? null,
              accountEmail,
              source: 'gmail',
              sender: fromHeader.slice(0, 240),
              toHeader: toHeader ? toHeader.slice(0, 240) : null,
              subject: subjectHeader.slice(0, 500),
              body,
              bodyHtml: extracted.html,
              attachments: extracted.attachments,
              receivedAt,
              labels,
              read: !isUnread,
            };
          } catch {
            return null;
          }
        }),
      );
      for (const item of fetched) {
        if (item) processed.push(item);
      }
    }

    // 4. AI Classification Engine -> 5. Persist in SQLite DB
    let newlyAnalyzed = 0;
    if (processed.length > 0) {
      for (let i = 0; i < processed.length; i += 10) {
        const chunk = processed.slice(i, i + 10);
        const analyses = await runAiClassificationBatch(chunk);
        for (let j = 0; j < chunk.length; j += 1) {
          persistAnalyzedEmail(auth.sub, chunk[j], analyses[j]);
          newlyAnalyzed += 1;
        }
      }
    }

    const allRows = stmtListUserEmails.all(auth.sub) as unknown as DbEmailRow[];
    const allEmails = allRows.map(mapDbEmail);
    res.json({
      ok: true,
      accountEmail,
      fetchedFromGmail: messageRefs.length,
      newlyAnalyzed,
      skippedExisting: Math.max(0, messageRefs.length - toFetch.length),
      emails: allEmails,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleAiError(err, res);
  }
});

// Single-email AI analysis -> SQLite persistence
app.post('/v1/emails/analyze', async (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (!checkRateLimit(`email_analyze:${auth.sub}`, 40, 60_000)) {
    res.status(429).json({error: 'Rate limit reached. Please wait a moment.'});
    return;
  }
  const email = sanitizeRawEmail(req.body, 0);
  if (!email) {
    res.status(400).json({error: 'Provide email subject or full body text to analyze.'});
    return;
  }
  if (!aiClient) {
    res.status(503).json({error: 'AI classification engine is not configured on the server.'});
    return;
  }
  try {
    const existing = stmtFindEmailByIdForUser.get(email.id, auth.sub) as unknown as DbEmailRow | undefined;
    const enriched: RawEmailInput = existing
      ? {
          ...email,
          gmailMessageId: existing.gmail_message_id,
          threadId: existing.thread_id,
          accountEmail: existing.account_email,
          source: existing.source,
          receivedAt: existing.received_at,
          read: Boolean(existing.read),
        }
      : email;

    const interaction = await aiClient.interactions.create({
      model: 'gemini-helium',
      system_instruction: EMAIL_ANALYSIS_SYSTEM_INSTRUCTION,
      input: `Analyze this complete email thoroughly:\nID: ${enriched.id}\nSender: ${enriched.sender}\nSubject: ${enriched.subject}\nFull Body:\n${enriched.body || '(Empty body)'}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: EMAIL_ANALYSIS_ITEM_SCHEMA,
      },
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({error: 'AI engine returned an empty analysis response.'});
      return;
    }
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const analysis = normalizeEmailAnalysis(parsed, enriched.id);
    const saved = persistAnalyzedEmail(auth.sub, enriched, analysis);
    res.json({analysis, email: saved, engine: 'gemini'});
  } catch (err) {
    handleAiError(err, res);
  }
});

// Batch email AI analysis -> SQLite persistence
app.post('/v1/emails/analyze-batch', async (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  if (!checkRateLimit(`email_batch:${auth.sub}`, 12, 60_000)) {
    res.status(429).json({error: 'Batch analysis rate limit reached. Please wait a moment.'});
    return;
  }
  const rawList = Array.isArray(req.body?.emails) ? req.body.emails : [];
  const emails = rawList
    .slice(0, 25)
    .map((item: unknown, idx: number) => sanitizeRawEmail(item, idx))
    .filter((item: RawEmailInput | null): item is RawEmailInput => item !== null);

  if (emails.length === 0) {
    res.status(400).json({error: 'Provide at least one email to analyze.'});
    return;
  }
  try {
    const results: NormalizedEmailAnalysis[] = [];
    const savedEmails: ReturnType<typeof mapDbEmail>[] = [];
    for (let i = 0; i < emails.length; i += 10) {
      const chunk = emails.slice(i, i + 10);
      const analyses = await runAiClassificationBatch(chunk);
      for (let j = 0; j < chunk.length; j += 1) {
        const existing = stmtFindEmailByIdForUser.get(chunk[j].id, auth.sub) as unknown as DbEmailRow | undefined;
        const enriched: RawEmailInput = existing
          ? {
              ...chunk[j],
              gmailMessageId: existing.gmail_message_id,
              threadId: existing.thread_id,
              accountEmail: existing.account_email,
              source: existing.source,
              receivedAt: existing.received_at,
              read: Boolean(existing.read),
            }
          : chunk[j];
        results.push(analyses[j]);
        const saved = persistAnalyzedEmail(auth.sub, enriched, analyses[j]);
        if (saved) savedEmails.push(saved);
      }
    }
    res.json({results, emails: savedEmails, engine: 'gemini'});
  } catch (err) {
    handleAiError(err, res);
  }
});

// Update email flags/status in SQLite
app.patch('/v1/emails/:id', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const id = String(req.params.id || '');
  const existing = stmtFindEmailByIdForUser.get(id, auth.sub) as unknown as DbEmailRow | undefined;
  if (!existing) {
    res.status(404).json({error: 'Email not found.'});
    return;
  }
  const read = typeof req.body?.read === 'boolean' ? req.body.read : Boolean(existing.read);
  let categoryKey =
    typeof req.body?.categoryKey === 'string'
      ? mapLegacyCategoryKey(req.body.categoryKey)
      : mapLegacyCategoryKey(existing.category_key);
  let verdict =
    typeof req.body?.verdict === 'string' && ALLOWED_VERDICTS.has(req.body.verdict)
      ? req.body.verdict
      : existing.verdict;
  let isImportant =
    typeof req.body?.isImportant === 'boolean' ? req.body.isImportant : Boolean(existing.is_important);
  let priority: EmailPriorityLevel =
    typeof req.body?.priority === 'string' && ALLOWED_PRIORITIES.has(req.body.priority)
      ? (req.body.priority as EmailPriorityLevel)
      : (existing.priority as EmailPriorityLevel);
  let importanceScore =
    typeof req.body?.importanceScore === 'number'
      ? Math.round(clampNum(req.body.importanceScore, 0, 100, existing.importance_score))
      : existing.importance_score;
  let trustScore =
    typeof req.body?.trustScore === 'number'
      ? Math.round(clampNum(req.body.trustScore, 0, 100, existing.trust_score))
      : existing.trust_score;
  let spamSignalsJson = existing.spam_signals_json;
  if (Array.isArray(req.body?.spamSignals)) {
    spamSignalsJson = JSON.stringify(
      req.body.spamSignals.filter((s: unknown): s is string => typeof s === 'string').slice(0, 8),
    );
  }
  if (categoryKey === 'spam' || verdict === 'fake_spam') {
    categoryKey = 'spam';
    verdict = 'fake_spam';
    isImportant = false;
    priority = 'Low';
    importanceScore = Math.min(importanceScore, 10);
    trustScore = Math.min(trustScore, 20);
  }
  const importanceTier =
    categoryKey === 'spam'
      ? 'low'
      : priority === 'High'
        ? importanceScore >= 85
          ? 'critical'
          : 'high'
        : priority === 'Medium'
          ? 'medium'
          : 'low';
  const importanceReason =
    typeof req.body?.importanceReason === 'string'
      ? req.body.importanceReason.slice(0, 260)
      : existing.importance_reason;
  const recommendedAction =
    typeof req.body?.recommendedAction === 'string'
      ? req.body.recommendedAction.slice(0, 240)
      : existing.recommended_action;
  const needsReview =
    typeof req.body?.needsReview === 'boolean' ? req.body.needsReview : Boolean(existing.needs_review);

  stmtPatchEmailForUser.run(
    read ? 1 : 0,
    isImportant ? 1 : 0,
    categoryKey,
    priority,
    importanceTier,
    importanceScore,
    importanceReason,
    verdict,
    trustScore,
    spamSignalsJson,
    recommendedAction,
    needsReview ? 1 : 0,
    id,
    auth.sub,
  );
  const updated = stmtFindEmailByIdForUser.get(id, auth.sub) as unknown as DbEmailRow;
  res.json({email: mapDbEmail(updated)});
});

// Clear all Spam emails from SQLite for the authenticated user
app.delete('/v1/emails/spam', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const info = stmtDeleteSpamForUser.run(auth.sub);
  res.json({ok: true, deleted: Number(info.changes ?? 0)});
});

// Delete a single analyzed email from SQLite
app.delete('/v1/emails/:id', (req: Request, res: Response) => {
  const auth = verifySessionRequest(req, {allowCookie: true, requireCsrfOnCookie: true});
  if (!auth) {
    res.status(401).json({error: 'Authentication required.'});
    return;
  }
  const info = stmtDeleteEmailForUser.run(String(req.params.id || ''), auth.sub);
  res.json({ok: true, deleted: Number(info.changes ?? 0)});
});

// Register AI-Powered Location-Based Smart News Intelligence API routes (/api/news/*, /api/location/*, etc.)
registerSmartNewsRoutes(app, {
  db: authDb,
  verifySession: verifySessionRequest,
  getAiClient: () => aiClient,
});

// Catch-all for unknown API routes so they return JSON 404 instead of index.html
app.use('/v1', (_req: Request, res: Response) => {
  res.status(404).json({error: 'API endpoint not found.'});
});
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({error: 'API endpoint not found.'});
});

// Global Express error handler so unexpected errors return clean JSON without crashing or leaking internals
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled server error:', req.method, req.path, err instanceof Error ? err.message : String(err));
  if (res.headersSent) return;
  res.status(500).json({error: 'Something went wrong on the server. Please try again.'});
});

async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Day-to-Dech server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      try {
        authDb.close();
      } catch {
        // ignore already closed
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 4000).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason instanceof Error ? reason.message : String(reason));
});

// Allow importing `app` in automated tests without binding port 3000 twice
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start Day-to-Dech server:', err);
    process.exit(1);
  });
}
