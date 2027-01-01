import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  ChevronDown,
  Clapperboard,
  Clock3,
  Gift,
  Image as ImageIcon,
  Info,
  KeyRound,
  Play,
  ShieldCheck,
  Sparkles,
  Type,
  VolumeX,
  WandSparkles,
  Zap,
} from 'lucide-react';
import {
  ASPECT_RATIOS,
  FEATURES,
  INSPIRATION,
  PROVIDERS,
  PROMPT_IDEAS,
  QUICK_PROMPTS,
  TEMPLATES,
  TRENDING,
  estimateCostFor,
  providerBadge,
  providerFor,
  type AspectRatio,
  type DurationSeconds,
  type ProviderId,
  type Resolution,
} from '../data/catalog';
import { HoverVideo } from '../components/HoverVideo';
import { Button, Pill } from '../components/ui';
import { assetUrl } from '../lib/asset';
import { formatUsd } from '../lib/format';

const FEATURE_ICONS = { Type, Image: ImageIcon, AudioLines, ShieldCheck } as const;

const FAQS = [
  {
    q: 'Is Muse Video really free?',
    a: 'Yes. Muse Video never charges a subscription or sells credits. Start free with Zhipu CogVideoX-Flash (silent) or CLōD LTX 2.5 (3 videos/day with sound), or connect a Google Gemini key for paid longer clips with native sound. Each provider bills or limits your own account directly — we add no markup.',
  },
  {
    q: 'How does “bring your own key” work?',
    a: 'Create a Zhipu, CLōD or Gemini key, paste it into Settings, and our server validates it with that provider. Keys are encrypted with AES-256-GCM, never returned to your browser after saving, and only decrypted while your own clip is rendering.',
  },
  {
    q: 'Do I need billing enabled?',
    a: 'Gemini Omni Flash has no free tier, so your Google AI Studio or Cloud project needs billing enabled. CogVideoX-Flash is free on Zhipu BigModel, and CLōD includes 3 free videos per day with no card. Free-tier eligibility, daily allowances and rate limits still apply.',
  },
  {
    q: 'What can I create with CogVideoX-Flash?',
    a: 'A 5-second, 1080p silent clip in 16:9 or 9:16, from a text prompt of up to 512 characters or a JPEG/PNG image up to 5 MB. It is ideal for quick visual ideas and establishing shots without a per-clip bill.',
  },
  {
    q: 'What can I create with CLōD LTX 2.5?',
    a: 'A 5 or 10-second 720p clip with sound in 16:9 or 9:16, from a prompt of up to 2,000 characters or a JPEG/PNG starting image up to 6 MB. CLōD includes 3 free videos per day, resetting at 00:00 UTC; paid top-ups are optional.',
  },
  {
    q: 'What can I create with Gemini Omni Flash?',
    a: 'Text-to-video and image-to-video clips from 5 to 15 seconds, in 16:9 or 9:16, at 360p, 720p or 1080p (upscaled). Dialogue, ambience, music and sound effects are generated together with the picture.',
  },
  {
    q: 'Where are my clips stored?',
    a: 'Every clip is saved privately in your History on this server. Only you can open or download it. You can delete a clip or your whole account at any time, which removes the database records and local files.',
  },
  {
    q: 'What happens if a generation fails?',
    a: 'If a provider rejects the request, your key hits a limit or the server restarts mid-render, the job is marked failed with the reason. You can retry it with the same prompt and settings. Failed Gemini requests are not billed by Google; Zhipu has no per-clip charge and failed CLōD jobs are not billed.',
  },
];

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  format?: (value: T) => string;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-faint">{label}</p>
      <div className="inline-flex items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/25 p-1">
        {options.map((option) => (
          <button
            key={String(option)}
            type="button"
            onClick={() => onChange(option)}
            className={clsx(
              'ring-focus h-7 rounded-lg px-2.5 text-xs font-semibold transition',
              value === option
                ? 'bg-white/12 text-cream shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                : 'text-faint hover:text-muted',
            )}
          >
            {format ? format(option) : String(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: { label: string; to: string };
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#b8a6ff]">{eyebrow}</p>
        ) : null}
        <h2 className="font-display text-2xl font-bold tracking-tight text-cream sm:text-[32px] sm:leading-tight">
          {title}
        </h2>
        {description ? <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-[15px]">{description}</p> : null}
      </div>
      {action ? (
        <Link
          to={action.to}
          className="ring-focus inline-flex shrink-0 items-center gap-1.5 rounded-lg text-sm font-semibold text-[#cbbdff] transition hover:text-white"
        >
          {action.label} <ArrowRight size={15} />
        </Link>
      ) : null}
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [providerId, setProviderId] = useState<ProviderId>('zhipu');
  const provider = providerFor(providerId);
  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState<AspectRatio>('16:9');
  const [duration, setDuration] = useState<DurationSeconds>(5);
  const [resolution, setResolution] = useState<Resolution>('1080p');

  const cost = useMemo(
    () => estimateCostFor(providerId, resolution, duration),
    [providerId, resolution, duration],
  );
  const promptWithinLimit = prompt.length <= provider.maxPromptLength;
  const canGenerate = prompt.trim().length >= 3 && promptWithinLimit;

  const selectProvider = (next: ProviderId) => {
    if (next === providerId) return;
    const nextModel = providerFor(next);
    setProviderId(next);
    if (!(nextModel.durations as readonly number[]).includes(duration)) {
      setDuration(nextModel.defaultDuration);
    }
    if (!(nextModel.resolutions as readonly string[]).includes(resolution)) {
      setResolution(nextModel.defaultResolution);
    }
  };

  const pickPrompt = (idea: string) => {
    setPrompt(idea.slice(0, provider.maxPromptLength));
  };

  const goToGenerate = (overrides?: {
    prompt?: string;
    aspect?: AspectRatio;
    duration?: DurationSeconds;
    resolution?: Resolution;
    provider?: ProviderId;
  }) => {
    const targetProviderId = overrides?.provider ?? providerId;
    const targetProvider = providerFor(targetProviderId);
    const requestedDuration = overrides?.duration ?? duration;
    const requestedResolution = overrides?.resolution ?? resolution;
    const params = new URLSearchParams();
    params.set('provider', targetProviderId);
    params.set('prompt', overrides?.prompt ?? prompt.trim());
    params.set('aspect', overrides?.aspect ?? aspect);
    params.set(
      'duration',
      String((targetProvider.durations as readonly number[]).includes(requestedDuration)
        ? requestedDuration
        : targetProvider.defaultDuration),
    );
    params.set(
      'resolution',
      (targetProvider.resolutions as readonly string[]).includes(requestedResolution)
        ? requestedResolution
        : targetProvider.defaultResolution,
    );
    navigate(`/generate?${params.toString()}`);
  };

  const surpriseMe = () => {
    const choices = PROMPT_IDEAS.filter((idea) => idea !== prompt);
    pickPrompt(choices[Math.floor(Math.random() * choices.length)] ?? PROMPT_IDEAS[0]);
  };

  const previewItems = INSPIRATION.slice(0, 6);

  return (
    <div>
      {/* Hero */}
      <section className="hero-grain relative overflow-hidden border-b border-white/[0.06]">
        <div className="absolute inset-0">
          <video
            className="hero-video h-full w-full object-cover opacity-[0.62]"
            src={assetUrl('/hero.mp4')}
            poster={assetUrl('/hero-poster.webp')}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/10 to-ink/50" />
          <div className="orb left-[55%] top-[-20%] h-[420px] w-[420px] bg-accent/25" />
          <div className="orb bottom-[-25%] right-[5%] h-[360px] w-[360px] bg-pink/15" />
        </div>

        <div className="relative mx-auto max-w-[1240px] px-4 pb-32 pt-10 sm:px-6 sm:pt-16 lg:px-8 lg:pb-36 lg:pt-20">
          <div className="max-w-[760px]">
            <div className="fade-up inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-[11px] font-semibold text-[#ded5ff] backdrop-blur-md">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/20 text-accent">
                <Sparkles size={12} />
              </span>
              Three BYOK video tracks
              <span className="mx-0.5 h-3 w-px bg-white/15" />
              <span className="text-muted">Zhipu &amp; CLōD free · Gemini with sound</span>
            </div>

            <h1 className="fade-up mt-5 font-display text-[43px] font-extrabold leading-[0.98] tracking-[-0.045em] text-cream sm:text-[64px] lg:text-[76px]">
              Imagine it.
              <br />
              <span className="text-gradient">Watch it come alive.</span>
            </h1>

            <p className="fade-up mt-6 max-w-[610px] text-[16px] leading-relaxed text-[#c3c0d6] sm:text-lg">
              Turn a sentence or a photo into cinematic video. Start free with a silent 5-second clip on CogVideoX-Flash
              or a 5–10 second clip with sound on CLōD, or connect Gemini Omni Flash for clips up to 15 seconds with
              native sound.
            </p>

            <div className="fade-up mt-7 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                onClick={() => document.getElementById('home-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
              >
                <WandSparkles size={18} /> Start creating
              </Button>
              <Link
                to="/inspiration"
                className="ring-focus inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/12 bg-black/25 px-5 text-[15px] font-semibold text-cream backdrop-blur-md transition hover:border-white/25 hover:bg-white/[0.08]"
              >
                <Play size={15} /> Explore inspiration
              </Link>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs text-[#aaa7bd]">
              {[
                ['Free on Zhipu & CLōD', Gift],
                ['Sound on Gemini & CLōD', AudioLines],
                ['Up to 1080p', Zap],
                ['16:9 & 9:16', ImageIcon],
              ].map(([label, Icon]) => {
                const IconComponent = Icon as typeof Clock3;
                return (
                  <span key={label as string} className="inline-flex items-center gap-2">
                    <IconComponent size={15} className="text-[#b7a5ff]" />
                    {label as string}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Hero composer */}
      <section id="home-composer" className="relative z-10 mx-auto -mt-24 max-w-[1120px] px-4 sm:px-6 lg:px-8">
        <div className="glass-strong rounded-[26px] p-4 shadow-[0_30px_80px_-25px_rgba(0,0,0,0.9)] sm:p-5 lg:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b6cff] to-[#c084fc] text-white">
                <Sparkles size={16} />
              </span>
              <div>
                <p className="text-sm font-semibold text-cream">Try the studio right here</p>
                <p className="text-[11px] text-faint">Describe a scene. We’ll open it in the generator.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={surpriseMe}
              className="ring-focus inline-flex items-center gap-1.5 self-start rounded-lg text-xs font-semibold text-[#c7b8ff] transition hover:text-white"
            >
              <WandSparkles size={14} /> Surprise me
            </button>
          </div>

          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            {PROVIDERS.map((option) => {
              const active = option.id === providerId;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => selectProvider(option.id)}
                  className={clsx(
                    'ring-focus flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition',
                    active
                      ? 'border-accent/45 bg-accent/[0.10] shadow-[inset_0_0_0_1px_rgba(155,123,255,0.14)]'
                      : 'border-white/[0.07] bg-black/20 hover:border-white/15 hover:bg-white/[0.03]',
                  )}
                >
                  <span
                    className={clsx(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      active ? 'bg-accent/20 text-accent' : 'bg-white/[0.05] text-muted',
                    )}
                  >
                    {option.free ? <Gift size={15} /> : <Clapperboard size={15} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-cream">{option.modelName}</span>
                      <span
                        className={clsx(
                          'rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                          option.free
                            ? 'border-success/25 bg-success/10 text-emerald-300'
                            : 'border-accent/25 bg-accent/10 text-[#d3c5ff]',
                        )}
                      >
                        {providerBadge(option)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-faint">{option.summary}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="no-scrollbar -mx-1 mb-3 flex items-center gap-2 overflow-x-auto px-1 pb-1">
            <span className="shrink-0 text-[11px] font-semibold text-faint">Try:</span>
            {QUICK_PROMPTS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  const full = PROMPT_IDEAS.find((p) => p.toLowerCase().includes(idea.toLowerCase().split(' ')[0])) ?? idea;
                  pickPrompt(full);
                }}
                className="ring-focus shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-muted transition hover:border-accent/30 hover:bg-accent/10 hover:text-cream"
              >
                {idea}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-white/[0.09] bg-black/30 transition focus-within:border-accent/60 focus-within:shadow-[0_0_0_3px_rgba(155,123,255,0.12)]">
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder={
                provider.audio
                  ? 'Describe the video and sound you want… e.g. A neon-lit samurai walking through rainy Tokyo streets at night, footsteps on wet asphalt, distant city hum'
                  : 'Describe the silent video you want… e.g. A neon-lit samurai walking through rainy Tokyo streets at night, reflections on wet asphalt, cinematic slow motion'
              }
              rows={3}
              maxLength={provider.maxPromptLength}
              className="min-h-[96px] w-full resize-none bg-transparent px-4 pb-2 pt-4 text-[15px] leading-relaxed text-cream outline-none placeholder:text-faint sm:min-h-[104px]"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-1">
              <span className={clsx('text-[11px]', promptWithinLimit ? 'text-faint' : 'font-semibold text-rose-300')}>
                {prompt.length.toLocaleString()} / {provider.maxPromptLength.toLocaleString()}
                {!promptWithinLimit ? ` · shorten by ${prompt.length - provider.maxPromptLength}` : ''}
              </span>
              <div className="flex items-center gap-2">
                <Link
                  to={`/generate?mode=image&provider=${providerId}`}
                  className="ring-focus hidden items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:text-cream sm:inline-flex"
                >
                  <ImageIcon size={13} /> Image to video
                </Link>
                <Button
                  size="sm"
                  onClick={() => goToGenerate()}
                  disabled={!canGenerate}
                  className="min-w-[128px]"
                >
                  <Sparkles size={14} /> Generate
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
              <Segmented label="Aspect ratio" options={ASPECT_RATIOS} value={aspect} onChange={setAspect} />
              <Segmented
                label="Duration"
                options={provider.durations}
                value={duration}
                onChange={setDuration}
                format={(value) => `${value}s`}
              />
              <Segmented
                label="Resolution"
                options={provider.resolutions}
                value={resolution}
                onChange={setResolution}
              />
            </div>
            <div className="flex items-center justify-between gap-4 xl:justify-end">
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">{provider.costLabel}</p>
                <p className="mt-0.5 text-sm font-bold text-cream">
                  {provider.free ? 'Free' : formatUsd(cost)}{' '}
                  <span className="text-[11px] font-medium text-faint">· {provider.costNote}</span>
                </p>
              </div>
              <div className="hidden h-10 w-px bg-white/[0.08] xl:block" />
              <div className="text-xs leading-relaxed text-faint xl:max-w-[180px]">
                <span className="inline-flex items-center gap-1 text-muted">
                  <Info size={12} /> {provider.modelName}
                </span>
                <br />
                {provider.audio ? (
                  'Native sound included'
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <VolumeX size={11} /> Silent · no audio
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] space-y-20 px-4 pt-20 sm:px-6 lg:px-8 lg:pt-24">
        {/* Trending */}
        <section>
          <SectionHeader
            eyebrow="Trending right now"
            title="Prompts worth stealing"
            description="Sample clips and prompts from the kinds of scenes all three tracks can create. Tap any card to open its prompt in the studio on your selected track."
            action={{ label: 'Browse inspiration', to: '/inspiration' }}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {TRENDING.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  goToGenerate({
                    prompt: item.prompt,
                    aspect: item.aspect,
                    duration: item.duration,
                    resolution: '720p',
                  })
                }
                className="ring-focus group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-panel-2 text-left transition duration-300 hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-[0_20px_50px_-25px_rgba(155,123,255,0.45)]"
              >
                <div className="aspect-[4/3] w-full sm:aspect-video">
                  <HoverVideo src={item.video} poster={item.poster} alt={item.title} />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5">
                  <Pill className="mb-1.5 border-white/15 bg-black/35 text-[10px] text-white/85" tone="neutral">
                    {item.tag}
                  </Pill>
                  <p className="truncate text-sm font-bold text-white sm:text-[15px]">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/65">{item.prompt}</p>
                </div>
                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/50 px-2 py-1 text-[10px] font-semibold text-white opacity-100 backdrop-blur-md transition group-hover:bg-accent group-hover:text-white sm:opacity-0 sm:group-hover:opacity-100">
                  Use prompt <ArrowUpRight size={11} />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Features */}
        <section>
          <SectionHeader
            eyebrow="Built for real ideas"
            title="Three tracks. Start free, add sound when you need it."
            description="No timeline and no keyframes. Generate a silent clip free on CogVideoX-Flash, a free daily clip with sound on CLōD LTX 2.5, or switch to Gemini Omni Flash for longer clips with picture and sound together."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = FEATURE_ICONS[feature.icon as keyof typeof FEATURE_ICONS] ?? Sparkles;
              return (
                <div key={feature.title} className="card card-hover p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                    <Icon size={19} />
                  </div>
                  <h3 className="mt-4 text-[15px] font-bold text-cream">{feature.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Templates */}
        <section>
          <SectionHeader
            eyebrow="Start from a template"
            title="A strong first frame, in one click"
            description="Pick a starting point, then tweak the prompt, duration and format. Every template opens pre-filled in the studio."
            action={{ label: 'Open blank studio', to: '/generate' }}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() =>
                  goToGenerate({
                    prompt: template.prompt,
                    aspect: template.aspect,
                    duration: template.duration,
                    resolution: template.resolution,
                  })
                }
                className="ring-focus card card-hover group overflow-hidden text-left"
              >
                <div className="relative aspect-[4/3] overflow-hidden">
                  <img
                    src={assetUrl(template.poster)}
                    alt={template.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <span className="rounded-full border border-white/15 bg-black/45 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-md">
                      {template.category}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 flex items-center gap-1.5 text-[10px] font-semibold text-white/85">
                    <span className="rounded-md bg-black/45 px-1.5 py-1 backdrop-blur-sm">{template.aspect}</span>
                    <span className="rounded-md bg-black/45 px-1.5 py-1 backdrop-blur-sm">{template.duration}s</span>
                    <span className="rounded-md bg-black/45 px-1.5 py-1 backdrop-blur-sm">{template.resolution}</span>
                  </div>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-cream">{template.title}</h3>
                    <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-faint transition group-hover:bg-accent group-hover:text-white">
                      <ArrowUpRight size={13} />
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{template.description}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Inspiration preview */}
        <section>
          <SectionHeader
            eyebrow="Made with AI video"
            title="A little inspiration goes a long way"
            description="Sample clips and prompts from the gallery. Hover to preview, then open any idea in the studio with one click."
            action={{ label: 'See the full gallery', to: '/inspiration' }}
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {previewItems.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => goToGenerate({ prompt: item.prompt, aspect: item.aspect, duration: 5, resolution: '720p' })}
                className={clsx(
                  'ring-focus group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-panel-2 text-left transition duration-300 hover:border-accent/35',
                  index === 0 ? 'col-span-2 lg:col-span-1' : '',
                )}
              >
                <div className="aspect-[4/3] w-full">
                  <HoverVideo src={item.video} poster={item.poster} alt={item.title} />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-white/15 bg-black/40 px-2 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur-sm">
                      {item.category}
                    </span>
                    <span className="text-[10px] font-semibold text-white/60">5s · 16:9</span>
                  </div>
                  <p className="mt-2 text-[15px] font-bold text-white">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-white/65">{item.prompt}</p>
                </div>
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/50 px-2.5 py-1.5 text-[11px] font-semibold text-white opacity-100 backdrop-blur-md transition group-hover:bg-accent sm:opacity-0 sm:group-hover:opacity-100">
                  Use this prompt <ArrowUpRight size={12} />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section className="card relative overflow-hidden p-6 sm:p-8 lg:p-10">
          <div className="orb right-[-10%] top-[-50%] h-[360px] w-[360px] bg-accent/20" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:items-center">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#b8a6ff]">How it works</p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-cream sm:text-[38px] sm:leading-tight">
                Three steps from thought to <span className="text-gradient">motion.</span>
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-[15px]">
                No credit packs, no subscriptions, no watermark. Start free on CogVideoX-Flash with your Zhipu key or
                LTX 2.5 with your CLōD key, or connect Gemini for native sound and pay Google directly with zero markup.
              </p>
              <Link to="/generate" className="mt-6 inline-flex">
                <span className="ring-focus inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[#8b6cff] to-[#c084fc] px-5 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(139,108,255,0.8)] transition hover:brightness-110">
                  <Sparkles size={16} /> Open the studio
                </span>
              </Link>
            </div>
            <div className="space-y-3">
              {[
                {
                  n: '01',
                  icon: KeyRound,
                  title: 'Sign in and connect a provider key',
                  body: 'Create a free account, then paste a Zhipu or CLōD key for a free track or a Google Gemini key for paid clips. We validate and encrypt it.',
                },
                {
                  n: '02',
                  icon: WandSparkles,
                  title: 'Pick your track and describe the scene',
                  body: 'Choose CogVideoX-Flash for a free silent 5s / 1080p clip, CLōD LTX 2.5 for free daily clips with sound, or Gemini Omni Flash for longer clips. All support text and image to video.',
                },
                {
                  n: '03',
                  icon: Play,
                  title: 'Generate, download and remix',
                  body: 'Your clip lands in private History. Reuse the prompt and settings with the same provider at any time.',
                },
              ].map((step) => (
                <div key={step.n} className="flex items-start gap-4 rounded-2xl border border-white/[0.07] bg-black/20 p-4">
                  <span className="font-display text-lg font-extrabold text-white/20">{step.n}</span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                    <step.icon size={17} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-cream">{step.title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section>
          <SectionHeader
            eyebrow="Good to know"
            title="Questions, answered"
            description="Everything about the free tracks, paid Gemini clips, your API keys and limits."
          />
          <div className="grid gap-3 lg:grid-cols-2">
            {FAQS.map((faq) => (
              <details key={faq.q} className="card group p-0 open:bg-white/[0.03]">
                <summary className="ring-focus flex cursor-pointer items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-sm font-semibold text-cream">
                  {faq.q}
                  <ChevronDown size={17} className="shrink-0 text-faint transition group-open:rotate-180" />
                </summary>
                <p className="px-5 pb-5 text-[13px] leading-relaxed text-muted">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="flex flex-col items-center rounded-[28px] border border-accent/20 bg-gradient-to-br from-[#23164b] via-[#171127] to-[#101018] px-6 py-12 text-center sm:py-16">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/25 bg-accent/15 text-[#d5c8ff]">
            <Sparkles size={22} />
          </div>
          <h2 className="mt-5 max-w-2xl font-display text-3xl font-bold tracking-tight text-cream sm:text-[42px] sm:leading-tight">
            Your next video is one sentence away.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted sm:text-[15px]">
            Create an account, connect a Zhipu or CLōD key and start a free clip, or add Gemini for longer clips with
            sound.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link to="/generate">
              <span className="ring-focus inline-flex h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-[#8b6cff] to-[#c084fc] px-6 text-[15px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(139,108,255,0.8)] transition hover:brightness-110">
                <Sparkles size={17} /> Start creating free
              </span>
            </Link>
            <Link
              to="/pricing"
              className="ring-focus inline-flex h-12 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-5 text-[15px] font-semibold text-cream transition hover:bg-white/[0.08]"
            >
              How free access works
            </Link>
          </div>
          <p className="mt-4 text-[11px] text-faint">
            No card required for Muse Video · Zhipu &amp; CLōD free limits and Google paid usage apply to your provider
            accounts
          </p>
        </section>
      </div>
    </div>
  );
}
