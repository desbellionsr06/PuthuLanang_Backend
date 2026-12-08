import { randomUUID } from 'crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { env } from './env';

export const logger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.no_whatsapp',
      'req.body.otp_code',
      'req.body.current_password',
      'req.body.new_password',
      'password',
      'current_password',
      'new_password',
      'otp_code',
      'otp',
      'token',
      'jwt_token',
      'authorization',
      'FONNTE_TOKEN',
      'MIDTRANS_SERVER_KEY',
      'GEMINI_API_KEY',
    ],
    censor: '[TEREKSI / REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function sanitizeRequestId(raw: unknown): string {
  if (typeof raw !== 'string') return randomUUID();
  const value = raw.trim();
  if (!/^[-A-Za-z0-9]{8,128}$/.test(value)) return randomUUID();
  return value;
}

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const existing = sanitizeRequestId(req.headers['x-request-id']);
    res.setHeader('x-request-id', existing);
    return existing;
  },
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.remoteAddress,
      };
    },
    res(res) {
      return {
        statusCode: res.statusCode,
      };
    },
  },
});

