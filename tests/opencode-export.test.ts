import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import {
  buildClipsResult,
  buildShowResult,
  findExportClip,
  listExportClips,
  OPENCODE_MAX_MEDIA_BYTES,
} from '../.opencode/muse-video/lib';

const TEST_KEY = 'AIzaSyMockTestKey1234';

let rootDir: string;
let dataDir: string;
let exportDir: string;
let app: Express;
let agent: ReturnType<typeof request.agent>;
let exportClipForOpenCode: typeof import('../server/opencode-export')['exportClipForOpenCode'];
let buildExportBasename: typeof import('../server/opencode-export')['buildExportBasename'];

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

async function createClip(prompt: string): Promise<Record<string, unknown>> {
  const created = await agent
    .post('/api/generations')
    .send({
      provider: 'gemini',
      mode: 'text',
      prompt,
      aspectRatio: '16:9',
      durationSeconds: 5,
      resolution: '720p',
    })
    .expect(201);
  const id = created.body.generation.id as string;
  const generation = await waitForGeneration(id);
  expect(generation.status).toBe('succeeded');
  return generation;
}

beforeAll(async () => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-video-opencode-'));
  dataDir = path.join(rootDir, 'data');
  exportDir = path.join(rootDir, 'export');

  process.env.NODE_ENV = 'test';
  process.env.DATA_DIR = dataDir;
  process.env.OPENCODE_EXPORT_DIR = exportDir;
  process.env.GEMINI_MOCK = '1';
  process.env.MOCK_DELAY_MS = '25';
  process.env.MAX_CONCURRENT_JOBS_PER_USER = '2';
  process.env.DAILY_GENERATION_LIMIT = '100';
  process.env.KEY_ENCRYPTION_SECRET = 'test-only-encryption-secret';

  const { createApp } = await import('../server/app');
  const { initJobs } = await import('../server/jobs');
  const exporter = await import('../server/opencode-export');
  exportClipForOpenCode = exporter.exportClipForOpenCode;
  buildExportBasename = exporter.buildExportBasename;

  app = createApp();
  initJobs();

  agent = request.agent(app);
  await agent.post('/api/auth/dev').send({}).expect(200);
  await agent.put('/api/account/api-key').send({ apiKey: TEST_KEY }).expect(200);
});

afterAll(() => {
  fs.rmSync(rootDir, { recursive: true, force: true });
});

describe('OpenCode export', () => {
  it('copies a finished clip with a readable name and sidecar and exposes localVideoPath', async () => {
    const generation = await createClip('A calm ocean at dawn with slow waves');
    const localVideoPath = generation.localVideoPath as string;

    expect(localVideoPath).toBeTruthy();
    expect(path.dirname(localVideoPath)).toBe(exportDir);
    const basename = path.basename(localVideoPath);
    expect(basename).toMatch(/^\d{8}-\d{6}-gemini-a-calm-ocean-at-dawn-with-slow-waves-[a-z0-9]{8}\.mp4$/);
    expect(fs.existsSync(localVideoPath)).toBe(true);

    const sidecarPath = localVideoPath.replace(/\.mp4$/, '.json');
    expect(fs.existsSync(sidecarPath)).toBe(true);
    const sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
    expect(sidecar).toMatchObject({
      id: generation.id,
      provider: 'gemini',
      model: 'gemini-omni-1.2-flash',
      mode: 'text',
      prompt: 'A calm ocean at dawn with slow waves',
      aspectRatio: '16:9',
      durationSeconds: 5,
      resolution: '720p',
      mimeType: 'video/mp4',
      file: basename,
      path: localVideoPath,
    });
    expect(sidecar.bytes).toBe(fs.statSync(localVideoPath).size);

    const media = await agent.get(`/api/generations/${generation.id as string}/media`).expect(200);
    expect(media.headers['content-type']).toContain('video/mp4');
  });

  it('builds deterministic export names', () => {
    expect(
      buildExportBasename({
        generationId: 'gen_1234abcd-5678',
        provider: 'zhipu',
        prompt: 'Café lights — night rain!',
        completedAt: '2027-01-01T10:15:00.123Z',
      }),
    ).toBe('20270101-101500-zhipu-cafe-lights-night-rain-1234abcd');
  });

  it('skips clips larger than the 20 MiB inline media limit', async () => {
    const before = fs.existsSync(exportDir) ? fs.readdirSync(exportDir).length : 0;
    const result = exportClipForOpenCode({
      buffer: Buffer.alloc(OPENCODE_MAX_MEDIA_BYTES + 1),
      mimeType: 'video/mp4',
      completedAt: '2027-01-01T10:15:00.000Z',
      generation: {
        id: 'gen_big_clip',
        user_id: 'user',
        upload_id: null,
        provider: 'gemini',
        model: 'gemini-omni-1.2-flash',
        mode: 'text',
        prompt: 'Too large',
        aspect_ratio: '16:9',
        duration_seconds: 5,
        resolution: '1080p',
        status: 'running',
        video_path: 'videos/gen_big_clip.mp4',
        export_path: null,
        mime_type: 'video/mp4',
        provider_interaction_id: null,
        error_message: null,
        estimated_cost_usd: 0,
        created_at: '2027-01-01T10:14:00.000Z',
        started_at: null,
        completed_at: null,
      },
    });
    expect(result).toBeNull();
    const after = fs.existsSync(exportDir) ? fs.readdirSync(exportDir).length : 0;
    expect(after).toBe(before);
  });

  it('lists finished clips and the newest path through the CLI', async () => {
    const generation = await createClip('A red kite over snowy hills');
    const script = path.join(process.cwd(), 'scripts', 'opencode-clips.mjs');
    const env = { ...process.env, DATA_DIR: dataDir };

    const latest = execFileSync(process.execPath, [script, 'latest'], { env, encoding: 'utf8' }).trim();
    expect(latest).toBe(generation.localVideoPath);

    const json = JSON.parse(
      execFileSync(process.execPath, [script, 'list', '--json', '--limit', '5'], { env, encoding: 'utf8' }),
    ) as Array<Record<string, unknown>>;
    expect(json.length).toBeGreaterThan(0);
    expect(json.some((clip) => clip.id === generation.id && clip.exists === true)).toBe(true);
    expect(json[0]).toMatchObject({ exported: true, path: expect.stringContaining(exportDir) });
  });

  it('summarizes clips and builds video file tool results for the OpenCode plugin', async () => {
    const generation = await createClip('A lantern drifting down a quiet river');
    const clips = listExportClips(exportDir, 10);
    expect(clips.length).toBeGreaterThan(0);
    expect(findExportClip(exportDir)?.id).toBe(generation.id);
    expect(findExportClip(exportDir, generation.id as string)?.id).toBe(generation.id);
    expect(findExportClip(exportDir, 'lantern drifting')?.id).toBe(generation.id);

    const listed = buildClipsResult(exportDir, 3);
    expect(listed.content[0].text).toContain(generation.localVideoPath as string);
    expect((listed.metadata as { clips: unknown[] }).clips.length).toBeGreaterThan(0);

    const shown = buildShowResult(exportDir);
    expect(shown.content[0]).toMatchObject({ type: 'text' });
    expect(shown.content[1]).toMatchObject({
      type: 'file',
      mime: 'video/mp4',
      name: path.basename(generation.localVideoPath as string),
    });
    expect((shown.content[1] as { uri: string }).uri).toBe(`file://${generation.localVideoPath as string}`);
  });

  it('explains the 20 MiB limit when showing an oversized export', () => {
    const bigDir = path.join(rootDir, 'big-export');
    fs.mkdirSync(bigDir, { recursive: true });
    const bigFile = path.join(bigDir, 'big.mp4');
    fs.writeFileSync(bigFile, Buffer.alloc(0));
    fs.truncateSync(bigFile, OPENCODE_MAX_MEDIA_BYTES + 1);
    fs.writeFileSync(
      path.join(bigDir, 'big.json'),
      JSON.stringify({
        id: 'gen_big',
        provider: 'gemini',
        model: 'gemini-omni-1.2-flash',
        mode: 'text',
        prompt: 'Too large',
        aspectRatio: '16:9',
        durationSeconds: 15,
        resolution: '1080p',
        createdAt: '2027-01-01T10:00:00.000Z',
        completedAt: '2027-01-01T10:01:00.000Z',
        estimatedCostUsd: 0,
        bytes: OPENCODE_MAX_MEDIA_BYTES + 1,
        mimeType: 'video/mp4',
        file: 'big.mp4',
        path: bigFile,
      }),
    );
    const result = buildShowResult(bigDir);
    expect(result.content).toHaveLength(1);
    expect(result.content[0]).toMatchObject({ type: 'text' });
    expect((result.content[0] as { text: string }).text).toContain('20 MiB');
  });

  it('deletes the exported file and sidecar when a clip is deleted', async () => {
    const generation = await createClip('A paper boat in a puddle');
    const localVideoPath = generation.localVideoPath as string;
    const sidecarPath = localVideoPath.replace(/\.mp4$/, '.json');
    expect(fs.existsSync(localVideoPath)).toBe(true);
    expect(fs.existsSync(sidecarPath)).toBe(true);

    await agent.delete(`/api/generations/${generation.id as string}`).expect(200);
    expect(fs.existsSync(localVideoPath)).toBe(false);
    expect(fs.existsSync(sidecarPath)).toBe(false);
  });

  it('deletes exported files when the account is deleted', async () => {
    const generation = await createClip('Snow falling on a warm window');
    const localVideoPath = generation.localVideoPath as string;
    const sidecarPath = localVideoPath.replace(/\.mp4$/, '.json');

    await agent.delete('/api/account').expect(200);
    expect(fs.existsSync(localVideoPath)).toBe(false);
    expect(fs.existsSync(sidecarPath)).toBe(false);
  });
});
