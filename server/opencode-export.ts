import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';
import type { GenerationRow } from './types';

export const OPENCODE_MAX_MEDIA_BYTES = 20 * 1024 * 1024;

export interface OpenCodeClipSidecar {
  id: string;
  provider: string;
  model: string;
  mode: 'text' | 'image';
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

export function slugifyPrompt(prompt: string): string {
  const slug = prompt
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'clip';
}

export function buildExportBasename(params: {
  generationId: string;
  provider: string;
  prompt: string;
  completedAt: string;
}): string {
  const stamp = params.completedAt
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')
    .replace('T', '-')
    .replace('Z', '');
  const idSuffix = params.generationId.replace(/^gen_/, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'clip';
  return `${stamp}-${params.provider}-${slugifyPrompt(params.prompt)}-${idSuffix}`;
}

export interface ExportClipInput {
  buffer: Buffer;
  mimeType: string;
  generation: GenerationRow;
  completedAt: string;
}

export function exportClipForOpenCode(input: ExportClipInput): string | null {
  const exportDir = config.opencodeExportDir;
  if (!exportDir) return null;
  if (input.buffer.length > OPENCODE_MAX_MEDIA_BYTES) {
    console.warn(
      `[opencode-export] skipping ${input.generation.id}: ${input.buffer.length} bytes exceeds the 20 MiB inline media limit.`,
    );
    return null;
  }

  const basename = buildExportBasename({
    generationId: input.generation.id,
    provider: input.generation.provider,
    prompt: input.generation.prompt,
    completedAt: input.completedAt,
  });
  const absolute = path.join(exportDir, `${basename}.mp4`);
  const sidecarPath = path.join(exportDir, `${basename}.json`);

  fs.mkdirSync(exportDir, { recursive: true });
  fs.writeFileSync(absolute, input.buffer);

  const sidecar: OpenCodeClipSidecar = {
    id: input.generation.id,
    provider: input.generation.provider,
    model: input.generation.model,
    mode: input.generation.mode,
    prompt: input.generation.prompt,
    aspectRatio: input.generation.aspect_ratio,
    durationSeconds: input.generation.duration_seconds,
    resolution: input.generation.resolution,
    createdAt: input.generation.created_at,
    completedAt: input.completedAt,
    estimatedCostUsd: input.generation.estimated_cost_usd,
    bytes: input.buffer.length,
    mimeType: input.mimeType,
    file: path.basename(absolute),
    path: absolute,
  };
  fs.writeFileSync(sidecarPath, `${JSON.stringify(sidecar, null, 2)}\n`);

  return absolute;
}

export function removeExportFile(exportPath: string | null | undefined): void {
  if (!exportPath) return;
  const sidecar = exportPath.replace(/\.mp4$/i, '.json');
  for (const candidate of [exportPath, sidecar]) {
    try {
      if (fs.existsSync(candidate)) fs.unlinkSync(candidate);
    } catch {
      // Best-effort cleanup.
    }
  }
}
