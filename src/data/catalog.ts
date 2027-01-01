export const ASPECT_RATIOS = ['16:9', '9:16'] as const;
export const RESOLUTIONS = ['360p', '720p', '1080p'] as const;
export const DURATIONS = [5, 10, 15] as const;

export type AspectRatio = (typeof ASPECT_RATIOS)[number];
export type Resolution = (typeof RESOLUTIONS)[number];
export type DurationSeconds = (typeof DURATIONS)[number];
export type GenerationMode = 'text' | 'image';

export const PROVIDER_IDS = ['gemini', 'zhipu', 'clod'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const COST_PER_SECOND: Record<Resolution, number> = {
  '360p': 0.023,
  '720p': 0.07,
  '1080p': 0.104,
};

export const RESOLUTION_LABELS: Record<Resolution, string> = {
  '360p': '360p · Draft',
  '720p': '720p · HD',
  '1080p': '1080p · Upscaled',
};

export interface VideoProvider {
  id: ProviderId;
  modelId: string;
  modelName: string;
  company: string;
  free: boolean;
  freeDailyLimit?: number;
  audio: boolean;
  durations: readonly DurationSeconds[];
  resolutions: readonly Resolution[];
  defaultDuration: DurationSeconds;
  defaultResolution: Resolution;
  maxPromptLength: number;
  costPerSecond: Record<Resolution, number>;
  imageTypes: readonly string[];
  maxImageBytes: number;
  keyLabel: string;
  keyPlaceholder: string;
  keyHelpUrl: string;
  keyHelpLabel: string;
  summary: string;
  cardDescription: string;
  highlights: readonly string[];
  costLabel: string;
  costNote: string;
  connectNote: string;
  imageNote: string;
  waitNote: string;
  progressNote: string;
  retryNote: string;
  keyDescription: string;
  keyNoteTitle: string;
  keyNote: string;
  settingsNote: string;
  lengthTip: string;
}

export const GEMINI_PROVIDER: VideoProvider = {
  id: 'gemini',
  modelId: 'gemini-omni-1.2-flash',
  modelName: 'Gemini Omni Flash',
  company: 'Google',
  free: false,
  audio: true,
  durations: DURATIONS,
  resolutions: RESOLUTIONS,
  defaultDuration: 5,
  defaultResolution: '720p',
  maxPromptLength: 2000,
  costPerSecond: COST_PER_SECOND,
  imageTypes: ['image/jpeg', 'image/png', 'image/webp'],
  maxImageBytes: 8 * 1024 * 1024,
  keyLabel: 'Gemini',
  keyPlaceholder: 'AIzaSy...',
  keyHelpUrl: 'https://aistudio.google.com/apikey',
  keyHelpLabel: 'Get a key in Google AI Studio',
  summary: 'Native audio · 5–15s · 360p–1080p · Paid by Google',
  cardDescription:
    'Longer, dialogue-ready clips with picture and sound generated together. Billed per second by Google on your own project, with the estimate shown before you generate.',
  highlights: [
    'Native audio · dialogue, ambience, music',
    '5, 10 or 15 seconds',
    '360p, 720p or 1080p',
    '16:9 or 9:16',
    'Prompt up to 2,000 characters',
    'Google billing must be enabled',
  ],
  costLabel: 'Est. Google cost',
  costNote: 'billed directly to your key',
  connectNote:
    'Muse Video is free. Add your key from Google AI Studio — it is validated with Google, encrypted on this server and never shown again. Google bills your own project for each clip.',
  imageNote: 'The model treats it as a reference and decides how to bring it to life.',
  waitNote: 'Usually 1–3 minutes',
  progressNote:
    'Picture and sound are generated together. This usually takes one to three minutes — longer clips and 1080p can take a little more.',
  retryNote: 'Failed requests are not billed by Google. Retrying creates a fresh job.',
  keyDescription: 'Gemini Omni Flash runs on your own Google Gemini key, billed directly by Google.',
  keyNoteTitle: 'Google bills your account directly.',
  keyNote:
    'Video generation has no Gemini free tier, so billing must be enabled on your Google AI Studio / Cloud project. A 5s 720p clip costs about $0.35.',
  settingsNote:
    'Create a key in Google AI Studio on a project with billing enabled. Gemini video generation has no free tier.',
  lengthTip: 'Five seconds is ideal for a single beat. Use ten or fifteen for dialogue or a camera move.',
};

export const ZHIPU_PROVIDER: VideoProvider = {
  id: 'zhipu',
  modelId: 'cogvideox-flash',
  modelName: 'CogVideoX-Flash',
  company: 'Zhipu AI',
  free: true,
  audio: false,
  durations: [5],
  resolutions: ['1080p'],
  defaultDuration: 5,
  defaultResolution: '1080p',
  maxPromptLength: 512,
  costPerSecond: { '360p': 0, '720p': 0, '1080p': 0 },
  imageTypes: ['image/jpeg', 'image/png'],
  maxImageBytes: 5 * 1024 * 1024,
  keyLabel: 'Zhipu',
  keyPlaceholder: 'Paste your Zhipu API key',
  keyHelpUrl: 'https://bigmodel.cn/apikey',
  keyHelpLabel: 'Get a key at Zhipu BigModel',
  summary: 'Silent · 5s · 1080p · Free on Zhipu',
  cardDescription:
    'Quick visual ideas and establishing shots without a per-clip bill. A single silent 5-second beat, rendered at 1080p on Zhipu’s free CogVideoX-Flash model.',
  highlights: [
    'Silent · no audio',
    '5 seconds · 1080p',
    '16:9 or 9:16',
    'Prompt up to 512 characters',
    'JPEG/PNG image up to 5 MB',
    'Zhipu free-model rate limits apply',
  ],
  costLabel: 'Cost',
  costNote: 'no per-clip charge from Zhipu',
  connectNote:
    'CogVideoX-Flash is free on Zhipu BigModel. Add your Zhipu key — validated with Zhipu, encrypted on this server and never shown again. Zhipu account eligibility and free-model rate limits apply.',
  imageNote: 'CogVideoX-Flash uses it as the starting frame.',
  waitNote: 'Usually 2–5 minutes',
  progressNote:
    'CogVideoX-Flash is rendering a silent 5-second clip. Free generations can queue during busy periods and usually take a few minutes.',
  retryNote: 'This free model has no per-clip charge. Retrying creates a fresh job.',
  keyDescription: 'CogVideoX-Flash is free on Zhipu BigModel — generation runs on your own Zhipu API key.',
  keyNoteTitle: 'CogVideoX-Flash is free on Zhipu BigModel.',
  keyNote:
    'There is no per-clip charge from Zhipu, but you need a Zhipu account and free-model rate and concurrency limits apply. Clips are 5 seconds, 1080p and silent.',
  settingsNote:
    'Create a Zhipu BigModel API key. CogVideoX-Flash is listed as a free model; Zhipu account eligibility and free-model rate limits apply.',
  lengthTip: 'CogVideoX-Flash renders a single 5-second beat. Save longer ideas for Gemini Omni Flash or CLōD LTX 2.5.',
};

export const CLOD_PROVIDER: VideoProvider = {
  id: 'clod',
  modelId: 'clod/ltx-2p5',
  modelName: 'LTX 2.5',
  company: 'CLōD',
  free: true,
  freeDailyLimit: 3,
  audio: true,
  durations: [5, 10],
  resolutions: ['720p'],
  defaultDuration: 5,
  defaultResolution: '720p',
  maxPromptLength: 2000,
  costPerSecond: { '360p': 0, '720p': 0, '1080p': 0 },
  imageTypes: ['image/jpeg', 'image/png'],
  maxImageBytes: 6 * 1024 * 1024,
  keyLabel: 'CLōD',
  keyPlaceholder: 'Paste your CLōD API key',
  keyHelpUrl: 'https://app.clod.io/',
  keyHelpLabel: 'Get a free key at CLōD',
  summary: 'With sound · 5–10s · 720p · 3 free/day on CLōD',
  cardDescription:
    'A daily free allowance of three clips on CLōD’s LTX 2.5 model: 5 or 10 seconds at 720p with sound, from text or a starting image.',
  highlights: [
    '3 free videos per day · no card',
    'With sound · 5 or 10 seconds',
    '720p HD · 16:9 or 9:16',
    'Prompt up to 2,000 characters',
    'JPEG/PNG image up to 6 MB',
    'Daily allowance resets at 00:00 UTC',
  ],
  costLabel: 'Cost',
  costNote: '3 free videos/day on CLōD',
  connectNote:
    'CLōD includes 3 free videos per day. Add your CLōD key — validated with CLōD, encrypted on this server and never shown again. The free allowance resets at 00:00 UTC; paid top-ups are optional.',
  imageNote: 'LTX 2.5 uses it as the starting frame.',
  waitNote: 'Usually 1–3 minutes',
  progressNote:
    'LTX 2.5 is rendering your clip with sound. Free generations can queue during busy periods and usually take a few minutes.',
  retryNote: 'Failed requests are not billed by CLōD. Retrying creates a fresh job.',
  keyDescription: 'LTX 2.5 includes 3 free videos per day on CLōD — generation runs on your own CLōD API key.',
  keyNoteTitle: 'CLōD includes 3 free videos per day.',
  keyNote:
    'No card is needed for the daily free allowance. It resets at 00:00 UTC and applies per CLōD user or team; requests beyond it are refused unless you add optional credit.',
  settingsNote:
    'Create a free key at CLōD. New accounts get 3 free videos per day with no card; the allowance resets daily at 00:00 UTC.',
  lengthTip: 'Five seconds is ideal for a single beat. Use ten for a fuller scene or camera move.',
};

export const PROVIDERS: readonly VideoProvider[] = [GEMINI_PROVIDER, ZHIPU_PROVIDER, CLOD_PROVIDER];

export const PROVIDER_MAP: Record<ProviderId, VideoProvider> = {
  gemini: GEMINI_PROVIDER,
  zhipu: ZHIPU_PROVIDER,
  clod: CLOD_PROVIDER,
};

export const MODEL_ID = GEMINI_PROVIDER.modelId;
export const MODEL_NAME = GEMINI_PROVIDER.modelName;
export const MODEL_PROVIDER = GEMINI_PROVIDER.company;

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value);
}

export function resolveProviderId(value: unknown): ProviderId {
  return isProviderId(value) ? value : 'gemini';
}

export function providerFor(id: ProviderId): VideoProvider {
  return PROVIDER_MAP[id];
}

export function providerBadge(provider: VideoProvider): string {
  if (provider.freeDailyLimit) return `${provider.freeDailyLimit}/day free`;
  return provider.free ? 'Free' : 'Paid API';
}

export function providerPriceLabel(provider: VideoProvider): string {
  if (provider.freeDailyLimit) return `${provider.freeDailyLimit}/day`;
  return provider.free ? '$0' : 'Usage';
}

export function imageTypesLabel(provider: VideoProvider): string {
  const labels = provider.imageTypes.map((type) =>
    type === 'image/jpeg' ? 'JPEG' : type === 'image/png' ? 'PNG' : type === 'image/webp' ? 'WebP' : type,
  );
  if (labels.length <= 1) return labels[0] ?? 'image';
  return `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`;
}

export function estimateCostFor(
  providerId: ProviderId,
  resolution: Resolution,
  durationSeconds: number,
): number {
  const rate = PROVIDER_MAP[providerId].costPerSecond[resolution] ?? 0;
  return Number((rate * durationSeconds).toFixed(3));
}

export function estimateCost(resolution: Resolution, durationSeconds: number): number {
  return estimateCostFor('gemini', resolution, durationSeconds);
}

export interface InspirationItem {
  id: string;
  title: string;
  prompt: string;
  category: string;
  video: string;
  poster: string;
  aspect: AspectRatio;
}

export const INSPIRATION: InspirationItem[] = [
  {
    id: 'family-elephant',
    title: 'An unexpected guest',
    prompt:
      'A warm family dinner in a cozy dining room is interrupted by an elephant peeking through the doorway. The family reacts with delight; handheld camera, natural window light, cinematic realism.',
    category: 'Cinematic',
    video: '/gallery/aigc-01.mp4',
    poster: '/gallery/aigc-01.webp',
    aspect: '16:9',
  },
  {
    id: 'porch-laugh',
    title: 'Porch laughter',
    prompt:
      'A father and his daughter share a quiet laugh on a sunlit wooden porch. Gentle breeze moves the leaves behind them; intimate close-up, shallow depth of field, warm afternoon light.',
    category: 'Portrait',
    video: '/gallery/aigc-02.mp4',
    poster: '/gallery/aigc-02.webp',
    aspect: '16:9',
  },
  {
    id: 'paper-bird',
    title: 'Twilight flight',
    prompt:
      'A luminous paper bird glides between dark pine trees at twilight, glowing softly against the last blue light of the sky. Slow tracking shot, dreamlike atmosphere, shallow focus.',
    category: 'Nature',
    video: '/gallery/aigc-03.mp4',
    poster: '/gallery/aigc-03.webp',
    aspect: '16:9',
  },
  {
    id: 'kitchen-selfie',
    title: 'Kitchen cam',
    prompt:
      'Handheld camcorder-style selfie of a young woman smiling in a bright messy kitchen, a red REC indicator in the corner. Natural morning light, subtle film grain, authentic home-video feel.',
    category: 'Portrait',
    video: '/gallery/cine-01.mp4',
    poster: '/gallery/cine-01.webp',
    aspect: '16:9',
  },
  {
    id: 'talk-show',
    title: 'Late night punchline',
    prompt:
      'A charismatic late-night talk show host in a dark suit delivers a deadpan joke to camera, neon studio lights and a blurred sign behind him. Cinematic close-up, slow push-in, crisp studio sound.',
    category: 'Cinematic',
    video: '/gallery/cine-02.mp4',
    poster: '/gallery/cine-02.webp',
    aspect: '16:9',
  },
  {
    id: 'orange-juggle',
    title: 'Warm room, one orange',
    prompt:
      'A young man in a dark tank top calmly juggles a single orange in a cozy room filled with warm string lights. Medium shot, soft bokeh, playful expression, rich ambient room tone.',
    category: 'Portrait',
    video: '/gallery/cine-03.mp4',
    poster: '/gallery/cine-03.webp',
    aspect: '16:9',
  },
  {
    id: 'ceramic-mug',
    title: 'Ceramic morning',
    prompt:
      'Slow orbit around a handcrafted ceramic mug on a pale wooden table beside a bright window. Soft steam rises; gentle morning light, product beauty shot, shallow depth of field, calm café sounds.',
    category: 'Product',
    video: '/videos/gemini-omni-mug.mp4',
    poster: '/gallery/gemini-omni-mug.webp',
    aspect: '16:9',
  },
  {
    id: 'seaside-village',
    title: 'Seaside postcard',
    prompt:
      'A tiny seaside village of colorful houses wakes up above a turquoise bay while white birds circle in a pastel sunrise. Gentle camera drift, storybook illustration style, peaceful and bright.',
    category: 'Nature',
    video: '/videos/happywan-village.mp4',
    poster: '/gallery/happywan-village.webp',
    aspect: '16:9',
  },
  {
    id: 'storm-conductor',
    title: 'Storm conductor',
    prompt:
      'A conductor in a long black coat raises his baton on a windswept mountaintop as dark storm clouds swirl behind him. Dramatic low angle, cinematic epic lighting, swelling orchestral music.',
    category: 'Cinematic',
    video: '/videos/kling-4-5-conductor.mp4',
    poster: '/gallery/kling-4-5-conductor.webp',
    aspect: '16:9',
  },
  {
    id: 'guitar-strings',
    title: 'Acoustic close-up',
    prompt:
      'Extreme close-up of fingers sliding across the strings of a weathered acoustic guitar, warm sunlight flickering through a window. Shallow focus, intimate folk-music rhythm.',
    category: 'Music',
    video: '/videos/muse-video-2-busker.mp4',
    poster: '/gallery/muse-video-2-busker.webp',
    aspect: '16:9',
  },
  {
    id: 'wok-fire',
    title: 'Wok fire',
    prompt:
      'A chef tosses fresh vegetables in a blazing wok inside a busy restaurant kitchen. Flames leap up in slow motion; quick handheld camera, rich orange light, sizzling sounds.',
    category: 'Food',
    video: '/videos/seedance-2-6-wok.mp4',
    poster: '/gallery/seedance-2-6-wok.webp',
    aspect: '16:9',
  },
  {
    id: 'latte-pour',
    title: 'Latte pour',
    prompt:
      'A barista pours steamed milk into a ceramic cup, swirling a perfect latte-art rosetta. Cozy café morning, warm backlight, close-up hands, soft ambient chatter and espresso steam.',
    category: 'Food',
    video: '/videos/wan-3-0-barista.mp4',
    poster: '/gallery/wan-3-0-barista.webp',
    aspect: '16:9',
  },
];

export const INSPIRATION_CATEGORIES = ['All', 'Cinematic', 'Portrait', 'Nature', 'Product', 'Food', 'Music'];

export interface TemplateItem {
  id: string;
  title: string;
  description: string;
  category: string;
  poster: string;
  prompt: string;
  aspect: AspectRatio;
  duration: DurationSeconds;
  resolution: Resolution;
}

export const TEMPLATES: TemplateItem[] = [
  {
    id: 'product-hero',
    title: 'Product hero',
    description: 'A clean, looping product shot with soft light.',
    category: 'Product',
    poster: '/gallery/gemini-omni-mug.webp',
    prompt:
      'A slow cinematic product shot orbiting a handcrafted ceramic mug on a pale wooden table beside a bright window. Soft steam rises, gentle morning light, shallow depth of field, calm café ambience.',
    aspect: '16:9',
    duration: 5,
    resolution: '720p',
  },
  {
    id: 'cafe-story',
    title: 'Cafe morning',
    description: 'Warm coffee-shop atmosphere in three shots.',
    category: 'Food',
    poster: '/gallery/wan-3-0-barista.webp',
    prompt:
      'A barista pours steamed milk into a ceramic cup, swirling latte art, then slides the cup across the counter. Cozy cafe morning, warm backlight, close-up, soft ambient chatter.',
    aspect: '9:16',
    duration: 5,
    resolution: '720p',
  },
  {
    id: 'animated-postcard',
    title: 'Animated postcard',
    description: 'A storybook world that moves like a painting.',
    category: 'Animation',
    poster: '/gallery/happywan-village.webp',
    prompt:
      'A tiny seaside village of colorful houses comes alive at sunrise: white birds circle, fishing boats bob, curtains flutter in open windows. Gentle camera drift, hand-painted storybook animation.',
    aspect: '16:9',
    duration: 10,
    resolution: '720p',
  },
  {
    id: 'midnight-concert',
    title: 'Midnight concert',
    description: 'Epic performance energy with swelling sound.',
    category: 'Music',
    poster: '/gallery/kling-4-5-conductor.webp',
    prompt:
      'A conductor in a long black coat sweeps his baton through a dramatic crescendo on a mountaintop as storm clouds part behind him. Low angle, cinematic epic lighting, orchestral music swells.',
    aspect: '16:9',
    duration: 10,
    resolution: '720p',
  },
  {
    id: 'street-food',
    title: 'Street food sizzle',
    description: 'High-energy food clip for social feeds.',
    category: 'Food',
    poster: '/gallery/seedance-2-6-wok.webp',
    prompt:
      'A chef tosses fresh vegetables in a blazing wok inside a busy restaurant kitchen. Flames leap up in slow motion, quick handheld camera, rich orange light, sizzling sound.',
    aspect: '9:16',
    duration: 5,
    resolution: '720p',
  },
  {
    id: 'acoustic-session',
    title: 'Acoustic session',
    description: 'Intimate live-music close-up.',
    category: 'Music',
    poster: '/gallery/muse-video-2-busker.webp',
    prompt:
      'Extreme close-up of fingers sliding across the strings of a weathered acoustic guitar, warm sunlight flickering through a window. Shallow focus, intimate folk rhythm.',
    aspect: '16:9',
    duration: 10,
    resolution: '720p',
  },
  {
    id: 'night-market',
    title: 'Night market portrait',
    description: 'A lively street portrait with natural dialogue.',
    category: 'Portrait',
    poster: '/gallery/grok-imagine-vendor.webp',
    prompt:
      'A smiling street-food vendor in a red night-market stall looks up and says, "Fresh and hot, come get it!" while steam rises from the grill. Handheld medium shot, warm string lights, lively ambience.',
    aspect: '16:9',
    duration: 5,
    resolution: '720p',
  },
  {
    id: 'porch-story',
    title: 'Porch story',
    description: 'A small human moment with cinematic warmth.',
    category: 'Portrait',
    poster: '/gallery/aigc-02.webp',
    prompt:
      'A father and daughter share a quiet laugh on a sunlit wooden porch. A gentle breeze moves the leaves behind them; intimate close-up, shallow depth of field, warm afternoon light.',
    aspect: '16:9',
    duration: 10,
    resolution: '1080p',
  },
];

export interface TrendingItem {
  id: string;
  title: string;
  tag: string;
  prompt: string;
  video: string;
  poster: string;
  aspect: AspectRatio;
  duration: DurationSeconds;
}

export const TRENDING: TrendingItem[] = [
  {
    id: 'trend-conductor',
    title: 'Storm conductor',
    tag: 'Cinematic',
    prompt:
      'A conductor in a long black coat raises his baton on a windswept mountaintop as dark storm clouds swirl behind him. Dramatic low angle, epic lightning, swelling orchestral music.',
    video: '/videos/kling-4-5-conductor.mp4',
    poster: '/gallery/kling-4-5-conductor.webp',
    aspect: '16:9',
    duration: 5,
  },
  {
    id: 'trend-wok',
    title: 'Wok fire',
    tag: 'Food',
    prompt:
      'A chef tosses fresh vegetables in a blazing wok in a busy kitchen. Flames leap up in slow motion, quick handheld camera, rich orange light, sizzling sound.',
    video: '/videos/seedance-2-6-wok.mp4',
    poster: '/gallery/seedance-2-6-wok.webp',
    aspect: '9:16',
    duration: 5,
  },
  {
    id: 'trend-latte',
    title: 'Latte pour',
    tag: 'Product',
    prompt:
      'Close-up of a barista pouring steamed milk into a ceramic cup, swirling a perfect latte-art rosetta. Warm cafe backlight, soft ambient chatter.',
    video: '/videos/wan-3-0-barista.mp4',
    poster: '/gallery/wan-3-0-barista.webp',
    aspect: '9:16',
    duration: 5,
  },
  {
    id: 'trend-mug',
    title: 'Ceramic morning',
    tag: 'Product',
    prompt:
      'Slow orbit around a handcrafted ceramic mug on a pale wooden table beside a bright window. Steam rises, soft morning light, product beauty shot, calm cafe ambience.',
    video: '/videos/gemini-omni-mug.mp4',
    poster: '/gallery/gemini-omni-mug.webp',
    aspect: '16:9',
    duration: 5,
  },
  {
    id: 'trend-busker',
    title: 'Acoustic close-up',
    tag: 'Music',
    prompt:
      'Close-up of fingers sliding across the strings of a weathered acoustic guitar, warm sunlight flickering through a window. Shallow focus, intimate folk rhythm.',
    video: '/videos/muse-video-2-busker.mp4',
    poster: '/gallery/muse-video-2-busker.webp',
    aspect: '16:9',
    duration: 5,
  },
  {
    id: 'trend-village',
    title: 'Seaside storybook',
    tag: 'Animation',
    prompt:
      'A tiny seaside village of colorful houses wakes up above a turquoise bay while white birds circle in a pastel sunrise. Gentle camera drift, storybook illustration style.',
    video: '/videos/happywan-village.mp4',
    poster: '/gallery/happywan-village.webp',
    aspect: '16:9',
    duration: 5,
  },
  {
    id: 'trend-vendor',
    title: 'Night market',
    tag: 'Portrait',
    prompt:
      'A smiling street-food vendor in a red night-market stall looks up and says, "Fresh and hot, come get it!" while steam rises from the grill. Handheld medium shot, warm lights.',
    video: '/videos/grok-imagine-vendor.mp4',
    poster: '/gallery/grok-imagine-vendor.webp',
    aspect: '16:9',
    duration: 5,
  },
  {
    id: 'trend-porch',
    title: 'Porch laughter',
    tag: 'Portrait',
    prompt:
      'A father and daughter share a quiet laugh on a sunlit wooden porch. Gentle breeze moves the leaves; intimate close-up, shallow depth of field, warm afternoon light.',
    video: '/gallery/aigc-02.mp4',
    poster: '/gallery/aigc-02.webp',
    aspect: '16:9',
    duration: 5,
  },
];

export const PROMPT_IDEAS = [
  'A neon-lit samurai walks through rainy Tokyo streets at night, reflections on wet asphalt, cinematic slow motion, distant city hum.',
  'Aerial drone shot flying over a misty mountain range at sunrise, golden light breaking through the clouds, wind and birdsong.',
  'A golden retriever puppy runs across a sunny wildflower meadow in slow motion, shallow depth of field, soft ambient music.',
  'An astronaut drifts weightlessly beside a glowing blue Earth, cinematic sci-fi, ultra detailed, quiet breathing and radio crackle.',
  'A vintage convertible drives down a coastal highway at golden hour, ocean sparkling, film grain, warm engines and surf.',
  'A cozy wooden cabin in a snowy pine forest at dusk, warm windows glowing, gentle snowfall, crackling fireplace inside.',
  'A futuristic city flythrough at night with flying cars and towering neon holograms, cyberpunk, cinematic, synth ambience.',
  'A luxury perfume bottle slowly rotates on polished marble, soft reflections, product beauty shot, elegant ambient chime.',
  'A paper airplane glides through a sunlit library in one continuous shot, spinning between bookshelves, soft page rustle.',
  'A tiny robot gardener waters glowing flowers in a moonlit greenhouse, gentle tracking shot, whimsical animation, soft music.',
];

export const FEATURES = [
  {
    icon: 'Type',
    title: 'Three video tracks',
    description:
      'Start free on Zhipu CogVideoX-Flash or CLōD LTX 2.5, or switch to Gemini Omni Flash for longer clips with native sound.',
  },
  {
    icon: 'Image',
    title: 'Image to video',
    description:
      'Drop in a photo, illustration or product shot and tell the model how it should move. All three tracks support image-to-video.',
  },
  {
    icon: 'AudioLines',
    title: 'Sound on two tracks',
    description:
      'CLōD LTX 2.5 and Gemini Omni Flash generate picture and sound together. Zhipu CogVideoX-Flash is silent.',
  },
  {
    icon: 'ShieldCheck',
    title: 'Private by design',
    description:
      'Your API keys are encrypted on our server and never shown again. Generations live only in your private history.',
  },
];

export const QUICK_PROMPTS = [
  'Neon samurai in the rain',
  'Drone over misty mountains',
  'Slow-motion latte pour',
  'Paper airplane through a library',
  'Retro road trip at sunset',
];
