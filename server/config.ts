import 'dotenv/config';
import path from 'node:path';

const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function resolveOpencodeExportDir(): string | null {
  const raw = process.env.OPENCODE_EXPORT_DIR;
  if (raw === '') return null;
  if (raw) return path.resolve(raw);
  if (isTest) return null;
  return path.join(process.cwd(), 'opencode-media');
}

const encryptionSecret =
  process.env.KEY_ENCRYPTION_SECRET ||
  (isProd ? '' : 'muse-video-local-development-secret-change-me');

if (!encryptionSecret) {
  throw new Error('KEY_ENCRYPTION_SECRET is required in production.');
}

export const config = {
  port: numberFromEnv('PORT', 8788),
  isProd,
  appUrl: process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  devAuthEnabled: !isProd,
  geminiMock: process.env.GEMINI_MOCK === '1',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data')),
  opencodeExportDir: resolveOpencodeExportDir(),
  encryptionSecret,
  maxConcurrentPerUser: numberFromEnv('MAX_CONCURRENT_JOBS_PER_USER', 2),
  maxWorkers: numberFromEnv('MAX_WORKERS', 3),
  dailyLimit: numberFromEnv('DAILY_GENERATION_LIMIT', 25),
  sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
};

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>([
    config.appUrl,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:8788',
    'http://127.0.0.1:8788',
  ]);
  return [...origins];
}
