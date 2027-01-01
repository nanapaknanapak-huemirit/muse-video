import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUI_OPTIONS,
  diffNewClips,
  formatBytes,
  formatClipSummary,
  matchOpenInApp,
  mergeSeen,
  normalizeSeen,
  parseGuiClip,
  parseGuiOptions,
  playerDisplayName,
  processSpecForClip,
  sidecarToMp4Name,
  sortClipsNewestFirst,
  type GuiClip,
} from '../.opencode/muse-video/gui-lib';

function sidecar(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'gen_1',
    provider: 'gemini',
    model: 'gemini-omni-1.2-flash',
    mode: 'text',
    prompt: 'A calm ocean at dawn',
    aspectRatio: '16:9',
    durationSeconds: 5,
    resolution: '720p',
    createdAt: '2027-01-01T10:14:00.000Z',
    completedAt: '2027-01-01T10:15:00.000Z',
    bytes: 5 * 1024 * 1024,
    mimeType: 'video/mp4',
    file: '20270101-101500-gemini-calm-ocean-1a2b3c4d.mp4',
    path: '/workspace/opencode-media/20270101-101500-gemini-calm-ocean-1a2b3c4d.mp4',
    ...overrides,
  };
}

function clip(id: string, completedAt: string, file = `${id}.mp4`): GuiClip {
  return {
    id,
    provider: 'gemini',
    model: 'gemini-omni-1.2-flash',
    mode: 'text',
    prompt: `Prompt ${id}`,
    aspectRatio: '16:9',
    durationSeconds: 5,
    resolution: '720p',
    createdAt: completedAt,
    completedAt,
    bytes: 1024,
    mimeType: 'video/mp4',
    file,
    path: `/workspace/opencode-media/${file}`,
    relativePath: `opencode-media/${file}`,
  };
}

describe('OpenCode GUI helper', () => {
  it('parses a clip sidecar and computes a workspace-relative path', () => {
    const parsed = parseGuiClip(JSON.stringify(sidecar()), '20270101-101500-gemini-calm-ocean-1a2b3c4d.mp4');
    expect(parsed).toMatchObject({
      id: 'gen_1',
      provider: 'gemini',
      model: 'gemini-omni-1.2-flash',
      durationSeconds: 5,
      resolution: '720p',
      completedAt: '2027-01-01T10:15:00.000Z',
      bytes: 5 * 1024 * 1024,
      file: '20270101-101500-gemini-calm-ocean-1a2b3c4d.mp4',
      relativePath: 'opencode-media/20270101-101500-gemini-calm-ocean-1a2b3c4d.mp4',
    });
  });

  it('rejects malformed, mismatched, and path-traversal sidecars', () => {
    expect(parseGuiClip('not json')).toBeNull();
    expect(parseGuiClip(JSON.stringify(sidecar({ id: '' })))).toBeNull();
    expect(parseGuiClip(JSON.stringify(sidecar({ file: '../escape.mp4' })))).toBeNull();
    expect(parseGuiClip(JSON.stringify(sidecar({ file: 'clip.mov' })))).toBeNull();
    expect(parseGuiClip(JSON.stringify(sidecar()), 'other.mp4')).toBeNull();
  });

  it('derives mp4 names from sidecar names', () => {
    expect(sidecarToMp4Name('clip.json')).toBe('clip.mp4');
    expect(sidecarToMp4Name('clip.JSON')).toBe('clip.mp4');
    expect(sidecarToMp4Name('clip.mp4')).toBeNull();
    expect(sidecarToMp4Name('.json')).toBeNull();
  });

  it('sorts unseen clips newest first and ignores seen ids', () => {
    const clips = [
      clip('a', '2027-01-01T10:00:00.000Z'),
      clip('b', '2027-01-01T10:05:00.000Z'),
      clip('c', '2027-01-01T10:02:00.000Z'),
    ];
    expect(sortClipsNewestFirst(clips).map((item) => item.id)).toEqual(['b', 'c', 'a']);
    expect(diffNewClips(['b'], clips).map((item) => item.id)).toEqual(['c', 'a']);
  });

  it('deduplicates and caps seen ids', () => {
    expect(mergeSeen(['a', 'b'], ['b', 'c', 'a', 'd'], 3)).toEqual(['b', 'c', 'd']);
    expect(normalizeSeen(['a', 42, null, 'b'])).toEqual(['a', 'b']);
    expect(normalizeSeen('nope')).toEqual([]);
  });

  it('parses plugin options with safe defaults', () => {
    expect(parseGuiOptions(undefined)).toEqual(DEFAULT_GUI_OPTIONS);
    expect(
      parseGuiOptions({
        player: ' mpv ',
        autoOpen: false,
        notify: false,
        openExistingOnStart: true,
        maxSeen: 12,
      }),
    ).toEqual({
      player: 'mpv',
      autoOpen: false,
      notify: false,
      openExistingOnStart: true,
      maxSeen: 12,
    });
    expect(parseGuiOptions({ player: '  ', autoOpen: 'no', maxSeen: -3 })).toEqual(DEFAULT_GUI_OPTIONS);
  });

  it('picks VLC from installed apps and builds a detached spawn fallback', () => {
    const apps = [
      { id: 'code', name: 'Visual Studio Code' },
      { id: 'vlc', name: 'VLC media player' },
    ];
    expect(matchOpenInApp(apps, 'vlc')).toEqual({ id: 'vlc', name: 'VLC media player' });
    expect(matchOpenInApp(apps, 'default')).toBeNull();
    expect(matchOpenInApp(apps, 'mpv')).toBeNull();
    expect(processSpecForClip('/workspace/opencode-media/clip.mp4', 'vlc')).toEqual({
      program: 'vlc',
      args: ['/workspace/opencode-media/clip.mp4'],
      detached: true,
    });
    expect(processSpecForClip('/workspace/opencode-media/clip.mp4', 'default')).toBeNull();
    expect(playerDisplayName('vlc')).toBe('VLC');
    expect(playerDisplayName('default')).toBe('default player');
  });

  it('formats clip summaries for the notification', () => {
    const parsed = parseGuiClip(JSON.stringify(sidecar()))!;
    expect(formatBytes(parsed.bytes)).toBe('5.0 MB');
    expect(formatClipSummary(parsed)).toBe(
      'gemini gemini-omni-1.2-flash · 5s · 720p · 5.0 MB\nA calm ocean at dawn',
    );
  });
});
