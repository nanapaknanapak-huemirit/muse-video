import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const OPENCODE_MAX_MEDIA_BYTES = 20 * 1024 * 1024;

export interface ExportedClip {
  id: string;
  provider: string;
  model: string;
  mode: string;
  prompt: string;
  aspectRatio: string;
  durationSeconds: number;
  resolution: string;
  createdAt: string;
  completedAt: string;
  estimatedCostUsd: number;
  bytes: number;
  mimeType: string;
  file: string;
  path: string;
}

export function resolveExportDir(directory: string | undefined): string | null {
  const raw = process.env.OPENCODE_EXPORT_DIR;
  if (raw === '') return null;
  if (raw) return path.resolve(raw);
  if (!directory) return null;
  return path.join(directory, 'opencode-media');
}

function parseSidecar(filePath: string): ExportedClip | null {
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<ExportedClip>;
    if (!data || typeof data.id !== 'string' || typeof data.path !== 'string') return null;
    if (!fs.existsSync(data.path)) return null;
    return {
      id: data.id,
      provider: String(data.provider ?? ''),
      model: String(data.model ?? ''),
      mode: String(data.mode ?? 'text'),
      prompt: String(data.prompt ?? ''),
      aspectRatio: String(data.aspectRatio ?? ''),
      durationSeconds: Number(data.durationSeconds ?? 0),
      resolution: String(data.resolution ?? ''),
      createdAt: String(data.createdAt ?? ''),
      completedAt: String(data.completedAt ?? data.createdAt ?? ''),
      estimatedCostUsd: Number(data.estimatedCostUsd ?? 0),
      bytes: Number(data.bytes ?? 0),
      mimeType: String(data.mimeType ?? 'video/mp4'),
      file: String(data.file ?? path.basename(data.path)),
      path: data.path,
    };
  } catch {
    return null;
  }
}

export function listExportClips(exportDir: string | null, limit = 20): ExportedClip[] {
  if (!exportDir || !fs.existsSync(exportDir)) return [];
  const clips: ExportedClip[] = [];
  for (const entry of fs.readdirSync(exportDir)) {
    if (!entry.toLowerCase().endsWith('.json')) continue;
    const clip = parseSidecar(path.join(exportDir, entry));
    if (clip) clips.push(clip);
  }
  clips.sort((a, b) => (a.completedAt < b.completedAt ? 1 : a.completedAt > b.completedAt ? -1 : 0));
  return clips.slice(0, Math.max(1, Math.trunc(limit) || 20));
}

export function findExportClip(exportDir: string | null, query?: string): ExportedClip | null {
  const clips = listExportClips(exportDir, Number.MAX_SAFE_INTEGER);
  if (clips.length === 0) return null;
  const needle = query?.trim().toLowerCase();
  if (!needle || needle === 'latest') return clips[0] ?? null;
  return (
    clips.find((clip) => clip.id.toLowerCase() === needle) ??
    clips.find((clip) => clip.id.toLowerCase().startsWith(needle)) ??
    clips.find((clip) => clip.file.toLowerCase().includes(needle)) ??
    clips.find((clip) => clip.prompt.toLowerCase().includes(needle)) ??
    null
  );
}

export function buildClipsResult(exportDir: string | null, limit?: number): { content: Array<{ type: 'text'; text: string }>; metadata: object } {
  const clips = listExportClips(exportDir, limit ?? 20);
  if (!exportDir) {
    return {
      content: [{ type: 'text', text: 'OpenCode export is disabled (OPENCODE_EXPORT_DIR is empty).' }],
      metadata: { clips: [] },
    };
  }
  if (clips.length === 0) {
    return {
      content: [
        {
          type: 'text',
          text: `No exported Muse Video clips found in ${exportDir}. Generate a clip in Muse Video first.`,
        },
      ],
      metadata: { exportDir, clips: [] },
    };
  }
  const lines = clips.map((clip, index) => {
    const size = `${(clip.bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${index + 1}. ${clip.id} · ${clip.provider} ${clip.model} · ${clip.durationSeconds}s ${clip.resolution} · ${size}\n   ${clip.completedAt}\n   ${clip.path}\n   prompt: ${clip.prompt.replace(/\s+/g, ' ').slice(0, 140)}`;
  });
  return {
    content: [{ type: 'text', text: `Exported Muse Video clips in ${exportDir}:\n\n${lines.join('\n\n')}` }],
    metadata: { exportDir, clips },
  };
}

export type ShowClipResult =
  | {
      content: Array<
        | { type: 'text'; text: string }
        | { type: 'file'; uri: string; mime: string; name: string | null }
      >;
      metadata: object;
    };

export function buildShowResult(exportDir: string | null, query?: string): ShowClipResult {
  if (!exportDir) {
    return {
      content: [{ type: 'text', text: 'OpenCode export is disabled (OPENCODE_EXPORT_DIR is empty).' }],
      metadata: {},
    };
  }
  const clip = findExportClip(exportDir, query);
  if (!clip) {
    return {
      content: [
        {
          type: 'text',
          text: query
            ? `No exported Muse Video clip matched "${query}" in ${exportDir}. Run muse_video_clips to see available clips.`
            : `No exported Muse Video clips found in ${exportDir}. Generate a clip in Muse Video first.`,
        },
      ],
      metadata: { exportDir },
    };
  }
  let bytes = clip.bytes;
  try {
    bytes = fs.statSync(clip.path).size;
  } catch {
    // Sidecar size is a fallback.
  }
  const summary = `${clip.provider} ${clip.model} · ${clip.durationSeconds}s ${clip.resolution} ${clip.aspectRatio} · ${(bytes / (1024 * 1024)).toFixed(1)} MB\nFile: ${clip.path}\nPrompt: ${clip.prompt}`;
  if (bytes > OPENCODE_MAX_MEDIA_BYTES) {
    return {
      content: [
        {
          type: 'text',
          text: `Clip ${clip.id} is ${(bytes / (1024 * 1024)).toFixed(1)} MB, above OpenCode's 20 MiB inline media limit, so it can't be shared as an attachment. Open it from disk or attach it manually in OpenCode Desktop:\n${clip.path}\n\n${summary}`,
        },
      ],
      metadata: { clip },
    };
  }
  return {
    content: [
      { type: 'text', text: `Shared Muse Video clip ${clip.id}:\n${summary}` },
      { type: 'file', uri: pathToFileURL(clip.path).href, mime: clip.mimeType || 'video/mp4', name: clip.file },
    ],
    metadata: { clip },
  };
}
