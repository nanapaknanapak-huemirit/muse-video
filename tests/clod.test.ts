import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

vi.mock('undici', () => ({
  Agent: class {},
  fetch: fetchMock,
}));

import { buildClodPayload, generateClodVideo, validateClodKey, type ClodVideoInput } from '../server/clod';

const baseInput: ClodVideoInput = {
  apiKey: 'clod-test-key',
  prompt: 'A slow dolly through a neon-lit alley.',
  aspectRatio: '16:9',
  durationSeconds: 5,
  resolution: '720p',
};

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
    body: { cancel: async () => undefined },
  };
}

function bytesResponse(status: number, size: number) {
  return {
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () => new Uint8Array(size).buffer,
    body: { cancel: async () => undefined },
  };
}

describe('CLōD payload', () => {
  it('matches the LTX 2.5 video request shape', () => {
    expect(buildClodPayload(baseInput)).toEqual({
      model: 'clod/ltx-2p5',
      prompt: baseInput.prompt,
      seconds: 5,
      aspect_ratio: '16:9',
      generate_audio: true,
    });
  });

  it('maps vertical output, duration and a starting image', () => {
    expect(
      buildClodPayload({
        ...baseInput,
        aspectRatio: '9:16',
        durationSeconds: 10,
        image: { base64: 'YWJj', mimeType: 'image/png' },
      }),
    ).toEqual({
      model: 'clod/ltx-2p5',
      prompt: baseInput.prompt,
      seconds: 10,
      aspect_ratio: '9:16',
      generate_audio: true,
      image: 'data:image/png;base64,YWJj',
    });
  });
});

describe('CLōD video adapter', () => {
  beforeEach(() => {
    delete process.env.GEMINI_MOCK;
    fetchMock.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('validates a key through the videos endpoint', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { object: 'list', data: [] }));

    await expect(validateClodKey('clod-test-key')).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[0][0].toString()).toBe('https://api.clod.io/v1/videos?limit=1');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer clod-test-key');
  });

  it('reports a rejected key', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, { error: { code: 'invalid_api_key', message: 'Invalid API key' } }),
    );

    await expect(validateClodKey('clod-bad-key')).resolves.toEqual({
      ok: false,
      message: 'That CLōD API key was rejected. Copy it again from CLōD.',
    });
  });

  it('creates a job, polls until completion and downloads the signed video', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { id: 'video_123', status: 'queued' }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'video_123', status: 'in_progress' }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          id: 'video_123',
          status: 'completed',
          download_url: 'https://cdn.clod.io/video_123.mp4?sig=abc',
        }),
      )
      .mockResolvedValueOnce(bytesResponse(200, 2048));

    const pending = generateClodVideo({ ...baseInput, durationSeconds: 10, idempotencyKey: 'gen-123' });
    await vi.advanceTimersByTimeAsync(4_000);
    await vi.advanceTimersByTimeAsync(4_000);
    const result = await pending;

    expect(result).toMatchObject({ mimeType: 'video/mp4', providerInteractionId: 'video_123' });
    expect(result.buffer.length).toBe(2048);

    const createCall = fetchMock.mock.calls[0];
    expect(createCall[0].toString()).toBe('https://api.clod.io/v1/videos');
    expect(createCall[1].method).toBe('POST');
    expect(createCall[1].headers.Authorization).toBe('Bearer clod-test-key');
    expect(createCall[1].headers['Idempotency-Key']).toBe('gen-123');
    expect(JSON.parse(createCall[1].body as string)).toEqual({
      model: 'clod/ltx-2p5',
      prompt: baseInput.prompt,
      seconds: 10,
      aspect_ratio: '16:9',
      generate_audio: true,
    });

    expect(fetchMock.mock.calls[1][0].toString()).toBe('https://api.clod.io/v1/videos/video_123');
    expect(fetchMock.mock.calls[2][0].toString()).toBe('https://api.clod.io/v1/videos/video_123');
    expect(fetchMock.mock.calls[3][0].toString()).toBe('https://cdn.clod.io/video_123.mp4?sig=abc');
    expect(fetchMock.mock.calls[3][1].headers).toEqual({});
  });

  it('falls back to the authenticated content endpoint when no signed URL is present', async () => {
    vi.useRealTimers();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { id: 'video_456', status: 'completed' }))
      .mockResolvedValueOnce(bytesResponse(200, 4096));

    const result = await generateClodVideo(baseInput);

    expect(result).toMatchObject({ mimeType: 'video/mp4', providerInteractionId: 'video_456' });
    expect(result.buffer.length).toBe(4096);
    expect(fetchMock.mock.calls[1][0].toString()).toBe('https://api.clod.io/v1/videos/video_456/content');
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer clod-test-key');
  });

  it('explains when the daily free allowance is used up', async () => {
    vi.useRealTimers();
    fetchMock.mockResolvedValueOnce(
      jsonResponse(429, {
        error: { code: 'free_requests_exhausted', message: 'Free daily allowance is used up' },
      }),
    );

    await expect(generateClodVideo(baseInput)).rejects.toThrow(/free CLōD videos/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
