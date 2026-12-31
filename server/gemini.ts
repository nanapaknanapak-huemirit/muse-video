import { Agent, fetch as undiciFetch } from 'undici';
import { MODEL_ID, type AspectRatio, type Resolution } from '../src/data/catalog';
import { generateMockVideo } from './mock-video';
import { ProviderError } from './provider-error';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const agent = new Agent({
  headersTimeout: 16 * 60_000,
  bodyTimeout: 16 * 60_000,
  connectTimeout: 20_000,
});

export class GeminiError extends ProviderError {
  constructor(message: string, status = 502, code = 'gemini_error') {
    super(message, status, code);
    this.name = 'GeminiError';
  }
}

export interface GeminiVideoInput {
  apiKey: string;
  prompt: string;
  image?: { base64: string; mimeType: string } | null;
  aspectRatio: AspectRatio;
  durationSeconds: number;
  resolution: Resolution;
}

export interface GeminiVideoResult {
  buffer: Buffer;
  mimeType: string;
  providerInteractionId: string | null;
}

interface VideoRef {
  data?: string;
  uri?: string;
  mimeType?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function redact(text: string, apiKey: string): string {
  return apiKey ? text.split(apiKey).join('[redacted]') : text;
}

function friendlyError(status: number, detail: string): string {
  const lower = detail.toLowerCase();
  if (lower.includes('billing') || lower.includes('payment')) {
    return 'Your Google AI Studio project needs billing enabled for video generation.';
  }
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return 'Your Gemini API key was rejected. Update it in Settings.';
  }
  if (status === 401 || status === 403) {
    return 'Your Gemini API key was rejected or does not have access to this model. Check it in Settings.';
  }
  if (status === 429) {
    return 'Gemini rate limit or quota reached on your API key. Try again in a moment.';
  }
  if (status >= 500) {
    return 'Gemini is temporarily unavailable. Try again shortly.';
  }
  if (status === 400) {
    return detail
      ? `Gemini could not generate this clip. ${detail.slice(0, 220)}`
      : 'Gemini could not generate this clip. Check your prompt and settings.';
  }
  return 'Gemini could not generate this clip. Try again.';
}

async function readErrorDetail(response: Awaited<ReturnType<typeof undiciFetch>>): Promise<string> {
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
      if (typeof parsed.error === 'string') return parsed.error;
      if (parsed.error?.message) return parsed.error.message;
      if (parsed.message) return parsed.message;
    } catch {
      // Fall back to plain text.
    }
    return text.slice(0, 500);
  } catch {
    return '';
  }
}

async function geminiRequest(
  url: string,
  apiKey: string,
  init: { method?: string; body?: string; timeoutMs?: number } = {},
): Promise<Awaited<ReturnType<typeof undiciFetch>>> {
  try {
    return await undiciFetch(url, {
      method: init.method || 'GET',
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
      body: init.body,
      dispatcher: agent,
      signal: AbortSignal.timeout(init.timeoutMs ?? 16 * 60_000),
    });
  } catch (error) {
    const err = error as { name?: string; message?: string };
    if (err.name === 'TimeoutError' || err.name === 'AbortError' || /timeout/i.test(err.message || '')) {
      throw new GeminiError(
        'Generating this clip took too long and was stopped. Try a shorter duration or lower resolution.',
        504,
        'timeout',
      );
    }
    throw new GeminiError('Could not reach Gemini. Check the server connection and try again.', 502, 'network');
  }
}

async function throwForResponse(response: Awaited<ReturnType<typeof undiciFetch>>, apiKey: string): Promise<void> {
  if (response.ok) return;
  const raw = redact(await readErrorDetail(response), apiKey);
  throw new GeminiError(friendlyError(response.status, raw), response.status, 'gemini_http_error');
}

export async function validateGeminiKey(
  apiKey: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (process.env.GEMINI_MOCK === '1') return { ok: true };

  const url = `${API_BASE}/models/${MODEL_ID}?key=${encodeURIComponent(apiKey)}`;
  try {
    const response = await geminiRequest(url, apiKey, { timeoutMs: 20_000 });
    if (response.ok) return { ok: true };
    if (response.status === 404) {
      return { ok: false, message: 'This API key cannot access Gemini Omni Flash. Check the key and its project.' };
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      return { ok: false, message: 'That Gemini API key was rejected. Copy it again from Google AI Studio.' };
    }
    if (response.status === 429) {
      return { ok: false, message: 'Google rate-limited the validation request. Try again in a moment.' };
    }
    return { ok: false, message: 'Google could not validate this key right now. Try again shortly.' };
  } catch (error) {
    const message = error instanceof GeminiError ? error.message : 'Could not reach Google to validate the key.';
    return { ok: false, message };
  }
}

function contentItems(data: Record<string, unknown>): unknown[] {
  const items: unknown[] = [];
  const pushContent = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) items.push(...value);
    else items.push(value);
  };

  const outputVideo = data.output_video as Record<string, unknown> | undefined;
  if (outputVideo) items.push({ type: 'video', ...outputVideo });

  const steps = data.steps;
  if (Array.isArray(steps)) {
    for (const step of steps) {
      if (step && typeof step === 'object') {
        const record = step as Record<string, unknown>;
        pushContent(record.content);
        pushContent(record.output);
      }
    }
  }

  const output = data.output as Record<string, unknown> | undefined;
  if (output) {
    pushContent(output.content);
    pushContent(output.video);
  }
  if (Array.isArray(data.outputs)) {
    for (const entry of data.outputs) {
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        pushContent(record.content);
        if (record.type === 'video') items.push(record);
      }
    }
  }
  return items;
}

export function extractVideoRef(data: Record<string, unknown>): VideoRef | null {
  for (const item of contentItems(data)) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const type = String(record.type || '');
    const mime = String(record.mime_type || record.mimeType || '');
    if (type !== 'video' && !mime.startsWith('video/')) continue;
    const uri = typeof record.uri === 'string' ? record.uri : undefined;
    const base64 = typeof record.data === 'string' ? record.data : undefined;
    if (uri) return { uri, mimeType: mime || 'video/mp4' };
    if (base64) return { data: base64, mimeType: mime || 'video/mp4' };
  }
  return null;
}

function extractFileId(uri: string): string | null {
  const match = uri.match(/files\/([A-Za-z0-9_-]+)/);
  return match?.[1] ?? null;
}

async function waitForFileActive(apiKey: string, fileId: string): Promise<void> {
  const deadline = Date.now() + 12 * 60_000;
  while (Date.now() < deadline) {
    const response = await geminiRequest(
      `${API_BASE}/files/${encodeURIComponent(fileId)}?key=${encodeURIComponent(apiKey)}`,
      apiKey,
      { timeoutMs: 60_000 },
    );
    await throwForResponse(response, apiKey);
    const info = (await response.json()) as Record<string, unknown>;
    const rawState = info.state;
    const state =
      typeof rawState === 'string'
        ? rawState
        : rawState && typeof rawState === 'object'
          ? String((rawState as Record<string, unknown>).name || '')
          : '';
    if (state === 'ACTIVE') return;
    if (state === 'FAILED') {
      throw new GeminiError('Gemini could not finish processing the video. Try again.', 502, 'file_failed');
    }
    await sleep(4_000);
  }
  throw new GeminiError(
    'The video is taking longer than expected. Try a shorter clip or lower resolution.',
    504,
    'file_poll_timeout',
  );
}

async function downloadFile(apiKey: string, fileId: string): Promise<Buffer> {
  const response = await geminiRequest(
    `${API_BASE}/files/${encodeURIComponent(fileId)}:download?alt=media&key=${encodeURIComponent(apiKey)}`,
    apiKey,
    { timeoutMs: 5 * 60_000 },
  );
  await throwForResponse(response, apiKey);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1_000) {
    throw new GeminiError('Gemini returned an empty video. Try again.', 502, 'empty_video');
  }
  return buffer;
}

async function deleteRemoteFile(apiKey: string, fileId: string): Promise<void> {
  try {
    await undiciFetch(`${API_BASE}/files/${encodeURIComponent(fileId)}?key=${encodeURIComponent(apiKey)}`, {
      method: 'DELETE',
      dispatcher: agent,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // Best-effort cleanup of the provider-hosted copy.
  }
}

export async function generateGeminiVideo(input: GeminiVideoInput): Promise<GeminiVideoResult> {
  if (process.env.GEMINI_MOCK === '1') return generateMockVideo('mock_gemini');

  const { apiKey } = input;
  const interactionInput = input.image
    ? [
        { type: 'image', data: input.image.base64, mime_type: input.image.mimeType },
        { type: 'text', text: input.prompt },
      ]
    : input.prompt;

  const payload = {
    model: MODEL_ID,
    input: interactionInput,
    response_format: {
      type: 'video',
      aspect_ratio: input.aspectRatio,
      duration: `${input.durationSeconds}s`,
      resolution: input.resolution,
      delivery: 'uri',
    },
    store: true,
  };

  const createResponse = await geminiRequest(`${API_BASE}/interactions?key=${encodeURIComponent(apiKey)}`, apiKey, {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 16 * 60_000,
  });
  await throwForResponse(createResponse, apiKey);

  const interaction = (await createResponse.json()) as Record<string, unknown>;
  const interactionId = typeof interaction.id === 'string' ? interaction.id : null;
  const videoRef = extractVideoRef(interaction);
  if (!videoRef) {
    throw new GeminiError('Gemini finished without returning a video. Try again with a different prompt.', 502, 'no_video');
  }

  if (videoRef.data) {
    const buffer = Buffer.from(videoRef.data, 'base64');
    if (buffer.length < 1_000) {
      throw new GeminiError('Gemini returned an empty video. Try again.', 502, 'empty_video');
    }
    return { buffer, mimeType: videoRef.mimeType || 'video/mp4', providerInteractionId: interactionId };
  }

  if (!videoRef.uri) {
    throw new GeminiError('Gemini finished without a downloadable video. Try again.', 502, 'no_uri');
  }

  const fileId = extractFileId(videoRef.uri);
  if (!fileId) {
    throw new GeminiError('Gemini returned an unexpected video address. Try again.', 502, 'bad_uri');
  }

  await waitForFileActive(apiKey, fileId);
  const buffer = await downloadFile(apiKey, fileId);
  void deleteRemoteFile(apiKey, fileId);
  return { buffer, mimeType: videoRef.mimeType || 'video/mp4', providerInteractionId: interactionId };
}
