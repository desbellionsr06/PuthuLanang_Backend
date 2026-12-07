import dotenv from 'dotenv';

dotenv.config();

const isProduction = (process.env.NODE_ENV || 'development') === 'production';

function getEnv(key: string, devFallback?: string): string {
  const value = process.env[key];
  if (value !== undefined && value.trim() !== '') {
    return value.trim();
  }
  if (!isProduction && devFallback !== undefined) {
    return devFallback;
  }
  throw new Error(`Environment variable "${key}" wajib dikonfigurasi di file .env`);
}

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
  }
  return undefined;
}

function parseMysqlUrl(rawUrl?: string): {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: boolean;
} {
  if (!rawUrl || !rawUrl.trim().startsWith('mysql')) {
    return {};
  }
  try {
    const parsed = new URL(rawUrl.trim());
    const sslParam = (
      parsed.searchParams.get('ssl') ||
      parsed.searchParams.get('ssl-mode') ||
      parsed.searchParams.get('sslmode') ||
      ''
    ).toLowerCase();
    const sslFromUrl =
      sslParam === 'true' ||
      sslParam === '1' ||
      sslParam === 'required' ||
      sslParam === 'verify_ca' ||
      sslParam === 'verify_identity';
    return {
      host: parsed.hostname || undefined,
      port: parsed.port ? Number(parsed.port) : undefined,
      user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      database: parsed.pathname ? parsed.pathname.replace(/^\/+/, '') || undefined : undefined,
      ssl: sslFromUrl || undefined,
    };
  } catch (err) {
    console.error('[env] Gagal mem-parsing MYSQL_URL / DATABASE_URL:', err);
    return {};
  }
}

const rawMysqlUrl = firstNonEmpty(
  process.env.MYSQL_URL,
  process.env.MYSQL_PRIVATE_URL,
  process.env.DATABASE_URL,
  process.env.MYSQL_PUBLIC_URL
);
const urlDb = parseMysqlUrl(rawMysqlUrl);

const resolvedDbHost =
  firstNonEmpty(process.env.DB_HOST, process.env.MYSQLHOST, urlDb.host) || 'localhost';
const resolvedDbPort =
  Number(firstNonEmpty(process.env.DB_PORT, process.env.MYSQLPORT) || urlDb.port) || 3306;
const resolvedDbUser =
  firstNonEmpty(process.env.DB_USER, process.env.MYSQLUSER, urlDb.user) || 'root';
const resolvedDbPass =
  firstNonEmpty(process.env.DB_PASS, process.env.MYSQLPASSWORD, urlDb.password) ?? '';
const resolvedDbName =
  firstNonEmpty(process.env.DB_NAME, process.env.MYSQLDATABASE, urlDb.database) ||
  'puthu_lanang_db';

const autoTlsHost =
  resolvedDbHost.endsWith('.tidbcloud.com') ||
  resolvedDbHost.endsWith('.aivencloud.com') ||
  resolvedDbHost.endsWith('.psdb.cloud') ||
  resolvedDbHost.endsWith('.ondigitalocean.com') ||
  resolvedDbHost.endsWith('.database.azure.com');

const resolvedDbSsl =
  process.env.DB_SSL !== undefined
    ? process.env.DB_SSL.trim().toLowerCase() === 'true'
    : Boolean(urlDb.ssl || autoTlsHost);

export const dbEnvMeta = {
  hasDbHost: Boolean(process.env.DB_HOST?.trim()),
  hasDbPort: Boolean(process.env.DB_PORT?.trim()),
  hasMysqlHost: Boolean(process.env.MYSQLHOST?.trim()),
  hasMysqlPort: Boolean(process.env.MYSQLPORT?.trim()),
  hasMysqlUrl: Boolean(process.env.MYSQL_URL?.trim()),
  hasMysqlPrivateUrl: Boolean(process.env.MYSQL_PRIVATE_URL?.trim()),
  hasMysqlPublicUrl: Boolean(process.env.MYSQL_PUBLIC_URL?.trim()),
  hasDatabaseUrl: Boolean(process.env.DATABASE_URL?.trim()),
  hostType:
    resolvedDbHost === 'localhost' || resolvedDbHost === '127.0.0.1'
      ? 'localhost'
      : resolvedDbHost.endsWith('.railway.internal')
        ? 'railway-internal'
        : resolvedDbHost.endsWith('.proxy.rlwy.net')
          ? 'railway-proxy'
          : 'external',
};

// TODO(POST-DEMO): Ubah kembali ke `false` setelah presentasi demo selesai
// agar pembatasan pemesanan jam operasional 17:30–21:30 WIB aktif kembali.
const DEMO_BYPASS_OPERATING_HOURS = true;

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  // Di production default false kecuali eksplisit DEV_MODE=true; di development default true kecuali DEV_MODE=false
  DEV_MODE: isProduction
    ? process.env.DEV_MODE === 'true'
    : process.env.DEV_MODE !== 'false',
  BYPASS_OPERATING_HOURS:
    process.env.BYPASS_OPERATING_HOURS !== undefined
      ? process.env.BYPASS_OPERATING_HOURS.trim().toLowerCase() === 'true'
      : DEMO_BYPASS_OPERATING_HOURS,
  // Prioritaskan DB_* eksplisit, lalu fallback otomatis ke variabel native Railway (MYSQL* / MYSQL_URL)
  DB_HOST: resolvedDbHost,
  DB_PORT: resolvedDbPort,
  DB_USER: resolvedDbUser,
  DB_PASS: resolvedDbPass,
  DB_NAME: resolvedDbName,
  DB_SSL: resolvedDbSsl,
  JWT_SECRET: getEnv('JWT_SECRET', 'puthu-lanang-jwt-secret-2026'),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '30d',
  ADMIN_SECRET: getEnv('ADMIN_SECRET', 'puthu-admin-2026'),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GOOGLE_APPLICATION_CREDENTIALS: process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
  FCM_SERVER_KEY: process.env.FCM_SERVER_KEY || '',
  FONNTE_TOKEN: (process.env.FONNTE_TOKEN || '').trim(),
  FONNTE_TIMEOUT_MS: Math.min(Math.max(Number(process.env.FONNTE_TIMEOUT_MS) || 8000, 3000), 15000),
  MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY || '',
  MOBILE_APP_URL: process.env.MOBILE_APP_URL || 'https://puthu-lanang-mobile.vercel.app',
  BACKEND_URL: process.env.BACKEND_URL || 'https://puthulanangbackend-production.up.railway.app',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
};

