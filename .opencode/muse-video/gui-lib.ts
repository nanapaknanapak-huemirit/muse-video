export const DEFAULT_EXPORT_DIR = 'opencode-media';

export interface GuiClip {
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
  bytes: number;
  mimeType: string;
  file: string;
  path: string;
  relativePath: string;
}

export interface GuiPluginOptions {
  player: string;
  autoOpen: boolean;
  notify: boolean;
  openExistingOnStart: boolean;
  maxSeen: number;
}

export interface OpenInAppLike {
  id: string;
  name: string;
}

export interface ProcessSpecLike {
  program: string;
  args: string[];
  detached: true;
}

export const DEFAULT_GUI_OPTIONS: GuiPluginOptions = {
  player: 'vlc',
  autoOpen: true,
  notify: true,
  openExistingOnStart: false,
  maxSeen: 200,
};

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isSafeFileName(name: string): boolean {
  return name.length > 0 && name !== '.' && name !== '..' && !name.includes('/') && !name.includes('\\');
}

export function sidecarToMp4Name(sidecarName: string): string | null {
  if (!sidecarName.toLowerCase().endsWith('.json')) return null;
  const stem = sidecarName.slice(0, -5);
  return stem.length > 0 ? `${stem}.mp4` : null;
}

export function parseGuiClip(text: string, expectedFile?: string, exportDir = DEFAULT_EXPORT_DIR): GuiClip | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const id = asString(data.id).trim();
  const file = asString(data.file, expectedFile ?? '').trim();
  if (!id || !isSafeFileName(file)) return null;
  if (expectedFile && file !== expectedFile) return null;
  if (!file.toLowerCase().endsWith('.mp4')) return null;
  const baseDir = exportDir.replace(/\/+$/, '');
  const createdAt = asString(data.createdAt);
  return {
    id,
    provider: asString(data.provider),
    model: asString(data.model),
    mode: asString(data.mode, 'text'),
    prompt: asString(data.prompt),
    aspectRatio: asString(data.aspectRatio),
    durationSeconds: asNumber(data.durationSeconds),
    resolution: asString(data.resolution),
    createdAt,
    completedAt: asString(data.completedAt, createdAt),
    bytes: asNumber(data.bytes),
    mimeType: asString(data.mimeType, 'video/mp4'),
    file,
    path: asString(data.path),
    relativePath: `${baseDir}/${file}`,
  };
}

export function sortClipsNewestFirst(clips: GuiClip[]): GuiClip[] {
  return [...clips].sort((a, b) => {
    if (a.completedAt !== b.completedAt) return a.completedAt < b.completedAt ? 1 : -1;
    if (a.file !== b.file) return a.file < b.file ? 1 : -1;
    return 0;
  });
}

export function diffNewClips(seen: string[], clips: GuiClip[]): GuiClip[] {
  const known = new Set(seen);
  return sortClipsNewestFirst(clips.filter((clip) => !known.has(clip.id)));
}

export function mergeSeen(seen: string[], ids: string[], maxSeen = DEFAULT_GUI_OPTIONS.maxSeen): string[] {
  const result: string[] = [];
  for (const id of [...seen, ...ids]) {
    if (typeof id === 'string' && id.length > 0 && !result.includes(id)) result.push(id);
  }
  const cap = Math.max(1, Math.trunc(maxSeen) || DEFAULT_GUI_OPTIONS.maxSeen);
  return result.length > cap ? result.slice(result.length - cap) : result;
}

export function normalizeSeen(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function parseGuiOptions(raw: unknown): GuiPluginOptions {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const player =
    typeof source.player === 'string' && source.player.trim() ? source.player.trim() : DEFAULT_GUI_OPTIONS.player;
  const maxSeen =
    typeof source.maxSeen === 'number' && Number.isFinite(source.maxSeen) && source.maxSeen >= 1
      ? Math.trunc(source.maxSeen)
      : DEFAULT_GUI_OPTIONS.maxSeen;
  return {
    player,
    autoOpen: asBoolean(source.autoOpen, DEFAULT_GUI_OPTIONS.autoOpen),
    notify: asBoolean(source.notify, DEFAULT_GUI_OPTIONS.notify),
    openExistingOnStart: asBoolean(source.openExistingOnStart, DEFAULT_GUI_OPTIONS.openExistingOnStart),
    maxSeen,
  };
}

export function matchOpenInApp(apps: OpenInAppLike[], player: string): OpenInAppLike | null {
  const needle = player.trim().toLowerCase();
  if (!needle || needle === 'default') return null;
  return (
    apps.find((app) => app.id.toLowerCase() === needle || app.name.toLowerCase() === needle) ??
    apps.find((app) => app.id.toLowerCase().includes(needle) || app.name.toLowerCase().includes(needle)) ??
    null
  );
}

export function processSpecForClip(clipPath: string, player: string): ProcessSpecLike | null {
  const program = player.trim();
  if (!program || program.toLowerCase() === 'default' || !clipPath.trim()) return null;
  return { program, args: [clipPath], detached: true };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatClipSummary(clip: GuiClip): string {
  const parts: string[] = [];
  const provider = `${clip.provider} ${clip.model}`.trim();
  if (provider) parts.push(provider);
  if (clip.durationSeconds > 0) parts.push(`${clip.durationSeconds}s`);
  if (clip.resolution) parts.push(clip.resolution);
  if (clip.bytes > 0) parts.push(formatBytes(clip.bytes));
  const meta = parts.join(' · ');
  const prompt = clip.prompt.replace(/\s+/g, ' ').trim();
  return [meta, prompt].filter(Boolean).join('\n');
}

export function playerDisplayName(player: string): string {
  const trimmed = player.trim();
  if (!trimmed || trimmed.toLowerCase() === 'default') return 'default player';
  if (trimmed.toLowerCase() === 'vlc') return 'VLC';
  return trimmed;
}
