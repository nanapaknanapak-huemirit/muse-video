import fs from 'node:fs';
import path from 'node:path';

export interface MockVideoResult {
  buffer: Buffer;
  mimeType: string;
  providerInteractionId: string;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateMockVideo(prefix = 'mock'): Promise<MockVideoResult> {
  const delay = Number(process.env.MOCK_DELAY_MS || 1800);
  await sleep(Number.isFinite(delay) ? delay : 1800);
  const candidates = [
    path.join(process.cwd(), 'public', 'videos', 'gemini-omni-mug.mp4'),
    path.join(process.cwd(), 'public', 'gallery', 'cine-01.mp4'),
  ];
  const file = candidates.find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error('Mock video asset is missing.');
  return {
    buffer: fs.readFileSync(file),
    mimeType: 'video/mp4',
    providerInteractionId: `${prefix}_${Date.now()}`,
  };
}
