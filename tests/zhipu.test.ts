import { describe, expect, it } from 'vitest';
import { buildZhipuPayload, type ZhipuVideoInput } from '../server/zhipu';

const baseInput: ZhipuVideoInput = {
  apiKey: 'test-key',
  prompt: 'A slow dolly through a neon-lit alley.',
  aspectRatio: '16:9',
  durationSeconds: 5,
  resolution: '1080p',
};

describe('Zhipu payload', () => {
  it('matches the CogVideoX request schema without unsupported duration', () => {
    expect(buildZhipuPayload(baseInput)).toEqual({
      model: 'cogvideox-flash',
      prompt: baseInput.prompt,
      size: '1920x1080',
    });
  });

  it('maps vertical output and includes reference images as data URLs', () => {
    expect(
      buildZhipuPayload({
        ...baseInput,
        aspectRatio: '9:16',
        image: { base64: 'YWJj', mimeType: 'image/png' },
      }),
    ).toEqual({
      model: 'cogvideox-flash',
      prompt: baseInput.prompt,
      size: '1080x1920',
      image_url: 'data:image/png;base64,YWJj',
    });
  });

  it('can omit the optional size for the compatibility fallback', () => {
    expect(buildZhipuPayload(baseInput, false)).toEqual({
      model: 'cogvideox-flash',
      prompt: baseInput.prompt,
    });
  });
});
