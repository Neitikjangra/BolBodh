import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import { config } from './config.ts';

let pool: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;
let lastPoolUrl: string | null = null;
let dbRetryAfterMs = 0;

const DB_COOLDOWN_MS = 15_000;

export function isDatabaseConfigured(): boolean {
  return Boolean(config.supabaseDbUrl);
}

function isLocalHost(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function sanitizeDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Connection failed.';
  const cleaned = raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[redacted-db-url]')
    .slice(0, 180);

  if (/ENOTFOUND\s+db\.[^\s]+\.supabase\.co/i.test(cleaned)) {
    return (
      `${cleaned} — Supabase's direct db.*.supabase.co host is IPv6-only and unreachable from Vercel. ` +
      'Switch SUPABASE_DB_URL to the Session/Transaction Pooler URL (*.pooler.supabase.com).'
    );
  }
  return cleaned;
}

export function isDbConnectivityError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';

  if (
    [
      'ENOTFOUND',
      'EAI_AGAIN',
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'EHOSTUNREACH',
      'ENETUNREACH',
      '57P01',
      '57P02',
      '57P03',
      '08000',
      '08001',
      '08003',
      '08004',
      '08006',
    ].includes(code)
  ) {
    return true;
  }

  return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|timeout|Connection terminated|Database is not configured|getaddrinfo/i.test(
    msg,
  );
}

export function getPool(): Pool | null {
  const url = config.supabaseDbUrl;
  if (!url) return null;
  if (pool && lastPoolUrl === url) return pool;

  if (pool) {
    void pool.end().catch(() => {});
  }

  lastPoolUrl = url;
  dbRetryAfterMs = 0;
  pool = new Pool({
    connectionString: url,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 4_500,
    ssl: isLocalHost(url) ? false : { rejectUnauthorized: false },
  });

  pool.on('error', (err) => {
    console.error('[BolBodh DB Pool Error]', sanitizeDbError(err));
  });

  schemaReadyPromise = null;
  return pool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS bb_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  student_level TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bb_conversations_user_updated
  ON bb_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS bb_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES bb_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  model_mode TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bb_messages_conversation_created
  ON bb_messages (conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS bb_feedback (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL UNIQUE REFERENCES bb_messages(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL,
  feedback_type TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bb_model_logs (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL REFERENCES bb_messages(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model_name TEXT NOT NULL,
  latency_ms DOUBLE PRECISION NOT NULL,
  estimated_cost DOUBLE PRECISION,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bb_model_logs_message
  ON bb_model_logs (message_id);

CREATE TABLE IF NOT EXISTS bb_saved_doubts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  message_id TEXT NOT NULL REFERENCES bb_messages(id) ON DELETE CASCADE,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_bb_saved_doubts_user_created
  ON bb_saved_doubts (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS bb_learning_dna_overrides (
  user_id TEXT NOT NULL,
  concept_id TEXT NOT NULL,
  confidence INTEGER,
  status TEXT,
  mistakes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, concept_id)
);

CREATE TABLE IF NOT EXISTS bb_learning_dna_meta (
  user_id TEXT PRIMARY KEY,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bb_followup_signals (
  message_id TEXT PRIMARY KEY REFERENCES bb_messages(id) ON DELETE CASCADE,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bb_autopsy_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  concept_id TEXT NOT NULL,
  concept_label TEXT NOT NULL,
  question TEXT NOT NULL,
  student_answer TEXT NOT NULL,
  stage TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bb_autopsy_user_updated
  ON bb_autopsy_sessions (user_id, updated_at DESC);
`;

export async function ensureSchema(): Promise<void> {
  const activePool = getPool();
  if (!activePool) return;
  if (!schemaReadyPromise) {
    schemaReadyPromise = activePool
      .query(SCHEMA_SQL)
      .then(() => undefined)
      .catch((err) => {
        schemaReadyPromise = null;
        throw err;
      });
  }
  await schemaReadyPromise;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<QueryResult<T>> {
  const activePool = getPool();
  if (!activePool) {
    throw new Error('Database is not configured.');
  }
  await ensureSchema();
  const result = await activePool.query<T>(text, values);
  dbRetryAfterMs = 0;
  return result;
}

/**
 * Runs a database operation when SUPABASE_DB_URL is reachable.
 * If Postgres is unreachable (e.g., IPv6 ENOTFOUND on Vercel or timeout),
 * gracefully falls back to in-memory storage instead of returning HTTP 500,
 * while still rethrowing application errors (e.g., 404/422 AppError).
 */
export async function withDbFallback<T>(
  dbOp: () => Promise<T>,
  memoryOp: () => T | Promise<T>,
): Promise<T> {
  if (!isDatabaseConfigured()) {
    return memoryOp();
  }
  if (Date.now() < dbRetryAfterMs) {
    return memoryOp();
  }

  try {
    const value = await dbOp();
    dbRetryAfterMs = 0;
    return value;
  } catch (err) {
    if (isDbConnectivityError(err)) {
      dbRetryAfterMs = Date.now() + DB_COOLDOWN_MS;
      console.warn('[BolBodh DB Fallback]', sanitizeDbError(err));
      return memoryOp();
    }
    throw err;
  }
}

export async function checkDatabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  detail: string;
}> {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      detail: 'Using in-memory store (SUPABASE_DB_URL not set; data resets on restart).',
    };
  }

  try {
    const activePool = getPool();
    if (!activePool) {
      return {
        configured: false,
        connected: false,
        detail: 'Using in-memory store (SUPABASE_DB_URL not set; data resets on restart).',
      };
    }
    await activePool.query('SELECT 1');
    await ensureSchema();
    dbRetryAfterMs = 0;
    return {
      configured: true,
      connected: true,
      detail: 'Connected to Supabase PostgreSQL.',
    };
  } catch (err) {
    dbRetryAfterMs = Date.now() + DB_COOLDOWN_MS;
    return {
      configured: true,
      connected: false,
      detail: `Database connection failed: ${sanitizeDbError(err)}`,
    };
  }
}
