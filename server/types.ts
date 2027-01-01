import { resolveProviderId, type ProviderId } from '../src/data/catalog';
import { config } from './config';

export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface GenerationRow {
  id: string;
  user_id: string;
  upload_id: string | null;
  provider: string;
  model: string;
  mode: 'text' | 'image';
  prompt: string;
  aspect_ratio: '16:9' | '9:16';
  duration_seconds: number;
  resolution: '360p' | '720p' | '1080p';
  status: GenerationStatus;
  video_path: string | null;
  export_path: string | null;
  mime_type: string | null;
  provider_interaction_id: string | null;
  error_message: string | null;
  estimated_cost_usd: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface ClientGeneration {
  id: string;
  provider: ProviderId;
  mode: 'text' | 'image';
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSeconds: number;
  resolution: '360p' | '720p' | '1080p';
  status: GenerationStatus;
  errorMessage: string | null;
  estimatedCostUsd: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  videoUrl: string | null;
  sourceImageUrl: string | null;
  localVideoPath: string | null;
  model: string;
}

export function toClientGeneration(row: GenerationRow): ClientGeneration {
  return {
    id: row.id,
    provider: resolveProviderId(row.provider),
    mode: row.mode,
    prompt: row.prompt,
    aspectRatio: row.aspect_ratio,
    durationSeconds: row.duration_seconds,
    resolution: row.resolution,
    status: row.status,
    errorMessage: row.error_message,
    estimatedCostUsd: row.estimated_cost_usd,
    createdAt: row.created_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    videoUrl: row.status === 'succeeded' && row.video_path ? `/api/generations/${row.id}/media` : null,
    sourceImageUrl: row.upload_id ? `/api/generations/${row.id}/source` : null,
    localVideoPath: !config.isProd && row.status === 'succeeded' ? (row.export_path ?? null) : null,
    model: row.model,
  };
}
