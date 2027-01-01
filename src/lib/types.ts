import type { ProviderId, VideoProvider } from '../data/catalog';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface AppConfig {
  appName: string;
  model: { id: string; name: string; provider: string };
  providers: VideoProvider[];
  defaultProvider: ProviderId;
  aspectRatios: Array<'16:9' | '9:16'>;
  resolutions: Array<'360p' | '720p' | '1080p'>;
  durations: Array<5 | 10 | 15>;
  costPerSecond: Record<'360p' | '720p' | '1080p', number>;
  limits: { maxConcurrentPerUser: number; dailyLimit: number };
  auth: { googleClientId: string | null; devEnabled: boolean };
}

export type GenerationStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface Generation {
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

export type ApiKeyStatus =
  | { connected: false }
  | { connected: true; last4: string; updatedAt: string };

export type ApiKeysStatus = Record<ProviderId, ApiKeyStatus>;
