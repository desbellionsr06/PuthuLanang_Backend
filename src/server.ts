import cors from 'cors';
import express, { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { checkDbHealth, closeDbPool } from './config/db';
import { dbEnvMeta, env } from './config/env';
import { initializeFirebase } from './config/firebase';
import { httpLogger, logger } from './config/logger';
import { ensureSchemaReady } from './config/schemaBootstrap';
import { errorHandler, notFoundHandler } from './middlewares/errorMiddleware';
import apiRouter from './routes';

export const app = express();

// 1. Hardening: Set trust proxy untuk load balancer / reverse proxy
app.set('trust proxy', 1);

// 2. Keamanan: Helmet HTTP Security Headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// 3. Logging terstruktur dengan pino-http & request ID otomatis
app.use(httpLogger);

// 4. Rate Limiter Global (Mencegah brute force dan DoS attack)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 300, // maks 300 request per windowMs per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak permintaan dari IP ini, silakan coba lagi beberapa saat kemudian.',
  },
});
app.use(globalLimiter);

// 5. Rate Limiter Khusus endpoint sensitif (Auth & AI)
const sensitiveEndpointsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Batas pemanggilan endpoint sensitif (Auth/AI) tercapai. Tunggu 15 menit.',
  },
});

// 6. Konfigurasi CORS: Izinkan Web Admin, Mobile Web, dan Localhost
const defaultAllowedOrigins = [
  'https://puthu-lanang-frontend-admin.vercel.app',
  'https://puthu-lanang-mobile.vercel.app',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5000',
];

if (env.CORS_ORIGIN) {
  env.CORS_ORIGIN.split(',').forEach((orig) => {
    const trimmed = orig.trim();
    if (trimmed && !defaultAllowedOrigins.includes(trimmed)) {
      defaultAllowedOrigins.push(trimmed);
    }
  });
}

const isOriginAllowed = (origin: string): boolean => {
  if (defaultAllowedOrigins.includes(origin)) return true;
  if (origin.endsWith('.vercel.app') || origin.endsWith('.up.railway.app')) return true;
  if (/^http:\/\/localhost(:\d+)?$/.test(origin)) return true;
  if (/^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) return true;
  if (/^http:\/\/10\.0\.2\.2(:\d+)?$/.test(origin)) return true;
  return false;
};

app.use(
  cors({
    origin: (origin, callback) => {
      // Izinkan request tanpa origin (mobile app Android/iOS native, curl, postman, server-to-server)
      if (!origin || isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Admin-Key',
      'x-admin-key',
      'X-Request-Id',
      'x-request-id',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Request-Id', 'x-request-id'],
    credentials: true,
    maxAge: 86400,
  })
);

app.use(express.json({ limit: '5mb' }));

// Direktori static uploads
const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Healthcheck & Index Route
app.get('/', (_req: Request, res: Response) => {
  res.json({
    message: '🥢 API Backend Puthu Lanang (TypeScript + Hardened Security) Aktif!',
    version: '2.1.0',
    security: {
      trustProxy: true,
      helmet: 'enabled',
      rateLimit: 'enabled',
      logging: 'pino-http (x-request-id)',
    },
    endpoints: [
      'GET   /api/menu',
      'POST  /api/auth/user-login',
      'POST  /api/auth/user-register',
      'POST  /api/auth/verify-session',
      'GET   /api/auth/me',
      'PATCH /api/auth/profile',
      'PATCH /api/auth/change-password',
      'POST  /api/auth/manager-token',
      'PATCH /api/auth/fcm-token',
      'GET   /api/orders',
      'POST  /api/orders',
      'GET   /api/orders/:id',
      'PATCH /api/orders/:id/complete',
      'POST  /api/ai/queue-estimator',
      'POST  /api/ai/recommendation',
      'GET   /api/ai/verified-latest',
      'GET   /api/ai/logs',
      'PATCH /api/ai/logs/:id/verify',
      'GET   /api/notifications/me',
      'GET   /api/admin/orders',
      'PATCH /api/admin/orders/:id/status',
      'GET   /api/admin/users',
      'GET   /api/admin/users/:id/orders',
    ],
  });
});

// Healthcheck Database & OTP Gateway (tanpa membocorkan kredensial/hostname sensitif)
app.get('/api/health', async (_req: Request, res: Response) => {
  const dbHealth = await checkDbHealth();
  res.status(dbHealth.connected ? 200 : 503).json({
    status: dbHealth.connected ? 'ok' : 'degraded',
    nodeEnv: env.NODE_ENV,
    devMode: env.DEV_MODE,
    bypassOperatingHours: env.BYPASS_OPERATING_HOURS,
    otpGateway: {
      provider: 'fonnte',
      configured: Boolean(env.FONNTE_TOKEN && env.FONNTE_TOKEN !== 'isi_token_fonnte_anda'),
      timeoutMs: env.FONNTE_TIMEOUT_MS,
    },
    db: {
      connected: dbHealth.connected,
      hostType: dbEnvMeta.hostType,
      port: env.DB_PORT,
      ssl: env.DB_SSL,
      envSources: {
        DB_HOST: dbEnvMeta.hasDbHost,
        DB_PORT: dbEnvMeta.hasDbPort,
        MYSQLHOST: dbEnvMeta.hasMysqlHost,
        MYSQLPORT: dbEnvMeta.hasMysqlPort,
        MYSQL_URL: dbEnvMeta.hasMysqlUrl,
        MYSQL_PRIVATE_URL: dbEnvMeta.hasMysqlPrivateUrl,
        MYSQL_PUBLIC_URL: dbEnvMeta.hasMysqlPublicUrl,
        DATABASE_URL: dbEnvMeta.hasDatabaseUrl,
      },
      ...(dbHealth.connected
        ? {}
        : {
            code: dbHealth.code || 'UNKNOWN',
          }),
    },
  });
});

// Pasang Rate Limiter ketat pada /api/auth dan /api/ai
app.use('/api/auth', sensitiveEndpointsLimiter);
app.use('/api/ai', sensitiveEndpointsLimiter);

// Mount Modular API Routes
app.use('/api', apiRouter);

// Handler 404 & Global Error (4 argumen, di baris paling akhir)
app.use(notFoundHandler);
app.use(errorHandler);

let httpServer: ReturnType<typeof app.listen> | null = null;
let shutdownStarted = false;

async function shutdown(signal: string): Promise<void> {
  if (shutdownStarted) return;
  shutdownStarted = true;
  logger.info({ signal }, 'Memulai graceful shutdown server.');

  await new Promise<void>((resolve) => {
    if (!httpServer) {
      resolve();
      return;
    }
    httpServer.close(() => resolve());
  });

  try {
    await closeDbPool();
    logger.info('HTTP server dan database pool berhasil ditutup.');
    process.exit(0);
  } catch (err) {
    logger.error({ err: err instanceof Error ? err.message : err }, 'Gagal menutup database pool saat shutdown.');
    process.exit(1);
  }
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

async function startServer() {
  try {
    await ensureSchemaReady();
    logger.info('✅ Skema database MySQL berhasil diverifikasi/disinkronkan.');
  } catch (err) {
    console.error('[startServer] Error inisialisasi MySQL:', {
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      err: err instanceof Error ? err.message : err,
    });
    logger.error(
      { err: err instanceof Error ? err.message : err },
      '❌ Peringatan inisialisasi MySQL. Pastikan database MySQL berjalan dan env variable benar.'
    );
  }

  // Inisialisasi Firebase Admin SDK untuk FCM HTTP v1
  try {
    initializeFirebase();
  } catch (err) {
    logger.warn({ err }, '⚠️ Inisialisasi Firebase Admin SDK dilewati.');
  }

  httpServer = app.listen(env.PORT, () => {
    logger.info(
      `🚀 Server Puthu Lanang berjalan di port ${env.PORT} (${env.NODE_ENV}) | Local: http://localhost:${env.PORT}`
    );
  });
}

startServer();
