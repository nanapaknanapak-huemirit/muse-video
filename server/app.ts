import fs from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import {
  ASPECT_RATIOS,
  COST_PER_SECOND,
  DURATIONS,
  MODEL_ID,
  MODEL_NAME,
  MODEL_PROVIDER,
  PROVIDERS,
  PROVIDER_IDS,
  RESOLUTIONS,
  estimateCostFor,
  imageTypesLabel,
  isProviderId,
  providerFor,
  resolveProviderId,
  type AspectRatio,
  type ProviderId,
  type Resolution,
} from '../src/data/catalog';
import {
  attachUser,
  createSession,
  destroySession,
  ensureDevUser,
  requireAuth,
  upsertUser,
  verifyGoogleCredential,
} from './auth';
import { config, getAllowedOrigins } from './config';
import { encryptSecret } from './crypto';
import { getDb, removeFileIfExists, resolveDataPath } from './db';
import { enqueueGeneration, initJobs } from './jobs';
import { removeExportFile } from './opencode-export';
import { validateClodKey } from './clod';
import { validateGeminiKey } from './gemini';
import { validateZhipuKey } from './zhipu';
import { toClientGeneration, type GenerationRow } from './types';

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getOwnedGeneration(id: string, userId: string): GenerationRow {
  const row = getDb()
    .prepare('SELECT * FROM generations WHERE id = ? AND user_id = ?')
    .get(id, userId) as unknown as GenerationRow | undefined;
  if (!row) throw new HttpError(404, 'Generation not found.');
  return row;
}

function assertCanCreate(userId: string): void {
  const db = getDb();
  const active = db
    .prepare("SELECT COUNT(*) AS count FROM generations WHERE user_id = ? AND status IN ('queued', 'running')")
    .get(userId) as unknown as { count: number };
  if (Number(active.count) >= config.maxConcurrentPerUser) {
    throw new HttpError(
      429,
      `You already have ${config.maxConcurrentPerUser} clip${config.maxConcurrentPerUser === 1 ? '' : 's'} rendering. Wait for one to finish before starting another.`,
    );
  }
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const today = db
    .prepare('SELECT COUNT(*) AS count FROM generations WHERE user_id = ? AND created_at >= ?')
    .get(userId, dayStart.toISOString()) as unknown as { count: number };
  if (Number(today.count) >= config.dailyLimit) {
    throw new HttpError(429, `You reached the daily limit of ${config.dailyLimit} generations. Try again tomorrow.`);
  }
}

type ImagePayload = { buffer: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; ext: string };

function detectImageType(buffer: Buffer): ImagePayload['mimeType'] | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function imageFromDataUrl(dataUrl: string): ImagePayload {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new HttpError(400, 'Upload a JPEG, PNG or WebP image.');
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) throw new HttpError(400, 'The uploaded image is empty.');
  if (buffer.length > 8 * 1024 * 1024) throw new HttpError(413, 'Images must be 8 MB or smaller.');
  const mimeType = detectImageType(buffer);
  if (!mimeType) throw new HttpError(400, 'Upload a valid JPEG, PNG or WebP image.');
  return { buffer, mimeType, ext: mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp' };
}

const generationSchema = z.object({
  provider: z.enum(PROVIDER_IDS).optional(),
  mode: z.enum(['text', 'image']),
  prompt: z.string().trim().min(3, 'Prompt must be at least 3 characters.').max(2000, 'Prompt must be 2,000 characters or fewer.'),
  aspectRatio: z.enum(ASPECT_RATIOS),
  durationSeconds: z.union([z.literal(5), z.literal(10), z.literal(15)]),
  resolution: z.enum(RESOLUTIONS),
  imageDataUrl: z.string().max(16_000_000).optional().nullable(),
});

const apiKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(8, 'Paste a complete API key.')
    .max(300, 'That API key looks too long.')
    .regex(/^\S+$/, 'The API key cannot contain spaces.'),
});

type ApiKeyStatus = { connected: false } | { connected: true; last4: string; updatedAt: string };

function getApiKeyStatus(userId: string, provider: ProviderId): ApiKeyStatus {
  const row = getDb()
    .prepare('SELECT last4, updated_at AS updatedAt FROM api_keys WHERE user_id = ? AND provider = ?')
    .get(userId, provider) as unknown as { last4: string; updatedAt: string } | undefined;
  if (!row) return { connected: false };
  return { connected: true, last4: row.last4, updatedAt: row.updatedAt };
}

function getAllApiKeyStatuses(userId: string): Record<ProviderId, ApiKeyStatus> {
  const keys = {} as Record<ProviderId, ApiKeyStatus>;
  for (const provider of PROVIDER_IDS) keys[provider] = getApiKeyStatus(userId, provider);
  return keys;
}

async function saveProviderKey(userId: string, providerId: ProviderId, apiKey: string): Promise<ApiKeyStatus> {
  const validation =
    providerId === 'zhipu'
      ? await validateZhipuKey(apiKey)
      : providerId === 'clod'
        ? await validateClodKey(apiKey)
        : await validateGeminiKey(apiKey);
  if (!validation.ok) throw new HttpError(400, validation.message);

  const db = getDb();
  const now = new Date().toISOString();
  const encrypted = encryptSecret(apiKey);
  const last4 = apiKey.slice(-4);
  db.prepare(
    `INSERT INTO api_keys (user_id, provider, encrypted_key, last4, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, provider) DO UPDATE SET
       encrypted_key = excluded.encrypted_key,
       last4 = excluded.last4,
       updated_at = excluded.updated_at`,
  ).run(userId, providerId, encrypted, last4, now, now);
  return { connected: true, last4, updatedAt: now };
}

function validateProviderGeneration(
  providerId: ProviderId,
  prompt: string,
  durationSeconds: number,
  resolution: Resolution,
  image: ImagePayload | null,
): void {
  const provider = providerFor(providerId);
  if (!(provider.durations as readonly number[]).includes(durationSeconds)) {
    throw new HttpError(
      400,
      `${provider.modelName} supports ${provider.durations.map((value) => `${value}s`).join(' or ')} clips.`,
    );
  }
  if (!(provider.resolutions as readonly string[]).includes(resolution)) {
    throw new HttpError(400, `${provider.modelName} supports ${provider.resolutions.join(', ')}.`);
  }
  if (prompt.length > provider.maxPromptLength) {
    throw new HttpError(400, `${provider.modelName} accepts prompts up to ${provider.maxPromptLength} characters.`);
  }
  if (image) {
    if (!provider.imageTypes.includes(image.mimeType)) {
      throw new HttpError(
        400,
        `${provider.modelName} needs a ${imageTypesLabel(provider)} image. Upload a different image.`,
      );
    }
    if (image.buffer.length > provider.maxImageBytes) {
      const limitMb = Math.round(provider.maxImageBytes / (1024 * 1024));
      throw new HttpError(413, `${provider.modelName} accepts images up to ${limitMb} MB. Choose a smaller image.`);
    }
  }
}

function createGenerationRecord(params: {
  userId: string;
  providerId: ProviderId;
  mode: 'text' | 'image';
  prompt: string;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution: Resolution;
  image: ImagePayload | null;
}): GenerationRow {
  const provider = providerFor(params.providerId);
  validateProviderGeneration(
    params.providerId,
    params.prompt,
    params.durationSeconds,
    params.resolution,
    params.image,
  );
  assertCanCreate(params.userId);
  const db = getDb();
  const now = new Date().toISOString();
  const generationId = `gen_${randomUUID()}`;
  let uploadId: string | null = null;
  let uploadRelativePath: string | null = null;

  if (params.image) {
    uploadId = `upl_${randomUUID()}`;
    uploadRelativePath = `uploads/${uploadId}.${params.image.ext}`;
    const absolute = resolveDataPath(uploadRelativePath);
    fs.writeFileSync(absolute, params.image.buffer);
    db.prepare(
      'INSERT INTO uploads (id, user_id, file_path, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(uploadId, params.userId, uploadRelativePath, params.image.mimeType, params.image.buffer.length, now);
  }

  try {
    db.prepare(
      `INSERT INTO generations
       (id, user_id, upload_id, provider, model, mode, prompt, aspect_ratio, duration_seconds, resolution,
        status, estimated_cost_usd, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)`,
    ).run(
      generationId,
      params.userId,
      uploadId,
      provider.id,
      provider.modelId,
      params.mode,
      params.prompt,
      params.aspectRatio,
      params.durationSeconds,
      params.resolution,
      estimateCostFor(provider.id, params.resolution, params.durationSeconds),
      now,
    );
  } catch (error) {
    removeFileIfExists(uploadRelativePath);
    throw error;
  }

  enqueueGeneration(generationId);
  return getOwnedGeneration(generationId, params.userId);
}

function removeUploadIfUnreferenced(uploadId: string | null): void {
  if (!uploadId) return;
  const db = getDb();
  const referenced = db
    .prepare('SELECT COUNT(*) AS count FROM generations WHERE upload_id = ?')
    .get(uploadId) as unknown as { count: number };
  if (Number(referenced.count) > 0) return;
  const upload = db.prepare('SELECT file_path FROM uploads WHERE id = ?').get(uploadId) as unknown as
    | { file_path: string }
    | undefined;
  if (upload) {
    removeFileIfExists(upload.file_path);
    db.prepare('DELETE FROM uploads WHERE id = ?').run(uploadId);
  }
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (!origin) return next();
    let sameHost = false;
    try {
      sameHost = new URL(origin).host === req.headers.host;
    } catch {
      sameHost = false;
    }
    if (sameHost || getAllowedOrigins().includes(origin)) return next();
    res.status(403).json({ error: 'Cross-origin request blocked.' });
  });

  app.use(express.json({ limit: '16mb' }));
  app.use(cookieParser());
  app.use(attachUser);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'muse-video' });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      appName: 'Muse Video',
      model: { id: MODEL_ID, name: MODEL_NAME, provider: MODEL_PROVIDER },
      providers: PROVIDERS,
      defaultProvider: 'gemini',
      aspectRatios: ASPECT_RATIOS,
      resolutions: RESOLUTIONS,
      durations: DURATIONS,
      costPerSecond: COST_PER_SECOND,
      limits: {
        maxConcurrentPerUser: config.maxConcurrentPerUser,
        dailyLimit: config.dailyLimit,
      },
      auth: {
        googleClientId: config.googleClientId || null,
        devEnabled: config.devAuthEnabled,
      },
    });
  });

  app.get('/api/auth/me', (req, res) => {
    res.json({ user: req.user ?? null });
  });

  app.post('/api/auth/dev', (_req, res) => {
    if (!config.devAuthEnabled) {
      res.status(403).json({ error: 'Local dev sign-in is disabled.' });
      return;
    }
    const user = ensureDevUser();
    createSession(res, user.id);
    res.json({ user });
  });

  app.post('/api/auth/google', async (req, res) => {
    if (!config.googleClientId) {
      throw new HttpError(400, 'Google sign-in is not configured on this server.');
    }
    const credential = (req.body as { credential?: unknown })?.credential;
    if (typeof credential !== 'string' || credential.length < 20) {
      throw new HttpError(400, 'Missing Google credential.');
    }
    try {
      const profile = await verifyGoogleCredential(credential);
      const user = upsertUser(profile);
      createSession(res, user.id);
      res.json({ user });
    } catch (error) {
      throw new HttpError(401, error instanceof Error ? error.message : 'Google sign-in failed.');
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(req, res);
    res.json({ ok: true });
  });

  app.get('/api/account/api-keys', requireAuth, (req, res) => {
    res.json({ keys: getAllApiKeyStatuses(req.user!.id) });
  });

  app.put('/api/account/api-keys/:provider', requireAuth, async (req, res) => {
    const providerId = String(req.params.provider);
    if (!isProviderId(providerId)) throw new HttpError(400, 'Unsupported video provider.');
    const parsed = apiKeySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid API key.');
    }
    const status = await saveProviderKey(req.user!.id, providerId, parsed.data.apiKey);
    res.json(status);
  });

  app.delete('/api/account/api-keys/:provider', requireAuth, (req, res) => {
    const providerId = String(req.params.provider);
    if (!isProviderId(providerId)) throw new HttpError(400, 'Unsupported video provider.');
    getDb().prepare('DELETE FROM api_keys WHERE user_id = ? AND provider = ?').run(req.user!.id, providerId);
    res.json({ ok: true });
  });

  app.get('/api/account/api-key', requireAuth, (req, res) => {
    res.json(getApiKeyStatus(req.user!.id, 'gemini'));
  });

  app.put('/api/account/api-key', requireAuth, async (req, res) => {
    const parsed = apiKeySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid API key.');
    }
    const status = await saveProviderKey(req.user!.id, 'gemini', parsed.data.apiKey);
    res.json(status);
  });

  app.delete('/api/account/api-key', requireAuth, (req, res) => {
    getDb().prepare('DELETE FROM api_keys WHERE user_id = ? AND provider = ?').run(req.user!.id, 'gemini');
    res.json({ ok: true });
  });

  app.delete('/api/account', requireAuth, (req, res) => {
    const db = getDb();
    const userId = req.user!.id;
    const uploads = db.prepare('SELECT file_path FROM uploads WHERE user_id = ?').all(userId) as unknown as Array<{
      file_path: string;
    }>;
    const videos = db
      .prepare(
        'SELECT video_path, export_path FROM generations WHERE user_id = ? AND (video_path IS NOT NULL OR export_path IS NOT NULL)',
      )
      .all(userId) as unknown as Array<{ video_path: string | null; export_path: string | null }>;
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    for (const upload of uploads) removeFileIfExists(upload.file_path);
    for (const video of videos) {
      removeFileIfExists(video.video_path);
      removeExportFile(video.export_path);
    }
    destroySession(req, res);
    res.json({ ok: true });
  });

  app.post('/api/generations', requireAuth, (req, res) => {
    const parsed = generationSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid generation settings.');
    }
    const data = parsed.data;
    let image: ImagePayload | null = null;
    if (data.mode === 'image') {
      if (!data.imageDataUrl) throw new HttpError(400, 'Upload a starting image for image-to-video.');
      image = imageFromDataUrl(data.imageDataUrl);
    }
    const row = createGenerationRecord({
      userId: req.user!.id,
      providerId: data.provider ?? 'gemini',
      mode: data.mode,
      prompt: data.prompt,
      aspectRatio: data.aspectRatio,
      durationSeconds: data.durationSeconds,
      resolution: data.resolution,
      image,
    });
    res.status(201).json({ generation: toClientGeneration(row) });
  });

  app.get('/api/generations', requireAuth, (req, res) => {
    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 50, 1), 100);
    const rows = getDb()
      .prepare('SELECT * FROM generations WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(req.user!.id, limit) as unknown as GenerationRow[];
    res.json({ generations: rows.map(toClientGeneration) });
  });

  app.get('/api/generations/:id', requireAuth, (req, res) => {
    const row = getOwnedGeneration(String(req.params.id), req.user!.id);
    res.json({ generation: toClientGeneration(row) });
  });

  app.post('/api/generations/:id/retry', requireAuth, (req, res) => {
    const original = getOwnedGeneration(String(req.params.id), req.user!.id);
    if (original.status === 'queued' || original.status === 'running') {
      throw new HttpError(409, 'This clip is still rendering.');
    }
    let image: ImagePayload | null = null;
    if (original.mode === 'image') {
      if (!original.upload_id) throw new HttpError(400, 'The original reference image is missing. Upload a new image.');
      const upload = getDb()
        .prepare('SELECT file_path, mime_type FROM uploads WHERE id = ? AND user_id = ?')
        .get(original.upload_id, req.user!.id) as unknown as { file_path: string; mime_type: string } | undefined;
      if (!upload) throw new HttpError(400, 'The original reference image is missing. Upload a new image.');
      const absolute = resolveDataPath(upload.file_path);
      if (!fs.existsSync(absolute)) {
        throw new HttpError(400, 'The original reference image is missing. Upload a new image.');
      }
      const buffer = fs.readFileSync(absolute);
      const mimeType = detectImageType(buffer);
      if (!mimeType) throw new HttpError(400, 'The original reference image could not be read. Upload a new image.');
      image = { buffer, mimeType, ext: mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/png' ? 'png' : 'webp' };
    }
    const row = createGenerationRecord({
      userId: req.user!.id,
      providerId: resolveProviderId(original.provider),
      mode: original.mode,
      prompt: original.prompt,
      aspectRatio: original.aspect_ratio,
      durationSeconds: original.duration_seconds,
      resolution: original.resolution,
      image,
    });
    res.status(201).json({ generation: toClientGeneration(row) });
  });

  app.delete('/api/generations/:id', requireAuth, (req, res) => {
    const row = getOwnedGeneration(String(req.params.id), req.user!.id);
    if (row.status === 'queued' || row.status === 'running') {
      throw new HttpError(409, 'Clips that are still rendering cannot be deleted yet.');
    }
    const db = getDb();
    db.prepare('DELETE FROM generations WHERE id = ? AND user_id = ?').run(row.id, req.user!.id);
    removeFileIfExists(row.video_path);
    removeExportFile(row.export_path);
    removeUploadIfUnreferenced(row.upload_id);
    res.json({ ok: true });
  });

  app.get('/api/generations/:id/media', requireAuth, (req, res, next) => {
    const row = getOwnedGeneration(String(req.params.id), req.user!.id);
    if (row.status !== 'succeeded' || !row.video_path) throw new HttpError(404, 'Video is not available.');
    const absolute = resolveDataPath(row.video_path);
    if (!fs.existsSync(absolute)) throw new HttpError(404, 'Video file is missing.');
    res.setHeader('Content-Type', row.mime_type || 'video/mp4');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(absolute, (error) => {
      if (error) next(error);
    });
  });

  app.get('/api/generations/:id/source', requireAuth, (req, res, next) => {
    const row = getOwnedGeneration(String(req.params.id), req.user!.id);
    if (!row.upload_id) throw new HttpError(404, 'No reference image.');
    const upload = getDb()
      .prepare('SELECT file_path, mime_type FROM uploads WHERE id = ? AND user_id = ?')
      .get(row.upload_id, req.user!.id) as unknown as { file_path: string; mime_type: string } | undefined;
    if (!upload) throw new HttpError(404, 'Reference image is missing.');
    const absolute = resolveDataPath(upload.file_path);
    if (!fs.existsSync(absolute)) throw new HttpError(404, 'Reference image is missing.');
    res.setHeader('Content-Type', upload.mime_type);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(absolute, (error) => {
      if (error) next(error);
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const distDir = path.join(process.cwd(), 'dist');
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('text/plain').send('Muse Video API is running. Start the web app with `npm run dev`.');
    });
  }

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) return;
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error && typeof error === 'object' && 'type' in error && (error as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'That upload is too large. Images must be 8 MB or smaller.' });
      return;
    }
    if (error instanceof SyntaxError && 'status' in error && (error as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Invalid JSON body.' });
      return;
    }
    if (error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'ENOENT') {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    console.error('[api] unhandled error:', error instanceof Error ? error.message : error);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  };
  app.use(errorHandler);

  return app;
}

export function startApp(): express.Express {
  getDb();
  initJobs();
  return createApp();
}

