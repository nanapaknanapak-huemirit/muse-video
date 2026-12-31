import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

const TEST_KEY = 'AIzaSyMockTestKey1234';
const TEST_ZHIPU_KEY = 'zhipu-mock-test-key-5678';
const TEST_CLOD_KEY = 'clod-mock-test-key-9012';
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_WEBP_DATA_URL = `data:image/webp;base64,${Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ').toString('base64')}`;

let app: Express;
let tmpDir: string;
let agent: ReturnType<typeof request.agent>;
let userId: string;

async function waitForGeneration(id: string, timeoutMs = 5000): Promise<Record<string, unknown>> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const response = await agent.get(`/api/generations/${id}`).expect(200);
    const generation = response.body.generation as Record<string, unknown>;
    if (generation.status === 'succeeded' || generation.status === 'failed') return generation;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`Timed out waiting for generation ${id}`);
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-video-test-'));
  process.env.NODE_ENV = 'test';
  process.env.DATA_DIR = tmpDir;
  process.env.GEMINI_MOCK = '1';
  process.env.MOCK_DELAY_MS = '25';
  process.env.MAX_CONCURRENT_JOBS_PER_USER = '2';
  process.env.DAILY_GENERATION_LIMIT = '100';
  process.env.KEY_ENCRYPTION_SECRET = 'test-only-encryption-secret';

  const { createApp } = await import('../server/app');
  const { initJobs } = await import('../server/jobs');

  app = createApp();
  initJobs();

  agent = request.agent(app);
  const login = await agent.post('/api/auth/dev').send({}).expect(200);
  userId = login.body.user.id as string;

  await agent
    .put('/api/account/api-key')
    .send({ apiKey: TEST_KEY })
    .expect(200);
});

afterAll(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Muse Video API', () => {
  it('exposes public health and config without secrets', async () => {
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body).toEqual({ ok: true, service: 'muse-video' });

    const response = await request(app).get('/api/config').expect(200);
    expect(response.body.model.id).toBe('gemini-omni-1.2-flash');
    expect(response.body.defaultProvider).toBe('gemini');
    expect(response.body.providers.map((provider: { id: string }) => provider.id)).toEqual([
      'gemini',
      'zhipu',
      'clod',
    ]);
    expect(response.body.providers.find((provider: { id: string }) => provider.id === 'zhipu')).toMatchObject({
      modelId: 'cogvideox-flash',
      free: true,
      audio: false,
      durations: [5],
      resolutions: ['1080p'],
      maxPromptLength: 512,
    });
    expect(response.body.providers.find((provider: { id: string }) => provider.id === 'clod')).toMatchObject({
      modelId: 'clod/ltx-2p5',
      free: true,
      freeDailyLimit: 3,
      audio: true,
      durations: [5, 10],
      resolutions: ['720p'],
      maxPromptLength: 2000,
    });
    expect(response.body.durations).toEqual([5, 10, 15]);
    expect(response.body.resolutions).toEqual(['360p', '720p', '1080p']);
    expect(response.body.auth.devEnabled).toBe(true);
    expect(response.body.auth.googleClientId).toBeNull();
    expect(JSON.stringify(response.body)).not.toContain(TEST_KEY);
    expect(JSON.stringify(response.body)).not.toContain('test-only-encryption-secret');
  });

  it('requires authentication for private endpoints', async () => {
    const visitor = request(app);
    await visitor.get('/api/generations').expect(401);
    await visitor.get('/api/account/api-key').expect(401);
    await visitor.get('/api/account/api-keys').expect(401);
    await visitor.put('/api/account/api-keys/zhipu').send({ apiKey: TEST_ZHIPU_KEY }).expect(401);
    await visitor.post('/api/generations').send({}).expect(401);

    const me = await visitor.get('/api/auth/me').expect(200);
    expect(me.body.user).toBeNull();
  });

  it('blocks cross-origin mutations', async () => {
    const response = await agent
      .post('/api/generations')
      .set('Origin', 'https://evil.example')
      .send({
        mode: 'text',
        prompt: 'A boat drifting across a quiet lake',
        aspectRatio: '16:9',
        durationSeconds: 5,
        resolution: '720p',
      })
      .expect(403);
    expect(response.body.error).toMatch(/cross-origin/i);
  });

  it('stores the Gemini key encrypted and never returns it', async () => {
    const status = await agent.get('/api/account/api-key').expect(200);
    expect(status.body).toMatchObject({ connected: true, last4: '1234' });
    expect(JSON.stringify(status.body)).not.toContain(TEST_KEY);

    const { getDb } = await import('../server/db');
    const row = getDb()
      .prepare('SELECT encrypted_key, last4 FROM api_keys WHERE user_id = ?')
      .get(userId) as { encrypted_key: string; last4: string };
    expect(row.last4).toBe('1234');
    expect(row.encrypted_key).not.toContain(TEST_KEY);
    expect(row.encrypted_key.startsWith('v1.')).toBe(true);
  });

  it('stores provider keys separately and validates provider input rules', async () => {
    const saveZhipu = await agent
      .put('/api/account/api-keys/zhipu')
      .send({ apiKey: TEST_ZHIPU_KEY })
      .expect(200);
    expect(saveZhipu.body).toMatchObject({ connected: true, last4: '5678' });
    expect(JSON.stringify(saveZhipu.body)).not.toContain(TEST_ZHIPU_KEY);

    const list = await agent.get('/api/account/api-keys').expect(200);
    expect(list.body.keys.gemini).toMatchObject({ connected: true, last4: '1234' });
    expect(list.body.keys.zhipu).toMatchObject({ connected: true, last4: '5678' });
    expect(JSON.stringify(list.body)).not.toContain(TEST_KEY);
    expect(JSON.stringify(list.body)).not.toContain(TEST_ZHIPU_KEY);

    const { getDb } = await import('../server/db');
    const rows = getDb()
      .prepare('SELECT provider, encrypted_key, last4 FROM api_keys WHERE user_id = ? ORDER BY provider')
      .all(userId) as Array<{ provider: string; encrypted_key: string; last4: string }>;
    expect(rows.map((row) => row.provider)).toEqual(['gemini', 'zhipu']);
    expect(rows.every((row) => row.encrypted_key.startsWith('v1.'))).toBe(true);

    await agent.put('/api/account/api-keys/unknown').send({ apiKey: TEST_ZHIPU_KEY }).expect(400);
    await agent.delete('/api/account/api-keys/gemini').expect(200);
    const afterGeminiDelete = await agent.get('/api/account/api-keys').expect(200);
    expect(afterGeminiDelete.body.keys.gemini).toEqual({ connected: false });
    expect(afterGeminiDelete.body.keys.zhipu).toMatchObject({ connected: true, last4: '5678' });
    await agent.get('/api/account/api-key').expect(200).expect((res) => {
      expect(res.body).toEqual({ connected: false });
    });

    await agent.put('/api/account/api-key').send({ apiKey: TEST_KEY }).expect(200);

    const base = {
      provider: 'zhipu',
      mode: 'text',
      prompt: 'A paper boat drifting down a rain-soaked street',
      aspectRatio: '16:9',
      durationSeconds: 5,
      resolution: '1080p',
    };
    await agent.post('/api/generations').send({ ...base, durationSeconds: 10 }).expect(400);
    await agent.post('/api/generations').send({ ...base, resolution: '720p' }).expect(400);
    await agent.post('/api/generations').send({ ...base, prompt: 'x'.repeat(513) }).expect(400);
    await agent.post('/api/generations').send({ ...base, provider: 'unknown' }).expect(400);
    await agent
      .post('/api/generations')
      .send({ ...base, mode: 'image', imageDataUrl: TINY_WEBP_DATA_URL })
      .expect(400);
  });

  it('validates API keys and generation inputs', async () => {
    await agent.put('/api/account/api-key').send({ apiKey: 'short' }).expect(400);

    const base = {
      mode: 'text',
      prompt: 'A paper boat drifting down a rain-soaked street',
      aspectRatio: '16:9',
      durationSeconds: 5,
      resolution: '720p',
    };

    await agent.post('/api/generations').send({ ...base, prompt: 'hi' }).expect(400);
    await agent.post('/api/generations').send({ ...base, durationSeconds: 8 }).expect(400);
    await agent.post('/api/generations').send({ ...base, mode: 'image' }).expect(400);
    await agent
      .post('/api/generations')
      .send({ ...base, mode: 'image', imageDataUrl: 'data:image/png;base64,bm90LWFuLWltYWdl' })
      .expect(400);
  });

  it('runs a text-to-video generation through the mock provider', async () => {
    const create = await agent
      .post('/api/generations')
      .send({
        mode: 'text',
        prompt: 'A neon-lit samurai walking through rainy Tokyo streets at night',
        aspectRatio: '16:9',
        durationSeconds: 5,
        resolution: '720p',
      })
      .expect(201);

    const created = create.body.generation;
    expect(['queued', 'running']).toContain(created.status);
    expect(created.videoUrl).toBeNull();
    expect(created.estimatedCostUsd).toBeCloseTo(0.35, 5);

    const finished = await waitForGeneration(created.id as string);
    expect(finished.status).toBe('succeeded');
    expect(finished.videoUrl).toBe(`/api/generations/${created.id}/media`);
    expect(finished.errorMessage).toBeNull();

    const media = await agent
      .get(finished.videoUrl as string)
      .set('Range', 'bytes=0-99')
      .expect(206)
      .expect('Content-Type', /video\/mp4/);
    expect(media.headers['content-range']).toMatch(/^bytes 0-99\//);

    const list = await agent.get('/api/generations?limit=10').expect(200);
    expect(list.body.generations.some((item: { id: string }) => item.id === created.id)).toBe(true);
  });

  it('runs an image-to-video generation and serves the source frame', async () => {
    const create = await agent
      .post('/api/generations')
      .send({
        mode: 'image',
        prompt: 'Slow cinematic push-in on the subject with soft window light',
        aspectRatio: '9:16',
        durationSeconds: 10,
        resolution: '360p',
        imageDataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
      })
      .expect(201);

    const created = create.body.generation;
    expect(created.mode).toBe('image');
    expect(created.sourceImageUrl).toBe(`/api/generations/${created.id}/source`);
    expect(created.estimatedCostUsd).toBeCloseTo(0.23, 5);

    const finished = await waitForGeneration(created.id as string);
    expect(finished.status).toBe('succeeded');
    expect(finished.aspectRatio).toBe('9:16');

    await agent.get(finished.sourceImageUrl as string).expect(200).expect('Content-Type', /image\/png/);
  });

  it('runs free Zhipu text and image generations and retries on the same provider', async () => {
    const create = await agent
      .post('/api/generations')
      .send({
        provider: 'zhipu',
        mode: 'text',
        prompt: 'A paper lantern drifting over a misty lake at dawn',
        aspectRatio: '16:9',
        durationSeconds: 5,
        resolution: '1080p',
      })
      .expect(201);

    const created = create.body.generation;
    expect(created.provider).toBe('zhipu');
    expect(created.estimatedCostUsd).toBe(0);
    expect(['queued', 'running']).toContain(created.status);

    const finished = await waitForGeneration(created.id as string);
    expect(finished.status).toBe('succeeded');
    expect(finished.provider).toBe('zhipu');
    expect(finished.estimatedCostUsd).toBe(0);

    const retry = await agent.post(`/api/generations/${created.id}/retry`).send({}).expect(201);
    expect(retry.body.generation.provider).toBe('zhipu');
    expect(retry.body.generation.estimatedCostUsd).toBe(0);
    const retriedFinished = await waitForGeneration(retry.body.generation.id as string);
    expect(retriedFinished.status).toBe('succeeded');

    const imageCreate = await agent
      .post('/api/generations')
      .send({
        provider: 'zhipu',
        mode: 'image',
        prompt: 'Slow orbit around the subject with soft morning light',
        aspectRatio: '9:16',
        durationSeconds: 5,
        resolution: '1080p',
        imageDataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
      })
      .expect(201);
    const imageFinished = await waitForGeneration(imageCreate.body.generation.id as string);
    expect(imageFinished.status).toBe('succeeded');
    expect(imageFinished.provider).toBe('zhipu');
    await agent
      .get(imageFinished.sourceImageUrl as string)
      .expect(200)
      .expect('Content-Type', /image\/png/);
  });

  it('stores a CLōD key and runs free LTX 2.5 text and image generations', async () => {
    const save = await agent
      .put('/api/account/api-keys/clod')
      .send({ apiKey: TEST_CLOD_KEY })
      .expect(200);
    expect(save.body).toMatchObject({ connected: true, last4: '9012' });
    expect(JSON.stringify(save.body)).not.toContain(TEST_CLOD_KEY);

    const list = await agent.get('/api/account/api-keys').expect(200);
    expect(list.body.keys.clod).toMatchObject({ connected: true, last4: '9012' });
    expect(JSON.stringify(list.body)).not.toContain(TEST_CLOD_KEY);

    const base = {
      provider: 'clod',
      mode: 'text',
      prompt: 'A paper lantern drifting over a misty lake at dawn',
      aspectRatio: '16:9',
      durationSeconds: 5,
      resolution: '720p',
    };
    await agent.post('/api/generations').send({ ...base, durationSeconds: 15 }).expect(400);
    await agent.post('/api/generations').send({ ...base, resolution: '1080p' }).expect(400);
    await agent.post('/api/generations').send({ ...base, prompt: 'x'.repeat(2001) }).expect(400);
    await agent
      .post('/api/generations')
      .send({ ...base, mode: 'image', imageDataUrl: TINY_WEBP_DATA_URL })
      .expect(400);

    const create = await agent
      .post('/api/generations')
      .send({ ...base, durationSeconds: 10 })
      .expect(201);
    const created = create.body.generation;
    expect(created.provider).toBe('clod');
    expect(created.estimatedCostUsd).toBe(0);
    const finished = await waitForGeneration(created.id as string);
    expect(finished.status).toBe('succeeded');
    expect(finished.provider).toBe('clod');
    expect(finished.durationSeconds).toBe(10);

    const retry = await agent.post(`/api/generations/${created.id}/retry`).send({}).expect(201);
    expect(retry.body.generation.provider).toBe('clod');
    const retriedFinished = await waitForGeneration(retry.body.generation.id as string);
    expect(retriedFinished.status).toBe('succeeded');

    const imageCreate = await agent
      .post('/api/generations')
      .send({
        ...base,
        mode: 'image',
        prompt: 'Slow orbit around the subject with soft morning light',
        aspectRatio: '9:16',
        durationSeconds: 5,
        resolution: '720p',
        imageDataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
      })
      .expect(201);
    const imageFinished = await waitForGeneration(imageCreate.body.generation.id as string);
    expect(imageFinished.status).toBe('succeeded');
    expect(imageFinished.provider).toBe('clod');
    await agent
      .get(imageFinished.sourceImageUrl as string)
      .expect(200)
      .expect('Content-Type', /image\/png/);
  });

  it('retries a generation as a fresh job and deletes clips', async () => {
    const original = await agent
      .post('/api/generations')
      .send({
        mode: 'text',
        prompt: 'A vintage train crossing a snowy mountain bridge at sunrise',
        aspectRatio: '16:9',
        durationSeconds: 5,
        resolution: '1080p',
      })
      .expect(201);

    await waitForGeneration(original.body.generation.id as string);

    const retry = await agent.post(`/api/generations/${original.body.generation.id}/retry`).send({}).expect(201);
    const retried = retry.body.generation;
    expect(retried.id).not.toBe(original.body.generation.id);
    expect(retried.prompt).toBe(original.body.generation.prompt);
    expect(retried.resolution).toBe('1080p');
    expect(retried.provider).toBe('gemini');
    expect(['queued', 'running']).toContain(retried.status);

    await waitForGeneration(retried.id as string);

    await agent.delete(`/api/generations/${original.body.generation.id}`).expect(200);
    await agent.get(`/api/generations/${original.body.generation.id}`).expect(404);
    await agent.delete(`/api/generations/${retried.id}`).expect(200);
    await agent.get(`/api/generations/${retried.id}`).expect(404);
  });

  it('removes the key and deletes the account with its sessions and clips', async () => {
    const create = await agent
      .post('/api/generations')
      .send({
        mode: 'text',
        prompt: 'A lone lighthouse in a storm, waves crashing against the rocks',
        aspectRatio: '16:9',
        durationSeconds: 5,
        resolution: '720p',
      })
      .expect(201);
    const finished = await waitForGeneration(create.body.generation.id as string);
    expect(finished.status).toBe('succeeded');

    const removeKey = await agent.delete('/api/account/api-key').expect(200);
    expect(removeKey.body).toEqual({ ok: true });
    const status = await agent.get('/api/account/api-key').expect(200);
    expect(status.body).toEqual({ connected: false });

    await agent.delete('/api/account').expect(200);
    await agent.get('/api/auth/me').expect(200).expect((res) => {
      expect(res.body.user).toBeNull();
    });
    await agent.get('/api/generations').expect(401);
  });
});
