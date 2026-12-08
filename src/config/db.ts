import mysql, { Pool, PoolOptions } from 'mysql2/promise';
import { env } from './env';

const TRANSIENT_DB_ERROR_CODES = new Set([
  'PROTOCOL_CONNECTION_LOST',
  'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
  'PROTOCOL_PACKETS_OUT_OF_ORDER',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'ECONNREFUSED',
  'ER_SERVER_SHUTDOWN',
]);

export function isTransientDbConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const dbErr = err as { code?: string; message?: string; fatal?: boolean };
  if (dbErr.code && TRANSIENT_DB_ERROR_CODES.has(dbErr.code)) {
    return true;
  }
  const msg = String(dbErr.message || '').toLowerCase();
  return (
    msg.includes('connection lost') ||
    msg.includes('closed state') ||
    msg.includes('server closed the connection') ||
    msg.includes('packets out of order') ||
    msg.includes('econnreset')
  );
}

const poolConfig: PoolOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASS,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  maxIdle: 5,
  idleTimeout: 60000,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 10000,
  ...(env.DB_SSL ? { ssl: { rejectUnauthorized: false } } : {}),
};

const pool: Pool = mysql.createPool(poolConfig);

// Tangani event error pada pool agar koneksi idle yang diputus proxy Railway tidak membuat crash
(pool as unknown as NodeJS.EventEmitter).on?.('error', (err: unknown) => {
  console.error('[DB POOL ERROR]', {
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    err: err instanceof Error ? err.message : err,
  });
});

// Bungkus pool.getConnection & pool.query dengan 1x auto-retry khusus saat koneksi idle terputus sementara
const originalGetConnection = pool.getConnection.bind(pool) as Pool['getConnection'];
pool.getConnection = (async () => {
  try {
    return await originalGetConnection();
  } catch (err) {
    if (isTransientDbConnectionError(err)) {
      console.warn('[DB RETRY] Gagal mengambil koneksi MySQL sementara, mencoba ulang 1x...', {
        host: env.DB_HOST,
        port: env.DB_PORT,
        database: env.DB_NAME,
        ssl: env.DB_SSL,
        code: (err as { code?: string })?.code,
        message: err instanceof Error ? err.message : String(err),
      });
      return await originalGetConnection();
    }
    throw err;
  }
}) as Pool['getConnection'];

const originalQuery = pool.query.bind(pool) as Pool['query'];
pool.query = (async (...args: Parameters<Pool['query']>) => {
  const firstArg: unknown = args[0];
  const sql = typeof firstArg === 'string' ? firstArg.trim().toUpperCase() : '';
  const isReadOnly = sql.startsWith('SELECT') || sql.startsWith('SHOW') || sql.startsWith('DESCRIBE');
  try {
    return await originalQuery(...args);
  } catch (err) {
    if (isReadOnly && isTransientDbConnectionError(err)) {
      console.warn('[DB RETRY] Koneksi MySQL terputus sementara, mencoba ulang query 1x...', {
        host: env.DB_HOST,
        port: env.DB_PORT,
        database: env.DB_NAME,
        ssl: env.DB_SSL,
        code: (err as { code?: string })?.code,
        message: err instanceof Error ? err.message : String(err),
      });
      return await originalQuery(...args);
    }
    throw err;
  }
}) as Pool['query'];

export async function checkDbHealth(): Promise<{
  connected: boolean;
  code?: string;
  errno?: number;
  message?: string;
}> {
  try {
    await pool.query('SELECT 1 AS ok');
    return { connected: true };
  } catch (err) {
    const dbErr = err as { code?: string; errno?: number; message?: string };
    return {
      connected: false,
      code: dbErr?.code,
      errno: dbErr?.errno,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function closeDbPool(): Promise<void> {
  await pool.end();
}

export const db = pool;