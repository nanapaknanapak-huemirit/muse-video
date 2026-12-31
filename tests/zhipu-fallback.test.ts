import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

vi.mock('undici', () => ({
  Agent: class {},
  fetch: fetchMock,
}));

import { generateZhipuVideo } from '../server/zhipu';

const input = {
  apiKey: 'zhipu-test-key',
  prompt: 'A slow dolly through a neon-lit alley.',
  aspectRatio: '16:9' as const,
  durationSeconds: 5,
  resolution: '1080p' as const,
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

describe('Zhipu compatibility fallback', () => {
  beforeEach(() => {
    delete process.env.GEMINI_MOCK;
    fetchMock.mockReset();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('retries without size when Zhipu rejects the optional field', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(400, { error: { code: '1210', message: 'Invalid parameter: size is not supported' } }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { id: 'task-1', task_status: 'PROCESSING' }))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          id: 'task-1',
          task_status: 'SUCCESS',
          video_result: [{ url: 'https://cdn.example.com/video.mp4' }],
        }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        arrayBuffer: async () => new Uint8Array(2048).buffer,
        body: { cancel: async () => undefined },
      });

    const pending = generateZhipuVideo(input);
    await vi.advanceTimersByTimeAsync(4_000);
    const result = await pending;

    expect(result).toMatchObject({ mimeType: 'video/mp4', providerInteractionId: 'task-1' });
    expect(result.buffer.length).toBe(2048);

    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(firstBody).toMatchObject({ model: 'cogvideox-flash', size: '1920x1080' });
    expect(firstBody).not.toHaveProperty('duration');
    expect(secondBody).toEqual({ model: 'cogvideox-flash', prompt: input.prompt });
    expect(fetchMock.mock.calls[2][0].toString()).toBe('https://open.bigmodel.cn/api/paas/v4/async-result/task-1');
    expect(fetchMock.mock.calls[3][0].toString()).toBe('https://cdn.example.com/video.mp4');
  });

  it('does not retry a content-safety rejection', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, { error: { code: '1301', message: 'Content violates safety policy' } }),
    );

    await expect(generateZhipuVideo(input)).rejects.toThrow(/could not generate this clip|safety/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
