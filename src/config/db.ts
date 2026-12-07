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

// Bungkus pool.query dengan 1x auto-retry khusus saat koneksi idle terputus sementara
const originalQuery = pool.query.bind(pool) as Pool['query'];
pool.query = (async (...args: Parameters<Pool['query']>) => {
  try {
    return await originalQuery(...args);
  } catch (err) {
    if (isTransientDbConnectionError(err)) {
      console.warn('[DB RETRY] Koneksi MySQL terputus sementara, mencoba ulang query 1x...', {
        host: env.DB_HOST,
        port: env.DB_PORT,
        database: env.DB_NAME,
        code: (err as { code?: string })?.code,
        message: err instanceof Error ? err.message : String(err),
      });
      return await originalQuery(...args);
    }
    throw err;
  }
}) as Pool['query'];

export const db = pool;
