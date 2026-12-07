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

function parseMysqlUrl(rawUrl?: string): {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
} {
  if (!rawUrl || !rawUrl.trim().startsWith('mysql')) {
    return {};
  }
  try {
    const parsed = new URL(rawUrl.trim());
    return {
      host: parsed.hostname || undefined,
      port: parsed.port ? Number(parsed.port) : undefined,
      user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      database: parsed.pathname ? parsed.pathname.replace(/^\/+/, '') || undefined : undefined,
    };
  } catch (err) {
    console.error('[env] Gagal mem-parsing MYSQL_URL / DATABASE_URL:', err);
    return {};
  }
}

const urlDb = parseMysqlUrl(process.env.MYSQL_URL || process.env.DATABASE_URL);

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DEV_MODE: process.env.DEV_MODE !== 'false',
  BYPASS_OPERATING_HOURS: process.env.BYPASS_OPERATING_HOURS === 'true',
  // Prioritaskan DB_* eksplisit, lalu fallback otomatis ke variabel native Railway (MYSQL* / MYSQL_URL)
  DB_HOST: process.env.DB_HOST || process.env.MYSQLHOST || urlDb.host || 'localhost',
  DB_PORT: Number(process.env.DB_PORT || process.env.MYSQLPORT || urlDb.port) || 3306,
  DB_USER: process.env.DB_USER || process.env.MYSQLUSER || urlDb.user || 'root',
  DB_PASS: process.env.DB_PASS ?? process.env.MYSQLPASSWORD ?? urlDb.password ?? '',
  DB_NAME: process.env.DB_NAME || process.env.MYSQLDATABASE || urlDb.database || 'puthu_lanang_db',
  DB_SSL: process.env.DB_SSL === 'true',
  JWT_SECRET: getEnv('JWT_SECRET', 'puthu-lanang-jwt-secret-2026'),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '30d',
  ADMIN_SECRET: getEnv('ADMIN_SECRET', 'puthu-admin-2026'),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GOOGLE_APPLICATION_CREDENTIALS: process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
  FCM_SERVER_KEY: process.env.FCM_SERVER_KEY || '',
  FONNTE_TOKEN: process.env.FONNTE_TOKEN || '',
  MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY || '',
  MOBILE_APP_URL: process.env.MOBILE_APP_URL || 'https://puthu-lanang-mobile.vercel.app',
  BACKEND_URL: process.env.BACKEND_URL || 'https://puthulanangbackend-production.up.railway.app',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
};

