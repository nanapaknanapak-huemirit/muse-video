import { Plugin } from '@opencode/plugin';
import {
  buildClipsResult,
  buildShowResult,
  resolveExportDir,
} from './lib.ts';

export default Plugin.define({
  id: 'muse-video',
  async setup(ctx) {
    const exportDir = () => resolveExportDir(ctx.location.directory);

    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: 'muse_video',
        description: 'Browse and show videos rendered by the local Muse Video studio.',
      });

      editor.add({
        name: 'clips',
        description:
          'List finished Muse Video clips exported to the local opencode-media folder with their absolute file paths, provider, model, duration and prompt.',
        input: {
          type: 'object',
          properties: {
            limit: {
              type: 'number',
              description: 'Maximum number of clips to list (default 20).',
            },
          },
          additionalProperties: false,
        },
        options: { namespace: 'muse_video', codemode: false },
        execute: async (input) => {
          const limit = (input as { limit?: number }).limit;
          return buildClipsResult(exportDir(), limit);
        },
      });

      editor.add({
        name: 'show',
        description:
          'Share a finished Muse Video clip (newest by default) as a video file in this session for models that accept video input or the Media tab. For full-audio playback of finished promo clips, open the exported MP4 in VLC or another external player instead. Optionally pass a clip id, filename fragment, or prompt text to pick a specific clip.',
        input: {
          type: 'object',
          properties: {
            clip: {
              type: 'string',
              description: 'Clip id, filename fragment, prompt text, or "latest" (default: latest).',
            },
          },
          additionalProperties: false,
        },
        options: { namespace: 'muse_video', codemode: false },
        execute: async (input) => buildShowResult(exportDir(), (input as { clip?: string }).clip),
      });
    });
  },
});
