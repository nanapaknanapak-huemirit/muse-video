import { Agent, fetch as undiciFetch } from 'undici';
import { providerFor, type AspectRatio, type Resolution } from '../src/data/catalog';
import { ProviderError } from './provider-error';

export const CLOD_API_BASE = 'https://api.clod.io/v1';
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

export class ClodError extends ProviderError {
  constructor(message: string, status = 502, code = 'clod_error') {
    super(message, status, code);
    this.name = 'ClodError';
  }
}

export interface ClodVideoInput {
  apiKey: string;
  prompt: string;
  image?: { base64: string; mimeType: string } | null;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution: Resolution;
  idempotencyKey?: string;
}

export interface ClodVideoResult {
  buffer: Buffer;
  mimeType: string;
  providerInteractionId: string | null;
}

interface ClodVideoErrorPayload {
  code?: string | null;
  category?: string;
  message?: string;
}

interface ClodVideoJob {
  id?: string;
  status?: string;
  download_url?: string | null;
  error?: ClodVideoErrorPayload | null;
}

interface ClodErrorPayload {
  error?: { message?: string; type?: string; code?: string | null; param?: string | null } | string;
  message?: string;
  code?: string | null;
}

function redact(text: string, apiKey: string): string {
  return apiKey ? text.split(apiKey).join('[redacted]') : text;
}

function friendlyError(status: number, code: string, detail: string): string {
  const lowerCode = code.toLowerCase();
  const lowerDetail = detail.toLowerCase();
  if (status === 401 || lowerCode === 'invalid_api_key') {
    return 'Your CLōD API key was rejected. Update it in Settings.';
  }
  if (lowerCode === 'free_requests_exhausted' || lowerDetail.includes('free daily allowance')) {
    return 'You used today’s free CLōD videos. The allowance resets at 00:00 UTC — try again tomorrow or add credit in CLōD.';
  }
  if (lowerCode === 'rate_limit_exceeded' || status === 429) {
    return 'CLōD rate limit reached for LTX 2.5. Try again in a moment.';
  }
  if (lowerCode === 'human_check_required') {
    return 'CLōD needs a one-time human check on your account before free models can run. Open CLōD to complete it.';
  }
  if (lowerCode === 'free_allowance_unavailable') {
    return 'CLōD’s free allowance is unavailable for this account right now. Try again later or add credit in CLōD.';
  }
  if (lowerCode === 'budget_exceeded') {
    return 'This CLōD key cannot run billed requests because its budget is $0. Free videos still work; adjust the key budget in CLōD for paid usage.';
  }
  if (lowerCode === 'insufficient_quota') {
    return 'CLōD balance cannot cover this request. Use the free daily allowance or add credit in CLōD.';
  }
  if (lowerCode === 'apikey_budget_exceeded' || lowerCode === 'project_budget_exceeded') {
    return 'Your CLōD key or project budget is used up. Raise the budget in CLōD or wait for it to reset.';
  }
  if (
    ['model_not_allowed', 'insufficient_scope', 'ip_not_allowed', 'forbidden'].includes(lowerCode) ||
    status === 403
  ) {
    return 'This CLōD key is not allowed to generate videos. Check its model access and permissions in CLōD.';
  }
  if (lowerCode === 'model_not_found' || status === 404) {
    return 'CLōD could not find the LTX 2.5 model. Try again later.';
  }
  if (lowerCode === 'model_at_capacity' || status === 503 || status >= 500) {
    return 'LTX 2.5 is temporarily unavailable or at capacity on CLōD. Try again shortly.';
  }
  if (lowerCode === 'prompt_too_long') {
    return detail
      ? `CLōD could not generate this clip. ${detail.slice(0, 220)}`
      : 'CLōD could not generate this clip. Shorten the prompt and try again.';
  }
  if (
    ['invalid_resolution', 'invalid_aspect_ratio', 'unknown_parameter', 'model_not_supported', 'request_too_large'].includes(
      lowerCode,
    ) ||
    status === 400 ||
    status === 413 ||
    status === 422
  ) {
    return detail
      ? `CLōD could not accept this clip. ${detail.slice(0, 220)}`
      : 'CLōD could not accept this clip. Check the prompt and settings.';
  }
  return detail ? `CLōD could not generate this clip. ${detail.slice(0, 220)}` : 'LTX 2.5 could not generate this clip. Try again.';
}

async function readErrorDetail(
  response: Awaited<ReturnType<typeof undiciFetch>>,
): Promise<{ code: string; detail: string }> {
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as ClodErrorPayload;
      if (typeof parsed.error === 'string') return { code: '', detail: parsed.error };
      if (parsed.error) {
        return {
          code: parsed.error.code ? String(parsed.error.code) : '',
          detail: parsed.error.message || '',
        };
      }
      return { code: parsed.code ? String(parsed.code) : '', detail: parsed.message || text.slice(0, 500) };
    } catch {
      return { code: '', detail: text.slice(0, 500) };
    }
  } catch {
    return { code: '', detail: '' };
  }
}

async function clodRequest(
  url: string,
  apiKey: string,
  init: { method?: string; body?: string; idempotencyKey?: string; timeoutMs?: number } = {},
): Promise<Awaited<ReturnType<typeof undiciFetch>>> {
  try {
    return await undiciFetch(url, {
      method: init.method || 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.idempotencyKey ? { 'Idempotency-Key': init.idempotencyKey } : {}),
      },
      body: init.body,
      dispatcher: agent,
      signal: AbortSignal.timeout(init.timeoutMs ?? 60_000),
    });
  } catch (error) {
    const err = error as { name?: string; message?: string };
    if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message || '')) {
      throw new ClodError('CLōD took too long to respond. Try again in a moment.', 504, 'timeout');
    }
    throw new ClodError('Could not reach CLōD. Check the server connection and try again.', 502, 'network');
  }
}

async function throwForResponse(response: Awaited<ReturnType<typeof undiciFetch>>, apiKey: string): Promise<void> {
  if (response.ok) return;
  const { code, detail } = await readErrorDetail(response);
  throw new ClodError(
    friendlyError(response.status, code, redact(detail, apiKey)),
    response.status,
    `clod_${code || 'http_error'}`,
  );
}

export async function validateClodKey(apiKey: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (process.env.GEMINI_MOCK === '1') return { ok: true };

  try {
    const response = await clodRequest(`${CLOD_API_BASE}/videos?limit=1`, apiKey, { timeoutMs: 20_000 });
    if (response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return { ok: true };
    }
    const { code, detail } = await readErrorDetail(response);
    if (response.status === 401 || response.status === 403 || code === 'invalid_api_key') {
      return { ok: false, message: 'That CLōD API key was rejected. Copy it again from CLōD.' };
    }
    if (response.status === 429) {
      return { ok: false, message: 'CLōD rate-limited the validation request. Try again in a moment.' };
    }
    return {
      ok: false,
      message: detail
        ? `CLōD could not validate this key: ${redact(detail, apiKey).slice(0, 160)}`
        : 'CLōD could not validate this key right now. Try again shortly.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not reach CLōD to validate the key.',
    };
  }
}

export function buildClodPayload(input: ClodVideoInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    model: providerFor('clod').modelId,
    prompt: input.prompt,
    seconds: input.durationSeconds,
    aspect_ratio: input.aspectRatio,
    generate_audio: true,
  };
  if (input.image) {
    payload.image = `data:${input.image.mimeType};base64,${input.image.base64}`;
  }
  return payload;
}

function throwTaskFailure(job: ClodVideoJob, apiKey: string): never {
  const error = job.error;
  const code = String(error?.code || '').toLowerCase();
  const category = String(error?.category || '').toLowerCase();
  const detail = redact(error?.message || '', apiKey);
  if (category === 'content_filter' || code.includes('content') || code.includes('safety')) {
    throw new ClodError('CLōD blocked this prompt or image for content safety. Try a different idea.', 400, 'task_content_filter');
  }
  if (category === 'capacity' || code === 'model_at_capacity') {
    throw new ClodError('LTX 2.5 is temporarily at capacity on CLōD. Try again shortly.', 503, 'task_capacity');
  }
  if (category === 'timeout') {
    throw new ClodError('LTX 2.5 timed out on CLōD. Try again.', 504, 'task_timeout');
  }
  throw new ClodError(
    detail
      ? `CLōD could not generate this clip. ${detail.slice(0, 220)}`
      : 'LTX 2.5 could not finish this generation. Try a different prompt.',
    502,
    'task_failed',
  );
}

async function pollVideo(apiKey: string, videoId: string): Promise<ClodVideoJob> {
  const deadline = Date.now() + 12 * 60_000;
  let consecutiveErrors = 0;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    let response: Awaited<ReturnType<typeof undiciFetch>>;
    try {
      response = await clodRequest(`${CLOD_API_BASE}/videos/${encodeURIComponent(videoId)}`, apiKey, {
        timeoutMs: 60_000,
      });
    } catch (error) {
      if (error instanceof ClodError && error.code === 'network' && consecutiveErrors < 5) {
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

    const data = (await response.json()) as ClodVideoJob;
    const status = String(data.status || '').toLowerCase();
    if (status === 'completed') return data;
    if (status === 'failed') throwTaskFailure(data, apiKey);
    if (!['queued', 'in_progress'].includes(status)) {
      throw new ClodError(
        `CLōD returned an unexpected video status (${status.slice(0, 40) || 'unknown'}). Try again.`,
        502,
        'bad_status',
      );
    }
  }
  throw new ClodError(
    'LTX 2.5 is taking longer than expected. Free generations can queue during busy periods — try again later.',
    504,
    'poll_timeout',
  );
}

async function fetchVideoBytes(url: string, headers: Record<string, string>): Promise<Buffer> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ClodError('CLōD returned an unexpected video address. Try again.', 502, 'bad_url');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ClodError('CLōD returned an unexpected video address. Try again.', 502, 'bad_url');
  }

  try {
    const response = await undiciFetch(parsed, {
      headers,
      dispatcher: downloadAgent,
      signal: AbortSignal.timeout(5 * 60_000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new ClodError('Could not download the finished video from CLōD. Try again.', 502, 'download_failed');
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 1_000) {
      throw new ClodError('CLōD returned an empty video. Try again.', 502, 'empty_video');
    }
    return buffer;
  } catch (error) {
    if (error instanceof ClodError) throw error;
    throw new ClodError('Could not download the finished video from CLōD. Try again.', 502, 'download_failed');
  }
}

async function downloadVideo(job: ClodVideoJob, apiKey: string): Promise<Buffer> {
  if (typeof job.download_url === 'string' && job.download_url.length > 0) {
    try {
      return await fetchVideoBytes(job.download_url, {});
    } catch {
      // The signed link can expire; fall back to the authenticated content endpoint below.
    }
  }
  return fetchVideoBytes(`${CLOD_API_BASE}/videos/${encodeURIComponent(job.id || '')}/content`, {
    Authorization: `Bearer ${apiKey}`,
  });
}

export async function generateClodVideo(input: ClodVideoInput): Promise<ClodVideoResult> {
  if (process.env.GEMINI_MOCK === '1') {
    const { generateMockVideo } = await import('./mock-video');
    return generateMockVideo('mock_clod');
  }

  const { apiKey } = input;
  const create = await clodRequest(`${CLOD_API_BASE}/videos`, apiKey, {
    method: 'POST',
    body: JSON.stringify(buildClodPayload(input)),
    idempotencyKey: input.idempotencyKey,
    timeoutMs: 60_000,
  });
  if (!create.ok) await throwForResponse(create, apiKey);

  const task = (await create.json()) as ClodVideoJob;
  const videoId = typeof task.id === 'string' && task.id.length > 0 ? task.id : null;
  if (!videoId) {
    throw new ClodError('CLōD did not return a video job ID. Try again.', 502, 'no_job_id');
  }

  const initialStatus = String(task.status || '').toLowerCase();
  if (initialStatus === 'failed') throwTaskFailure(task, apiKey);
  const job = initialStatus === 'completed' ? task : await pollVideo(apiKey, videoId);
  const buffer = await downloadVideo(job, apiKey);
  return { buffer, mimeType: 'video/mp4', providerInteractionId: videoId };
}
