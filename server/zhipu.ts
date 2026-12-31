import { Agent, fetch as undiciFetch } from 'undici';
import { providerFor, type AspectRatio, type Resolution } from '../src/data/catalog';
import { ProviderError } from './provider-error';

const API_BASE = 'https://open.bigmodel.cn/api/paas/v4';
const agent = new Agent({
  headersTimeout: 60_000,
  bodyTimeout: 60_000,
  connectTimeout: 20_000,
});
const downloadAgent = new Agent({
  headersTimeout: 5 * 60_000,
  bodyTimeout: 5 * 60_000,
  connectTimeout: 20_000,
});

export class ZhipuError extends ProviderError {
  constructor(message: string, status = 502, code = 'zhipu_error') {
    super(message, status, code);
    this.name = 'ZhipuError';
  }
}

export interface ZhipuVideoInput {
  apiKey: string;
  prompt: string;
  image?: { base64: string; mimeType: string } | null;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution: Resolution;
}

export interface ZhipuVideoResult {
  buffer: Buffer;
  mimeType: string;
  providerInteractionId: string | null;
}

interface ZhipuVideoResultItem {
  url?: string;
  cover_image_url?: string;
}

interface ZhipuTaskResponse {
  id?: string;
  request_id?: string;
  task_status?: string;
  video_result?: ZhipuVideoResultItem[] | ZhipuVideoResultItem;
  error?: { code?: string | number; message?: string } | string;
  message?: string;
}

function redact(text: string, apiKey: string): string {
  return apiKey ? text.split(apiKey).join('[redacted]') : text;
}

function friendlyError(status: number, code: string, detail: string): string {
  const lower = detail.toLowerCase();
  if (status === 401 || status === 403 || code === '1001' || code === '1002' || code === '1003' || code === '1004') {
    return 'Your Zhipu API key was rejected. Update it in Settings.';
  }
  if (status === 429 || code === '1302' || code === '1303' || code === '1305' || lower.includes('rate limit') || lower.includes('concurrency')) {
    return 'Zhipu rate limit reached for CogVideoX-Flash. The free model has concurrency limits, so try again in a moment.';
  }
  if (status === 400 || code === '1214' || lower.includes('content') || lower.includes('safety')) {
    return detail
      ? `Zhipu could not generate this clip. ${detail.slice(0, 220)}`
      : 'Zhipu could not generate this clip. Check your prompt and settings.';
  }
  if (status >= 500) {
    return 'CogVideoX-Flash is temporarily unavailable on Zhipu. Try again shortly.';
  }
  return 'CogVideoX-Flash could not generate this clip. Try again.';
}

async function readErrorDetail(response: Awaited<ReturnType<typeof undiciFetch>>): Promise<{ code: string; detail: string }> {
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as { error?: { code?: string | number; message?: string } | string; message?: string };
      if (typeof parsed.error === 'string') return { code: '', detail: parsed.error };
      if (parsed.error) {
        return {
          code: parsed.error.code === undefined ? '' : String(parsed.error.code),
          detail: parsed.error.message || '',
        };
      }
      return { code: '', detail: parsed.message || text.slice(0, 500) };
    } catch {
      return { code: '', detail: text.slice(0, 500) };
    }
  } catch {
    return { code: '', detail: '' };
  }
}

async function zhipuRequest(
  url: string,
  apiKey: string,
  init: { method?: string; body?: string; timeoutMs?: number } = {},
): Promise<Awaited<ReturnType<typeof undiciFetch>>> {
  try {
    return await undiciFetch(url, {
      method: init.method || 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body,
      dispatcher: agent,
      signal: AbortSignal.timeout(init.timeoutMs ?? 60_000),
    });
  } catch (error) {
    const err = error as { name?: string; message?: string };
    if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message || '')) {
      throw new ZhipuError('Zhipu took too long to respond. Try again in a moment.', 504, 'timeout');
    }
    throw new ZhipuError('Could not reach Zhipu. Check the server connection and try again.', 502, 'network');
  }
}

async function throwForResponse(response: Awaited<ReturnType<typeof undiciFetch>>, apiKey: string): Promise<void> {
  if (response.ok) return;
  const { code, detail } = await readErrorDetail(response);
  throw new ZhipuError(friendlyError(response.status, code, redact(detail, apiKey)), response.status, `zhipu_${code || 'http_error'}`);
}

export async function validateZhipuKey(
  apiKey: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (process.env.GEMINI_MOCK === '1') return { ok: true };

  try {
    const response = await zhipuRequest(`${API_BASE}/models`, apiKey, { timeoutMs: 20_000 });
    if (response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return { ok: true };
    }
    const { code, detail } = await readErrorDetail(response);
    if (response.status === 401 || response.status === 403 || ['1001', '1002', '1003', '1004'].includes(code)) {
      return { ok: false, message: 'That Zhipu API key was rejected. Copy it again from Zhipu BigModel.' };
    }
    if (response.status === 429) {
      return { ok: false, message: 'Zhipu rate-limited the validation request. Try again in a moment.' };
    }
    return {
      ok: false,
      message: detail
        ? `Zhipu could not validate this key: ${redact(detail, apiKey).slice(0, 160)}`
        : 'Zhipu could not validate this key right now. Try again shortly.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not reach Zhipu to validate the key.',
    };
  }
}

export function buildZhipuPayload(input: ZhipuVideoInput, includeSize = true): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    model: providerFor('zhipu').modelId,
    prompt: input.prompt,
  };
  if (includeSize) {
    payload.size = input.aspectRatio === '9:16' ? '1080x1920' : '1920x1080';
  }
  if (input.image) {
    payload.image_url = `data:${input.image.mimeType};base64,${input.image.base64}`;
  }
  return payload;
}

function shouldRetryWithoutSize(status: number, detail: string): boolean {
  if (status !== 400 && status !== 422) return false;
  const lower = detail.toLowerCase();
  if (
    lower.includes('size') ||
    lower.includes('resolution') ||
    lower.includes('分辨率') ||
    lower.includes('尺寸')
  ) {
    return true;
  }
  return !(
    lower.includes('prompt') ||
    lower.includes('content') ||
    lower.includes('safety') ||
    lower.includes('image') ||
    lower.includes('base64') ||
    lower.includes('审核') ||
    lower.includes('违规') ||
    lower.includes('敏感') ||
    lower.includes('图片')
  );
}

async function createZhipuTask(apiKey: string, input: ZhipuVideoInput): Promise<ZhipuTaskResponse> {
  for (const includeSize of [true, false]) {
    const response = await zhipuRequest(`${API_BASE}/videos/generations`, apiKey, {
      method: 'POST',
      body: JSON.stringify(buildZhipuPayload(input, includeSize)),
      timeoutMs: 60_000,
    });
    if (response.ok) return (await response.json()) as ZhipuTaskResponse;

    const { code, detail } = await readErrorDetail(response);
    const cleanDetail = redact(detail, apiKey);
    if (includeSize && shouldRetryWithoutSize(response.status, cleanDetail)) continue;
    throw new ZhipuError(
      friendlyError(response.status, code, cleanDetail),
      response.status,
      `zhipu_${code || 'http_error'}`,
    );
  }
  throw new ZhipuError('CogVideoX-Flash could not accept the request. Try again.', 502, 'zhipu_request_failed');
}

function extractTaskError(data: ZhipuTaskResponse): string {
  if (typeof data.error === 'string') return data.error;
  if (data.error?.message) return data.error.message;
  return data.message || '';
}

function extractVideoUrl(data: ZhipuTaskResponse): string | null {
  const raw = data.video_result;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const item of items) {
    if (item && typeof item.url === 'string' && item.url.length > 0) return item.url;
  }
  return null;
}

async function pollTask(apiKey: string, taskId: string): Promise<string> {
  const deadline = Date.now() + 12 * 60_000;
  let consecutiveErrors = 0;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    let response: Awaited<ReturnType<typeof undiciFetch>>;
    try {
      response = await zhipuRequest(`${API_BASE}/async-result/${encodeURIComponent(taskId)}`, apiKey, {
        timeoutMs: 60_000,
      });
    } catch (error) {
      if (error instanceof ZhipuError && error.code === 'network' && consecutiveErrors < 5) {
        consecutiveErrors += 1;
        continue;
      }
      throw error;
    }

    if (!response.ok) {
      if (response.status >= 500 && consecutiveErrors < 5) {
        consecutiveErrors += 1;
        await response.body?.cancel().catch(() => undefined);
        continue;
      }
      await throwForResponse(response, apiKey);
    }
    consecutiveErrors = 0;

    const data = (await response.json()) as ZhipuTaskResponse;
    const status = String(data.task_status || '').toUpperCase();
    if (status === 'SUCCESS') {
      const url = extractVideoUrl(data);
      if (!url) {
        throw new ZhipuError('Zhipu finished without returning a video. Try again with a different prompt.', 502, 'no_video');
      }
      return url;
    }
    if (status === 'FAIL' || status === 'FAILED') {
      const detail = redact(extractTaskError(data), apiKey);
      throw new ZhipuError(
        detail
          ? `Zhipu could not generate this clip. ${detail.slice(0, 220)}`
          : 'CogVideoX-Flash could not finish this generation. Try a different prompt.',
        502,
        'task_failed',
      );
    }
    if (status && !['PROCESSING', 'QUEUED', 'PENDING', 'RUNNING'].includes(status)) {
      throw new ZhipuError(`Zhipu returned an unexpected task status (${status.slice(0, 40)}). Try again.`, 502, 'bad_status');
    }
  }
  throw new ZhipuError(
    'CogVideoX-Flash is taking longer than expected. Free generations can queue during busy periods — try again later.',
    504,
    'poll_timeout',
  );
}

async function downloadVideo(url: string): Promise<Buffer> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ZhipuError('Zhipu returned an unexpected video address. Try again.', 502, 'bad_url');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ZhipuError('Zhipu returned an unexpected video address. Try again.', 502, 'bad_url');
  }

  try {
    const response = await undiciFetch(parsed, {
      dispatcher: downloadAgent,
      signal: AbortSignal.timeout(5 * 60_000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new ZhipuError('Could not download the finished video from Zhipu. Try again.', 502, 'download_failed');
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1_000) {
      throw new ZhipuError('Zhipu returned an empty video. Try again.', 502, 'empty_video');
    }
    return buffer;
  } catch (error) {
    if (error instanceof ZhipuError) throw error;
    throw new ZhipuError('Could not download the finished video from Zhipu. Try again.', 502, 'download_failed');
  }
}

export async function generateZhipuVideo(input: ZhipuVideoInput): Promise<ZhipuVideoResult> {
  if (process.env.GEMINI_MOCK === '1') {
    const { generateMockVideo } = await import('./mock-video');
    return generateMockVideo('mock_zhipu');
  }

  const { apiKey } = input;
  const task = await createZhipuTask(apiKey, input);
  const taskId = typeof task.id === 'string' ? task.id : null;
  if (!taskId) {
    throw new ZhipuError('Zhipu did not return a task ID. Try again.', 502, 'no_task_id');
  }

  const url = await pollTask(apiKey, taskId);
  const buffer = await downloadVideo(url);
  return { buffer, mimeType: 'video/mp4', providerInteractionId: taskId };
}
