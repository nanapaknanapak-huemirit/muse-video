import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clapperboard,
  CreditCard,
  ExternalLink,
  Gift,
  KeyRound,
  Lock,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  UserPlus,
  VolumeX,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  GEMINI_PROVIDER,
  ZHIPU_PROVIDER,
  estimateCostFor,
  type Resolution,
} from '../data/catalog';
import { buttonClasses, Pill } from '../components/ui';
import { formatUsd } from '../lib/format';

const FREE_FAQS = [
  {
    q: 'Why is Muse Video free?',
    a: 'Muse Video does not run its own paid video service or sell credits. You bring your own provider keys: use the free CogVideoX-Flash model on Zhipu BigModel for silent clips, or connect Google Gemini for clips with sound and pay Google directly. We add no markup and never bill you for using this site.',
  },
  {
    q: 'How much does a clip cost me?',
    a: 'CogVideoX-Flash costs $0 per clip on Zhipu’s free model. Gemini Omni Flash is usage-based: at 720p, a 5-second clip is about $0.35, 10 seconds is about $0.70 and 15 seconds is about $1.05. 360p costs less; 1080p is upscaled and costs more. The studio shows the estimate before you start.',
  },
  {
    q: 'Can I use my own key from anywhere?',
    a: 'Yes. Create a Zhipu BigModel key for the free track, or a Gemini key in Google AI Studio for the paid track. Zhipu account eligibility and free-model rate/concurrency limits still apply. Gemini video generation has no free tier, so billing must be enabled on the corresponding Google project.',
  },
  {
    q: 'What does Muse Video store?',
    a: 'Your profile details (name, email, avatar), your encrypted provider keys, the prompts and settings you submit, the selected provider and the generated video files. Everything is tied to your account. You can delete individual clips, disconnect either key or delete your whole account at any time.',
  },
  {
    q: 'Is there a catch with “free”?',
    a: 'No subscription, no credit packs, no watermark, and no need to enter a card on Muse Video. The free track depends on Zhipu’s free CogVideoX-Flash capacity, so queues and rate limits can apply. On Gemini, Google charges your own key for API usage. We show the estimate before every paid clip.',
  },
  {
    q: 'Which resolutions and lengths are supported?',
    a: 'CogVideoX-Flash renders 5-second 1080p silent clips in 16:9 or 9:16. Gemini Omni Flash offers 5, 10 or 15 seconds at 360p, 720p or 1080p, in 16:9 and 9:16, with native audio. Gemini also supports 4K, but we keep the studio to 1080p and below to control your Google bill and file sizes.',
  },
];

const COMPARE = [
  { feature: 'Subscription required', muse: 'No', credit: 'Yes' },
  { feature: 'Credits that expire', muse: 'None', credit: 'Usually' },
  { feature: 'Watermark', muse: 'No', credit: 'Sometimes' },
  { feature: 'Price markup', muse: 'None — your provider bills you directly', credit: 'Set by the platform' },
  { feature: 'Clip control', muse: 'Free 5s · Gemini 5–15s · up to 1080p', credit: 'Varies by plan' },
  { feature: 'Failed generation charge', muse: 'Zhipu $0 · Google does not bill failures', credit: 'Refunded as credits' },
];

export function PricingPage() {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <section className="relative overflow-hidden rounded-[30px] border border-accent/20 bg-gradient-to-br from-[#211643] via-[#151222] to-[#0d0d16] px-6 py-10 sm:px-9 sm:py-12 lg:px-12 lg:py-14">
        <div className="orb right-[-2%] top-[-30%] h-[420px] w-[420px] bg-accent/25" />
        <div className="orb bottom-[-50%] left-[25%] h-[300px] w-[300px] bg-pink/12" />
        <div className="relative grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <Pill tone="accent">
              <Gift size={12} /> Two BYOK tracks
            </Pill>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-cream sm:text-[52px]">
              Start free.
              <br />
              <span className="text-gradient">Add sound when you need it.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#c4c0d8] sm:text-base">
              Muse Video is free to use. Connect your own Zhipu key for silent 5-second clips at no per-clip charge, or
              connect a Google Gemini key for longer clips with native sound and pay Google directly — with zero markup.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/settings" className={buttonClasses('primary', 'lg')}>
                <KeyRound size={17} /> Connect your keys
              </Link>
              <Link to="/generate" className={buttonClasses('secondary', 'lg')}>
                <Sparkles size={16} /> Open the studio
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-faint">
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-success" /> No Muse Video card required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-success" /> No watermark
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-success" /> No expiring credits
              </span>
            </div>
          </div>

          <div className="glass-strong rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-faint">Muse Video plan</p>
                <p className="mt-1 font-display text-3xl font-extrabold text-cream">$0</p>
              </div>
              <span className="rounded-full border border-success/25 bg-success/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
                Free forever
              </span>
            </div>
            <p className="mt-1 text-xs text-faint">per month · no subscription</p>
            <div className="my-5 h-px bg-white/[0.08]" />
            <ul className="space-y-3 text-sm text-[#d4d1e4]">
              {[
                `${ZHIPU_PROVIDER.modelName} track: free, silent, 5s · 1080p`,
                `${GEMINI_PROVIDER.modelName} track: native audio, 5–15s (pay Google)`,
                'Text-to-video and image-to-video on both tracks',
                '16:9 and 9:16 · up to 1080p',
                'Private History and downloads',
                'No watermark on generated videos',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                    <Check size={11} strokeWidth={3} />
                  </span>
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-xl border border-white/[0.07] bg-black/25 p-3 text-[11px] leading-relaxed text-faint">
              <span className="font-semibold text-muted">Your only possible cost:</span> Google Gemini API usage on your
              own key, which requires billing enabled. Zhipu’s free model has no per-clip charge, but rate limits and
              eligibility rules apply.
            </div>
          </div>
        </div>
      </section>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="card relative overflow-hidden border-success/20 p-5 sm:p-6">
          <div className="absolute right-[-10%] top-[-35%] h-48 w-48 rounded-full bg-success/10 blur-3xl" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-success/25 bg-success/10 text-emerald-300">
                  <Gift size={19} />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-300">Free track</p>
                  <h2 className="font-display text-xl font-bold tracking-tight text-cream">
                    {ZHIPU_PROVIDER.modelName}
                  </h2>
                  <p className="text-[11px] text-faint">Zhipu BigModel · bring your own key</p>
                </div>
              </div>
              <p className="font-display text-2xl font-extrabold text-emerald-300">$0</p>
            </div>
            <p className="mt-4 text-[13px] leading-relaxed text-muted">
              Quick visual ideas and establishing shots without a per-clip bill. A single silent 5-second beat, rendered
              at 1080p on Zhipu’s free CogVideoX-Flash model.
            </p>
            <ul className="mt-4 grid gap-2 text-[12px] text-[#d4d1e4] sm:grid-cols-2">
              {[
                'Silent · no audio',
                '5 seconds · 1080p',
                '16:9 or 9:16',
                'Prompt up to 512 characters',
                'JPEG/PNG image up to 5 MB',
                'Zhipu free-model rate limits apply',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-success" />
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to="/generate?provider=zhipu" className={buttonClasses('secondary', 'sm')}>
                <Sparkles size={14} /> Try the free track
              </Link>
              <a
                href={ZHIPU_PROVIDER.keyHelpUrl}
                target="_blank"
                rel="noreferrer"
                className="ring-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#c6b6ff] transition hover:text-white"
              >
                Get a Zhipu key <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>

        <div className="card relative overflow-hidden border-accent/25 p-5 sm:p-6">
          <div className="absolute right-[-10%] top-[-35%] h-48 w-48 rounded-full bg-accent/15 blur-3xl" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                  <Clapperboard size={19} />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#cbbdff]">Paid API track</p>
                  <h2 className="font-display text-xl font-bold tracking-tight text-cream">
                    {GEMINI_PROVIDER.modelName}
                  </h2>
                  <p className="text-[11px] text-faint">Google Gemini · bring your own key</p>
                </div>
              </div>
              <p className="text-right font-display text-2xl font-extrabold text-cream">Usage</p>
            </div>
            <p className="mt-4 text-[13px] leading-relaxed text-muted">
              Longer, dialogue-ready clips with picture and sound generated together. Billed per second by Google on
              your own project, with the estimate shown before you generate.
            </p>
            <ul className="mt-4 grid gap-2 text-[12px] text-[#d4d1e4] sm:grid-cols-2">
              {[
                'Native audio · dialogue, ambience, music',
                '5, 10 or 15 seconds',
                '360p, 720p or 1080p',
                '16:9 or 9:16',
                'Prompt up to 2,000 characters',
                'Google billing must be enabled',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check size={13} className="mt-0.5 shrink-0 text-success" />
                  <span className="leading-snug">{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to="/generate?provider=gemini" className={buttonClasses('secondary', 'sm')}>
                <Sparkles size={14} /> Try Gemini
              </Link>
              <a
                href={GEMINI_PROVIDER.keyHelpUrl}
                target="_blank"
                rel="noreferrer"
                className="ring-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#c6b6ff] transition hover:text-white"
              >
                Get a Gemini key <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <section className="card min-w-0 p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">
                Gemini Omni Flash · estimated Google cost
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream">
                What each Gemini clip costs your key
              </h2>
            </div>
            <p className="text-xs text-faint">Estimates in USD · actual bill from Google</p>
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-success/20 bg-success/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success/10 text-emerald-300">
                <VolumeX size={17} />
              </span>
              <div>
                <p className="text-sm font-semibold text-emerald-100">
                  {ZHIPU_PROVIDER.modelName}: $0 per clip, no table needed
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/60">
                  Silent 5-second 1080p clips in 16:9 or 9:16. Free-model rate limits and Zhipu account eligibility
                  apply.
                </p>
              </div>
            </div>
            <Link
              to="/generate?provider=zhipu"
              className="ring-focus inline-flex shrink-0 items-center gap-1.5 self-start rounded text-xs font-semibold text-emerald-200 transition hover:text-white sm:self-auto"
            >
              Start free <ArrowRight size={13} />
            </Link>
          </div>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-white/[0.07]">
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.025] text-[11px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-3 font-semibold">Resolution</th>
                  <th className="px-4 py-3 font-semibold">Per second</th>
                  {GEMINI_PROVIDER.durations.map((duration) => (
                    <th key={duration} className="px-4 py-3 font-semibold">
                      {duration}s clip
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GEMINI_PROVIDER.resolutions.map((resolution: Resolution) => (
                  <tr key={resolution} className="border-b border-white/[0.05] last:border-b-0">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2 font-semibold text-cream">
                        {resolution}
                        {resolution === '720p' ? (
                          <span className="rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-[#d3c5ff]">
                            Default
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {resolution === '360p' ? 'Fast drafts' : resolution === '720p' ? 'HD · best value' : 'Upscaled HD'}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-muted">
                      ${GEMINI_PROVIDER.costPerSecond[resolution].toFixed(3)}
                    </td>
                    {GEMINI_PROVIDER.durations.map((duration) => (
                      <td key={duration} className="px-4 py-4 font-semibold text-cream">
                        {formatUsd(estimateCostFor('gemini', resolution, duration))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-xs leading-relaxed text-faint">
            <ReceiptText size={15} className="mt-0.5 shrink-0 text-accent" />
            <p>
              Based on Google’s published per-second rates for Gemini Omni Flash. Google bills your project in tokens,
              so the exact amount can vary slightly. The studio shows the same estimate on the Generate button, and
              failed requests are not billed by Google.
            </p>
          </div>
        </section>

        <aside className="card flex min-w-0 flex-col p-5 sm:p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">Before you start</p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream">
            Connect one key or both
          </h2>
          <ol className="mt-5 space-y-4">
            {[
              {
                icon: Gift,
                title: 'Free track: create a Zhipu key',
                body: 'Sign in at Zhipu BigModel, create an API key, and paste it into Settings. We validate it with Zhipu and store it encrypted.',
              },
              {
                icon: CreditCard,
                title: 'Paid track: create a Gemini key',
                body: 'Open Google AI Studio, create a key for a project with billing enabled, and add it in Settings. Google charges your account directly.',
              },
              {
                icon: KeyRound,
                title: 'Pick a track in the studio',
                body: 'Switch between free CogVideoX-Flash and paid Gemini Omni Flash at any time. Each track has its own limits and estimate.',
              },
            ].map((step, index) => (
              <li key={step.title} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                  <step.icon size={15} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-cream">
                    <span className="mr-1.5 text-faint">{index + 1}.</span>
                    {step.title}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
            <a
              href={ZHIPU_PROVIDER.keyHelpUrl}
              target="_blank"
              rel="noreferrer"
              className="ring-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#c6b6ff] transition hover:text-white"
            >
              Zhipu BigModel <ExternalLink size={12} />
            </a>
            <a
              href={GEMINI_PROVIDER.keyHelpUrl}
              target="_blank"
              rel="noreferrer"
              className="ring-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#c6b6ff] transition hover:text-white"
            >
              Google AI Studio <ExternalLink size={12} />
            </a>
          </div>
          <div className="mt-auto pt-6">
            <Link to="/settings" className={buttonClasses('secondary', 'md', true)}>
              <Lock size={15} /> Go to API key settings
            </Link>
          </div>
        </aside>
      </div>

      <section className="mt-12">
        <div className="mb-6 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">The honest comparison</p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream sm:text-[32px]">
            No credits. No markup. No lock-in.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">
            A subscription bundles many models into a credit system. Muse Video takes the other route: two focused
            tracks, your own keys, and transparent provider bills.
          </p>
        </div>
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] bg-white/[0.025] text-[11px] uppercase tracking-wider text-faint">
                  <th className="px-5 py-3.5 font-semibold">Feature</th>
                  <th className="px-5 py-3.5 font-semibold text-[#d4c6ff]">Muse Video · BYOK</th>
                  <th className="px-5 py-3.5 font-semibold">Typical credit platforms</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.feature} className="border-b border-white/[0.05] last:border-b-0">
                    <td className="px-5 py-4 text-muted">{row.feature}</td>
                    <td className="px-5 py-4 font-semibold text-cream">
                      <span className="inline-flex items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
                          <Check size={12} strokeWidth={3} />
                        </span>
                        {row.muse}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-faint">
                      <span className="inline-flex items-center gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-faint">
                          <X size={12} />
                        </span>
                        {row.credit}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mt-12 grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'Private by default',
            body: 'Both keys are encrypted with AES-256-GCM and never shown again after saving. Clips are visible only to your account.',
          },
          {
            icon: Zap,
            title: 'No queue upgrades to buy',
            body: 'Generations go straight to your selected provider with your key. There is no paid priority tier and no artificial slowdown. Zhipu free-model rate limits still apply.',
          },
          {
            icon: BadgeCheck,
            title: 'Cancel by disconnecting',
            body: 'Delete a clip or your account whenever you want. Remove either key to stop future generations on that track immediately.',
          },
        ].map((item) => (
          <div key={item.title} className="card p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <item.icon size={18} />
            </div>
            <h3 className="mt-4 text-[15px] font-bold text-cream">{item.title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{item.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <div className="mb-6 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">FAQ</p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream sm:text-[32px]">
            Free access questions
          </h2>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {FREE_FAQS.map((faq) => (
            <details key={faq.q} className="card group p-0 open:bg-white/[0.03]">
              <summary className="ring-focus flex cursor-pointer items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-sm font-semibold text-cream">
                {faq.q}
                <span className="text-faint transition group-open:rotate-45">+</span>
              </summary>
              <p className="px-5 pb-5 text-[13px] leading-relaxed text-muted">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-12 flex flex-col items-center rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-[#1a1430] to-[#101018] px-6 py-10 text-center sm:py-12">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <UserPlus size={20} />
        </div>
        <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-cream sm:text-3xl">
          Ready when your key is.
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          Sign in, connect a Zhipu key for free silent clips or a Gemini key for clips with sound, and make your first
          video. You can remove either key at any time.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link to="/generate" className={buttonClasses('primary', 'lg')}>
            <WandSparkles size={17} /> Start creating
          </Link>
          <Link to="/settings" className={buttonClasses('secondary', 'lg')}>
            <Lock size={16} /> Manage API keys
          </Link>
        </div>
        <p className="mt-4 max-w-xl text-[11px] leading-relaxed text-faint">
          Muse Video is an independent BYOK studio and is not affiliated with Google or Zhipu AI. Gemini is a service
          of Google; CogVideoX and BigModel are services of Zhipu AI. Their current pricing, free quotas, rate limits
          and terms apply to your API usage.
        </p>
      </section>
    </div>
  );
}
