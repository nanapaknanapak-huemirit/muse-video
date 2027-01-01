import fs from 'node:fs';
import { imageTypesLabel, providerFor, resolveProviderId } from '../src/data/catalog';
import { config } from './config';
import { decryptSecret } from './crypto';
import { getDb, removeFileIfExists, resolveDataPath } from './db';
import { generateClodVideo } from './clod';
import { generateGeminiVideo } from './gemini';
import { exportClipForOpenCode, removeExportFile } from './opencode-export';
import { ProviderError } from './provider-error';
import { generateZhipuVideo } from './zhipu';
import type { GenerationRow } from './types';

const queue: string[] = [];
let activeWorkers = 0;
let initialized = false;

function failGeneration(id: string, message: string): void {
  getDb()
    .prepare(
      `UPDATE generations
       SET status = 'failed', error_message = ?, completed_at = ?
       WHERE id = ? AND status IN ('queued', 'running')`,
    )
    .run(message, new Date().toISOString(), id);
}

function pump(): void {
  while (activeWorkers < config.maxWorkers && queue.length > 0) {
    const id = queue.shift();
    if (!id) break;
    activeWorkers += 1;
    void runJob(id)
      .catch((error) => {
        console.error(`[job ${id}] unexpected error:`, error instanceof Error ? error.message : 'unknown');
        failGeneration(id, 'Something went wrong while rendering this clip. Try again.');
      })
      .finally(() => {
        activeWorkers -= 1;
        pump();
      });
  }
}

async function runJob(id: string): Promise<void> {
  const db = getDb();
  const generation = db.prepare('SELECT * FROM generations WHERE id = ?').get(id) as unknown as
    | GenerationRow
    | undefined;
  if (!generation || generation.status !== 'queued') return;

  const provider = providerFor(resolveProviderId(generation.provider));
  const keyRow = db
    .prepare('SELECT encrypted_key FROM api_keys WHERE user_id = ? AND provider = ?')
    .get(generation.user_id, provider.id) as unknown as { encrypted_key: string } | undefined;
  if (!keyRow) {
    failGeneration(id, `Connect your ${provider.keyLabel} API key, then retry this generation.`);
    return;
  }

  const startResult = db
    .prepare(
      `UPDATE generations SET status = 'running', started_at = ?, error_message = NULL
       WHERE id = ? AND status = 'queued'`,
    )
    .run(new Date().toISOString(), id);
  if (Number(startResult.changes) === 0) return;

  try {
    const apiKey = decryptSecret(keyRow.encrypted_key);
    let image: { base64: string; mimeType: string } | null = null;

    if (generation.mode === 'image' && generation.upload_id) {
      const upload = db
        .prepare('SELECT file_path, mime_type FROM uploads WHERE id = ? AND user_id = ?')
        .get(generation.upload_id, generation.user_id) as unknown as
        | { file_path: string; mime_type: string }
        | undefined;
      if (!upload) {
        throw new ProviderError('The reference image is no longer available. Upload it again.', 400, 'missing_upload');
      }
      const absolute = resolveDataPath(upload.file_path);
      if (!fs.existsSync(absolute)) {
        throw new ProviderError('The reference image is no longer available. Upload it again.', 400, 'missing_upload');
      }
      const buffer = fs.readFileSync(absolute);
      if (!provider.imageTypes.includes(upload.mime_type)) {
        throw new ProviderError(
          `${provider.modelName} needs a ${imageTypesLabel(provider)} image. Upload another image and try again.`,
          400,
          'unsupported_image',
        );
      }
      if (buffer.length > provider.maxImageBytes) {
        throw new ProviderError(
          `${provider.modelName} accepts images up to ${Math.round(provider.maxImageBytes / (1024 * 1024))} MB. Upload a smaller image.`,
          413,
          'image_too_large',
        );
      }
      image = { base64: buffer.toString('base64'), mimeType: upload.mime_type };
    }

    const videoInput = {
      apiKey,
      prompt: generation.prompt,
      image,
      aspectRatio: generation.aspect_ratio,
      durationSeconds: generation.duration_seconds,
      resolution: generation.resolution,
      idempotencyKey: `muse-video-${id}`,
    };
    const result =
      provider.id === 'zhipu'
        ? await generateZhipuVideo(videoInput)
        : provider.id === 'clod'
          ? await generateClodVideo(videoInput)
          : await generateGeminiVideo(videoInput);

    const relativePath = `videos/${id}.mp4`;
    fs.writeFileSync(resolveDataPath(relativePath), result.buffer);

    const completedAt = new Date().toISOString();
    const update = db
      .prepare(
        `UPDATE generations
         SET status = 'succeeded', video_path = ?, mime_type = ?, provider_interaction_id = ?,
             error_message = NULL, completed_at = ?
         WHERE id = ? AND status = 'running'`,
      )
      .run(relativePath, result.mimeType, result.providerInteractionId, completedAt, id);

    if (Number(update.changes) === 0) {
      removeFileIfExists(relativePath);
      return;
    }

    try {
      const exportPath = exportClipForOpenCode({
        buffer: result.buffer,
        mimeType: result.mimeType,
        generation,
        completedAt,
      });
      if (exportPath) {
        const exportUpdate = db
          .prepare('UPDATE generations SET export_path = ? WHERE id = ?')
          .run(exportPath, id);
        if (Number(exportUpdate.changes) === 0) removeExportFile(exportPath);
      }
    } catch (error) {
      console.warn(
        `[job ${id}] OpenCode export failed:`,
        error instanceof Error ? error.message : 'unknown error',
      );
    }
  } catch (error) {
    if (error instanceof ProviderError) {
      failGeneration(id, error.message);
    } else {
      console.error(`[job ${id}] failed:`, error instanceof Error ? error.message : 'unknown');
      failGeneration(id, 'Something went wrong while rendering this clip. Try again.');
    }
  }
}

export function enqueueGeneration(id: string): void {
  if (!queue.includes(id)) queue.push(id);
  pump();
}

export function initJobs(): void {
  if (initialized) return;
  initialized = true;
  const db = getDb();

  // A synchronous provider call cannot be resumed after a restart.
  db.prepare(
    `UPDATE generations
     SET status = 'failed', completed_at = ?,
         error_message = 'The server restarted while this clip was rendering. Retry the generation.'
     WHERE status = 'running'`,
  ).run(new Date().toISOString());

  const queued = db
    .prepare("SELECT id FROM generations WHERE status = 'queued' ORDER BY created_at ASC")
    .all() as unknown as Array<{ id: string }>;
  for (const row of queued) queue.push(row.id);
  pump();
}

export function queueSnapshot(): { queued: number; active: number } {
  return { queued: queue.length, active: activeWorkers };
}
