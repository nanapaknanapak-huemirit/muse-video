import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clapperboard,
  Clock3,
  Download,
  Gift,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Lightbulb,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  WandSparkles,
  X,
} from 'lucide-react';
import { AuthRequired, PageLoading } from '../components/AuthRequired';
import { Button, Modal, Pill, buttonClasses } from '../components/ui';
import {
  ASPECT_RATIOS,
  PROVIDERS,
  PROMPT_IDEAS,
  estimateCostFor,
  isProviderId,
  providerFor,
  resolveProviderId,
  type AspectRatio,
  type DurationSeconds,
  type GenerationMode,
  type ProviderId,
  type Resolution,
} from '../data/catalog';
import { ApiError, apiFetch, errorMessage } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatDate, formatDuration, formatUsd, renderPhase, timeAgo, truncate } from '../lib/format';
import type { Generation } from '../lib/types';

function isActiveGeneration(generation: Generation | undefined | null): boolean {
  return generation?.status === 'queued' || generation?.status === 'running';
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format,
  disabled,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  format?: (value: T) => string;
  disabled?: boolean;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-faint">{label}</p>
      <div className="inline-flex items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/25 p-1">
        {options.map((option) => (
          <button
            key={String(option)}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option)}
            className={clsx(
              'ring-focus h-8 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-50',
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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}

function useElapsedSeconds(startIso: string | null | undefined, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active, startIso]);
  if (!startIso) return 0;
  const start = new Date(startIso).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.floor((now - start) / 1000));
}

export function GeneratePage() {
  const { userLoading } = useApp();
  if (userLoading) return <PageLoading label="Opening the studio…" />;
  return (
    <AuthRequired
      title="Sign in to open the studio"
      description="Create a free account to generate clips, keep a private history and connect your own Gemini or Zhipu API key."
    >
      <GenerateContent />
    </AuthRequired>
  );
}

function GenerateContent() {
  const {
    user,
    config,
    apiKeys,
    apiKeysLoading,
    openApiKey,
    openAuth,
    toast,
  } = useApp();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const searchKey = searchParams.toString();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const [providerId, setProviderId] = useState<ProviderId>('zhipu');
  const provider = providerFor(providerId);
  const [mode, setMode] = useState<GenerationMode>('text');
  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState<AspectRatio>('16:9');
  const [duration, setDuration] = useState<DurationSeconds>(5);
  const [resolution, setResolution] = useState<Resolution>('1080p');
  const [image, setImage] = useState<{ dataUrl: string; name: string; size: number; type: string } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Generation | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    const nextProviderRaw = params.get('provider');
    const nextProvider = isProviderId(nextProviderRaw) ? nextProviderRaw : null;
    const targetProvider = nextProvider ?? providerId;
    if (nextProvider) setProviderId(nextProvider);
    const targetModel = providerFor(targetProvider);
    const nextPrompt = params.get('prompt');
    if (nextPrompt !== null) setPrompt(nextPrompt);
    const nextMode = params.get('mode');
    if (nextMode === 'image' || nextMode === 'text') setMode(nextMode);
    const nextAspect = params.get('aspect');
    if (nextAspect && (ASPECT_RATIOS as readonly string[]).includes(nextAspect)) setAspect(nextAspect as AspectRatio);
    const nextDuration = Number(params.get('duration'));
    if ((targetModel.durations as readonly number[]).includes(nextDuration)) {
      setDuration(nextDuration as DurationSeconds);
    } else {
      setDuration(targetModel.defaultDuration);
    }
    const nextResolution = params.get('resolution');
    if (nextResolution && (targetModel.resolutions as readonly string[]).includes(nextResolution)) {
      setResolution(nextResolution as Resolution);
    } else {
      setResolution(targetModel.defaultResolution);
    }
    const nextGen = params.get('gen');
    if (nextGen) setActiveId(nextGen);
  }, [searchKey]);

  const generationsQuery = useQuery({
    queryKey: ['generations', 'studio'],
    queryFn: () => apiFetch<{ generations: Generation[] }>('/api/generations?limit=8'),
    enabled: Boolean(user),
    refetchInterval: (query) => {
      const list = query.state.data?.generations ?? [];
      return list.some(isActiveGeneration) ? 2500 : false;
    },
  });

  const generations = generationsQuery.data?.generations ?? [];
  const latestActive = generations.find(isActiveGeneration);
  const fallbackId = latestActive?.id ?? generations[0]?.id ?? null;
  const displayId = activeId ?? fallbackId;

  const detailQuery = useQuery({
    queryKey: ['generation', displayId],
    queryFn: () => apiFetch<{ generation: Generation }>(`/api/generations/${displayId}`),
    enabled: Boolean(user && displayId),
    refetchInterval: (query) => {
      const status = query.state.data?.generation.status;
      return status === 'queued' || status === 'running' ? 2000 : false;
    },
  });

  const detailGeneration = detailQuery.data?.generation;
  const generation = detailGeneration ?? generations.find((item) => item.id === displayId) ?? null;
  const detailStatus = detailQuery.data?.generation.status;
  const detailId = detailQuery.data?.generation.id;

  useEffect(() => {
    if (detailStatus && detailStatus !== 'queued' && detailStatus !== 'running') {
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
    }
  }, [detailStatus, detailId, queryClient]);

  useEffect(() => {
    if (detailQuery.isError && activeId) {
      setActiveId(null);
    }
  }, [detailQuery.isError, activeId]);

  const active = isActiveGeneration(generation);
  const elapsed = useElapsedSeconds(generation?.startedAt ?? generation?.createdAt, active);

  const cost = useMemo(
    () => estimateCostFor(providerId, resolution, duration),
    [providerId, resolution, duration],
  );
  const keyConnected = Boolean(apiKeys[providerId]?.connected);
  const promptWithinLimit = prompt.length <= provider.maxPromptLength;
  const promptReady = prompt.trim().length >= 3 && promptWithinLimit;
  const imageReady =
    mode === 'text' ||
    Boolean(
      image &&
        provider.imageTypes.includes(image.type) &&
        image.size <= provider.maxImageBytes,
    );
  const settingsReady =
    (provider.durations as readonly number[]).includes(duration) &&
    (provider.resolutions as readonly string[]).includes(resolution);
  const canGenerate = promptReady && imageReady && settingsReady && !submitting;

  const selectProvider = (next: ProviderId) => {
    if (submitting || next === providerId) return;
    const nextModel = providerFor(next);
    setProviderId(next);
    if (!(nextModel.durations as readonly number[]).includes(duration)) {
      setDuration(nextModel.defaultDuration);
    }
    if (!(nextModel.resolutions as readonly string[]).includes(resolution)) {
      setResolution(nextModel.defaultResolution);
    }
    if (image && (!nextModel.imageTypes.includes(image.type) || image.size > nextModel.maxImageBytes)) {
      setImage(null);
      const limitMb = Math.round(nextModel.maxImageBytes / (1024 * 1024));
      setImageError(`${nextModel.modelName} needs a JPEG or PNG image up to ${limitMb} MB. Choose another image.`);
    } else {
      setImageError(null);
    }
    setSubmitError(null);
  };

  const surpriseMe = () => {
    const choices = PROMPT_IDEAS.filter((idea) => idea !== prompt);
    setPrompt(choices[Math.floor(Math.random() * choices.length)] ?? PROMPT_IDEAS[0]);
    setSubmitError(null);
  };

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setImageError(null);
    if (!provider.imageTypes.includes(file.type)) {
      setImageError(
        provider.id === 'zhipu' ? 'Use a JPEG or PNG image for CogVideoX-Flash.' : 'Use a JPEG, PNG or WebP image.',
      );
      return;
    }
    if (file.size > provider.maxImageBytes) {
      const limitMb = Math.round(provider.maxImageBytes / (1024 * 1024));
      setImageError(`That image is over ${limitMb} MB. Choose a smaller file.`);
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setImage({ dataUrl, name: file.name || 'reference-image', size: file.size, type: file.type });
    } catch (error) {
      setImageError(errorMessage(error));
    }
  };

  const selectRecent = (item: Generation) => {
    setActiveId(item.id);
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const submit = async () => {
    if (!user) {
      openAuth('Sign in to start creating.');
      return;
    }
    if (!keyConnected) {
      openApiKey(`Connect your ${provider.keyLabel} API key to start generating.`, providerId);
      return;
    }
    if (!canGenerate) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const data = await apiFetch<{ generation: Generation }>('/api/generations', {
        method: 'POST',
        body: JSON.stringify({
          provider: providerId,
          mode,
          prompt: prompt.trim(),
          aspectRatio: aspect,
          durationSeconds: duration,
          resolution,
          imageDataUrl: mode === 'image' ? image?.dataUrl : undefined,
        }),
      });
      const created = data.generation;
      setActiveId(created.id);
      queryClient.setQueryData(['generation', created.id], { generation: created });
      queryClient.setQueryData<{ generations: Generation[] }>(['generations', 'studio'], (current) => ({
        generations: [created, ...(current?.generations ?? []).filter((item) => item.id !== created.id)].slice(0, 8),
      }));
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
      toast('Generation started. Rendering continues even if you leave this page.', 'info');
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        openAuth('Your session expired. Sign in again to continue.');
      } else {
        setSubmitError(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const retry = async (generationToRetry: Generation) => {
    const retryProviderId = resolveProviderId(generationToRetry.provider);
    const retryProvider = providerFor(retryProviderId);
    if (!apiKeys[retryProviderId]?.connected) {
      openApiKey(`Connect your ${retryProvider.keyLabel} API key to retry this generation.`, retryProviderId);
      return;
    }
    setActionBusy(true);
    try {
      const data = await apiFetch<{ generation: Generation }>(`/api/generations/${generationToRetry.id}/retry`, {
        method: 'POST',
        body: '{}',
      });
      const created = data.generation;
      setActiveId(created.id);
      queryClient.setQueryData(['generation', created.id], { generation: created });
      queryClient.setQueryData<{ generations: Generation[] }>(['generations', 'studio'], (current) => ({
        generations: [created, ...(current?.generations ?? []).filter((item) => item.id !== created.id)].slice(0, 8),
      }));
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
      toast('Retry started.', 'info');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const removeGeneration = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    try {
      const id = deleteTarget.id;
      await apiFetch(`/api/generations/${id}`, { method: 'DELETE' });
      queryClient.removeQueries({ queryKey: ['generation', id] });
      queryClient.setQueryData<{ generations: Generation[] }>(['generations', 'studio'], (current) => ({
        generations: (current?.generations ?? []).filter((item) => item.id !== id),
      }));
      if (activeId === id) setActiveId(null);
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
      toast('Clip deleted.', 'success');
    } catch (error) {
      toast(errorMessage(error), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const reuseSettings = useCallback(
    async (item: Generation) => {
      const itemProviderId = resolveProviderId(item.provider);
      const itemProvider = providerFor(itemProviderId);
      setProviderId(itemProviderId);
      setMode(item.mode);
      setPrompt(item.prompt);
      setAspect(item.aspectRatio);
      setDuration(
        (itemProvider.durations as readonly number[]).includes(item.durationSeconds)
          ? (item.durationSeconds as DurationSeconds)
          : itemProvider.defaultDuration,
      );
      setResolution(
        (itemProvider.resolutions as readonly string[]).includes(item.resolution)
          ? item.resolution
          : itemProvider.defaultResolution,
      );
      setSubmitError(null);
      setImageError(null);
      if (item.mode === 'image' && item.sourceImageUrl) {
        try {
          const response = await fetch(item.sourceImageUrl, { credentials: 'same-origin' });
          if (!response.ok) throw new Error('Could not load the original image.');
          const blob = await response.blob();
          const dataUrl = await blobToDataUrl(blob);
          setImage({
            dataUrl,
            name: 'reference-image',
            size: blob.size,
            type: blob.type || 'image/jpeg',
          });
        } catch (error) {
          setImage(null);
          toast(errorMessage(error), 'error');
        }
      } else {
        setImage(null);
      }
      window.setTimeout(() => composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    },
    [toast],
  );

  const limits = config?.limits;
  const maxImageMb = Math.round(provider.maxImageBytes / (1024 * 1024));
  const promptTips = [
    {
      icon: Camera,
      title: 'Give the camera a job',
      body: 'Try “slow push-in”, “handheld tracking shot” or “sunlit aerial drift” to steer the motion.',
    },
    {
      icon: ImageIcon,
      title: 'Name the setting and light',
      body: '“Rainy Tokyo street at night, neon reflections” gives the model far more to work with than “a city”.',
    },
    provider.audio
      ? {
          icon: Volume2,
          title: 'Describe the sound',
          body: 'Include dialogue, ambience or music cues. Audio is generated together with the picture.',
        }
      : {
          icon: VolumeX,
          title: 'This track is silent',
          body: 'CogVideoX-Flash renders picture only, so focus on subject, motion, camera and light.',
        },
    {
      icon: Clock3,
      title: 'Match length to the idea',
      body: provider.free
        ? 'CogVideoX-Flash renders a single 5-second beat. Save longer ideas for Gemini Omni Flash.'
        : 'Five seconds is ideal for a single beat. Use ten or fifteen for dialogue or a camera move.',
    },
  ];

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">
            <Sparkles size={13} /> AI video studio
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-cream sm:text-[38px]">
            Create a video
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Turn a sentence or a single image into a cinematic clip. Pick the free CogVideoX-Flash track or Gemini Omni
            Flash with native sound. Every clip is saved privately to your History.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="accent">
            <Clapperboard size={12} /> {provider.modelName}
          </Pill>
          <Pill tone="neutral">{provider.free ? 'Free · BYOK' : 'Paid API · BYOK'}</Pill>
        </div>
      </div>

      {!keyConnected && !apiKeysLoading ? (
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-200">
              <AlertCircle size={18} />
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-100">
                Connect your {provider.keyLabel} API key to start generating
              </p>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-amber-100/65">
                {provider.free
                  ? 'CogVideoX-Flash is free on Zhipu BigModel. Add your Zhipu key — validated with Zhipu, encrypted on this server and never shown again. Zhipu account eligibility and free-model rate limits apply.'
                  : 'Muse Video is free. Add your key from Google AI Studio — it is validated with Google, encrypted on this server and never shown again. Google bills your own project for each clip.'}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => openApiKey(`Add your ${provider.keyLabel} API key to start generating.`, providerId)}
            className="shrink-0"
          >
            <ShieldCheck size={15} /> Connect key
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_296px]">
        <div className="min-w-0 space-y-6">
          {/* Composer */}
          <section ref={composerRef} className="card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-white/[0.07] px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="inline-flex w-fit items-center gap-1 rounded-xl border border-white/[0.08] bg-black/25 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('text');
                    setSubmitError(null);
                  }}
                  className={clsx(
                    'ring-focus inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition sm:text-[13px]',
                    mode === 'text' ? 'bg-white/12 text-cream shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' : 'text-faint hover:text-muted',
                  )}
                >
                  <Type size={15} /> Text to Video
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('image');
                    setSubmitError(null);
                  }}
                  className={clsx(
                    'ring-focus inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition sm:text-[13px]',
                    mode === 'image' ? 'bg-white/12 text-cream shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' : 'text-faint hover:text-muted',
                  )}
                >
                  <ImagePlus size={15} /> Image to Video
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
                {provider.audio ? (
                  <>
                    <Volume2 size={13} className="text-accent" /> Native audio is always included
                  </>
                ) : (
                  <>
                    <VolumeX size={13} className="text-faint" /> Silent video · no audio
                  </>
                )}
              </span>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-faint">Video model</p>
                  <Link
                    to="/pricing"
                    className="ring-focus rounded text-[11px] font-semibold text-[#c7b8ff] transition hover:text-white"
                  >
                    Compare tracks
                  </Link>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PROVIDERS.map((option) => {
                    const active = option.id === providerId;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => selectProvider(option.id)}
                        disabled={submitting}
                        className={clsx(
                          'ring-focus rounded-2xl border p-3 text-left transition disabled:opacity-60',
                          active
                            ? 'border-accent/50 bg-accent/[0.10] shadow-[inset_0_0_0_1px_rgba(155,123,255,0.16)]'
                            : 'border-white/[0.07] bg-black/20 hover:border-white/15 hover:bg-white/[0.03]',
                        )}
                      >
                        <span className="flex items-start gap-2.5">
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
                              <span className="text-[13px] font-bold text-cream">{option.modelName}</span>
                              {option.free ? (
                                <span className="rounded-full border border-success/25 bg-success/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">
                                  Free
                                </span>
                              ) : (
                                <span className="rounded-full border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#d3c5ff]">
                                  Paid API
                                </span>
                              )}
                            </span>
                            <span className="mt-1 block text-[11px] leading-snug text-faint">{option.summary}</span>
                          </span>
                          {active ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-accent" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label htmlFor="studio-prompt" className="text-sm font-semibold text-cream">
                    {mode === 'image' ? 'Describe how the image should move' : 'Describe your video'}
                  </label>
                  <button
                    type="button"
                    onClick={surpriseMe}
                    className="ring-focus inline-flex items-center gap-1.5 rounded-lg text-xs font-semibold text-[#c7b8ff] transition hover:text-white"
                  >
                    <WandSparkles size={14} /> Surprise me
                  </button>
                </div>
                <div className="rounded-2xl border border-white/[0.09] bg-black/30 transition focus-within:border-accent/60 focus-within:shadow-[0_0_0_3px_rgba(155,123,255,0.12)]">
                  <textarea
                    id="studio-prompt"
                    value={prompt}
                    onChange={(event) => {
                      setPrompt(event.target.value);
                      setSubmitError(null);
                    }}
                    rows={5}
                    maxLength={provider.maxPromptLength}
                    disabled={submitting}
                    placeholder={
                      mode === 'image'
                        ? provider.audio
                          ? 'e.g. Turn this product photo into a slow cinematic orbit, soft window light, subtle steam rising, calm cafe ambience'
                          : 'e.g. Turn this product photo into a slow cinematic orbit, soft window light, subtle steam rising'
                        : provider.audio
                          ? 'e.g. A neon-lit samurai walking through rainy Tokyo streets at night, reflections on wet asphalt, cinematic slow motion, distant city hum'
                          : 'e.g. A neon-lit samurai walking through rainy Tokyo streets at night, reflections on wet asphalt, cinematic slow motion'
                    }
                    className="min-h-[130px] w-full resize-y bg-transparent px-4 pb-2 pt-4 text-[15px] leading-relaxed text-cream outline-none placeholder:text-faint disabled:opacity-60"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3 text-[11px] text-faint">
                    <span className={clsx(!promptWithinLimit && 'font-semibold text-rose-300')}>
                      {prompt.length.toLocaleString()} / {provider.maxPromptLength.toLocaleString()}
                    </span>
                    <span className="hidden sm:inline">
                      {provider.audio
                        ? 'Describe subject, setting, camera move and sound'
                        : 'Describe subject, setting, camera move and light'}
                    </span>
                  </div>
                </div>
                {!promptWithinLimit ? (
                  <p className="mt-1.5 text-xs text-rose-300" role="alert">
                    {provider.modelName} accepts up to {provider.maxPromptLength} characters. Shorten the prompt by{' '}
                    {prompt.length - provider.maxPromptLength} characters.
                  </p>
                ) : !promptReady && prompt.length > 0 ? (
                  <p className="mt-1.5 text-xs text-faint">Add a little more detail — at least 3 characters.</p>
                ) : null}
              </div>

              {mode === 'image' ? (
                <div>
                  <p className="mb-2 text-sm font-semibold text-cream">Starting image</p>
                  {image ? (
                    <div className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-black/30">
                      <img src={image.dataUrl} alt="Starting frame preview" className="max-h-[320px] w-full object-contain" />
                      <div className="absolute right-3 top-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="ring-focus rounded-lg border border-white/15 bg-black/60 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-black/80"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImage(null);
                            setImageError(null);
                          }}
                          aria-label="Remove image"
                          className="ring-focus inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white backdrop-blur-md transition hover:bg-danger/50"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-black/30 px-3.5 py-2.5 text-[11px] text-faint">
                        <span className="truncate">{image.name}</span>
                        <span>{(image.size / (1024 * 1024)).toFixed(1)} MB</span>
                      </div>
                    </div>
                  ) : (
                    <div
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragOver(false);
                        void handleFile(event.dataTransfer.files?.[0]);
                      }}
                      className={clsx(
                        'rounded-2xl border border-dashed p-6 text-center transition',
                        dragOver
                          ? 'border-accent bg-accent/[0.08]'
                          : 'border-white/15 bg-black/20 hover:border-accent/40 hover:bg-white/[0.025]',
                      )}
                    >
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                        <Upload size={20} />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-cream">Drop an image here, or browse</p>
                      <p className="mt-1 text-xs leading-relaxed text-faint">
                        {provider.imageTypes.includes('image/webp') ? 'JPEG, PNG or WebP' : 'JPEG or PNG'} · up to{' '}
                        {maxImageMb} MB.{' '}
                        {provider.audio
                          ? 'The model treats it as a reference and decides how to bring it to life.'
                          : 'CogVideoX-Flash uses it as the starting frame.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={buttonClasses('secondary', 'sm') + ' mt-4'}
                      >
                        <ImageIcon size={14} /> Choose image
                      </button>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    id="image-upload"
                    type="file"
                    accept={provider.imageTypes.join(',')}
                    className="sr-only"
                    onChange={(event) => {
                      void handleFile(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                  {imageError ? (
                    <p className="mt-2 text-xs text-rose-300" role="alert">
                      {imageError}
                    </p>
                  ) : null}
                  {image && !imageReady ? (
                    <p className="mt-2 text-xs text-rose-300" role="alert">
                      {provider.modelName} needs a JPEG or PNG image up to {maxImageMb} MB. Choose another image.
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:grid-cols-4 sm:items-end">
                <Segmented label="Aspect ratio" options={ASPECT_RATIOS} value={aspect} onChange={setAspect} disabled={submitting} />
                <Segmented
                  label="Duration"
                  options={provider.durations}
                  value={duration}
                  onChange={setDuration}
                  format={(value) => `${value}s`}
                  disabled={submitting}
                />
                <Segmented
                  label="Resolution"
                  options={provider.resolutions}
                  value={resolution}
                  onChange={setResolution}
                  disabled={submitting}
                />
                <div className="col-span-2 flex flex-col justify-end sm:col-span-1 sm:items-end">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">
                    {provider.free ? 'Cost' : 'Est. Google cost'}
                  </p>
                  <p className="mt-1 text-base font-extrabold text-cream">
                    {provider.free ? 'Free' : formatUsd(cost)}
                  </p>
                  <p className="text-[10px] text-faint">
                    {provider.free ? 'no per-clip charge from Zhipu' : 'billed directly to your key'}
                  </p>
                </div>
              </div>

              {submitError ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-3 text-sm leading-relaxed text-rose-200" role="alert">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{submitError}</span>
                </div>
              ) : null}

              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <Info size={12} /> Up to {limits?.maxConcurrentPerUser ?? 2} clips at once
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 size={12} /> {provider.free ? 'Usually 2–5 minutes' : 'Usually 1–3 minutes'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={12} /> Saved to your private history
                  </span>
                </div>
                <Button
                  size="lg"
                  onClick={() => void submit()}
                  loading={submitting}
                  disabled={!canGenerate || apiKeysLoading}
                  className="min-w-[190px]"
                >
                  {!submitting ? <Sparkles size={17} /> : null}
                  {submitting ? 'Starting generation…' : keyConnected ? 'Generate video' : 'Connect key to generate'}
                </Button>
              </div>
              {!keyConnected && !apiKeysLoading ? (
                <p className="text-right text-[11px] text-faint">
                  Your prompt is kept while you connect your key in the dialog.
                </p>
              ) : null}
            </div>
          </section>

          {/* Result */}
          <section ref={resultRef} className="scroll-mt-24">
            {generation ? (
              <ResultStage
                generation={generation}
                active={active}
                elapsed={elapsed}
                loading={detailQuery.isLoading && !generation}
                retryBusy={actionBusy}
                onRetry={() => void retry(generation)}
                onReuse={() => void reuseSettings(generation)}
                onDelete={() => setDeleteTarget(generation)}
              />
            ) : (
              <EmptyStage />
            )}
          </section>
        </div>

        {/* Aside */}
        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/12 text-accent">
                <Lightbulb size={16} />
              </span>
              <h2 className="text-sm font-bold text-cream">Prompt tips</h2>
            </div>
            <ul className="mt-4 space-y-3.5">
              {promptTips.map((tip) => (
                <li key={tip.title} className="flex items-start gap-3">
                  <tip.icon size={15} className="mt-0.5 shrink-0 text-[#bcaaff]" />
                  <div>
                    <p className="text-[13px] font-semibold text-cream">{tip.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{tip.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-cream">Recent clips</h2>
              <Link to="/history" className="ring-focus inline-flex items-center gap-1 rounded text-[11px] font-semibold text-[#cbbdff] hover:text-white">
                View all <ArrowRight size={12} />
              </Link>
            </div>
            {generationsQuery.isLoading ? (
              <div className="mt-4 space-y-3">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="shimmer h-14 rounded-xl bg-white/[0.03]" />
                ))}
              </div>
            ) : generations.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-faint">
                Your generated clips will appear here as soon as you make your first one.
              </p>
            ) : (
              <div className="mt-3 space-y-1.5">
                {generations.slice(0, 5).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectRecent(item)}
                    className={clsx(
                      'ring-focus flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition',
                      displayId === item.id ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]',
                    )}
                  >
                    <span
                      className={clsx(
                        'mt-1 h-2 w-2 shrink-0 rounded-full',
                        item.status === 'succeeded'
                          ? 'bg-success'
                          : item.status === 'failed'
                            ? 'bg-danger'
                            : 'animate-pulse bg-amber-400',
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-xs font-medium leading-snug text-cream">
                        {truncate(item.prompt, 78)}
                      </span>
                      <span className="mt-1 block text-[10px] text-faint">
                        {item.status === 'queued'
                          ? 'Queued'
                          : item.status === 'running'
                            ? 'Rendering'
                            : item.status === 'failed'
                              ? 'Failed'
                              : `${item.aspectRatio} · ${item.durationSeconds}s · ${item.resolution}`}{' '}
                        · {timeAgo(item.createdAt)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[11px] leading-relaxed text-faint">
            <div className="flex items-center gap-2 font-semibold text-muted">
              <ShieldCheck size={14} className="text-success" /> Privacy
            </div>
            <p className="mt-2">
              Your API key is encrypted and never returned to the browser after saving. Prompts, settings and clips are
              visible only to your account.
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!actionBusy) setDeleteTarget(null);
        }}
        size="sm"
        title="Delete this clip?"
        description="The video file and its history entry will be permanently removed from your account. Your prompt and settings stay in the studio."
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={actionBusy}>
            Cancel
          </Button>
          <Button variant="danger" loading={actionBusy} onClick={() => void removeGeneration()}>
            <Trash2 size={15} /> Delete clip
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function EmptyStage() {
  return (
    <div className="card relative overflow-hidden">
      <div className="relative flex min-h-[360px] flex-col items-center justify-center px-6 py-14 text-center">
        <div className="absolute inset-0 opacity-20">
          <img src="/hero-fallback.webp" alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-panel via-panel/80 to-panel/40" />
        </div>
        <div className="relative">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-[#cfc0ff]">
            <Play size={23} />
          </div>
          <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-cream">Your clip will appear here</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Describe a scene above, choose your format and press Generate. We’ll show live progress and the finished
            video right here.
          </p>
        </div>
      </div>
    </div>
  );
}

function ResultStage({
  generation,
  active,
  elapsed,
  loading,
  retryBusy,
  onRetry,
  onReuse,
  onDelete,
}: {
  generation: Generation;
  active: boolean;
  elapsed: number;
  loading: boolean;
  retryBusy: boolean;
  onRetry: () => void;
  onReuse: () => void;
  onDelete: () => void;
}) {
  if (loading) {
    return (
      <div className="card shimmer min-h-[320px] p-5">
        <div className="h-4 w-32 rounded bg-white/[0.05]" />
        <div className="mt-4 aspect-video rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  const vertical = generation.aspectRatio === '9:16';
  const provider = providerFor(resolveProviderId(generation.provider));

  if (active) {
    const queued = generation.status === 'queued';
    const phase = queued ? 'Waiting for a render slot' : renderPhase(elapsed, provider.id);
    return (
      <div className="card relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#1b1436] via-[#12111d] to-[#0d0d16]" />
        <div className="orb left-[15%] top-[-30%] h-[300px] w-[300px] bg-accent/20 glow-pulse" />
        <div className="orb bottom-[-35%] right-[10%] h-[280px] w-[280px] bg-pink/10 glow-pulse" />
        <div className="relative p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
                <WandSparkles size={16} className="spin-slow" />
              </span>
              <div>
                <p className="text-sm font-bold text-cream">{queued ? 'Queued' : 'Rendering your clip'}</p>
                <p className="text-[11px] text-faint">
                  {provider.modelName} · {generation.aspectRatio} · {generation.durationSeconds}s ·{' '}
                  {generation.resolution}
                </p>
              </div>
            </div>
            <Pill tone="warn">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> {formatDuration(elapsed)}
            </Pill>
          </div>

          <div className={clsx('relative overflow-hidden rounded-2xl border border-white/[0.08]', vertical ? 'mx-auto w-full max-w-[315px]' : 'w-full')}>
            <div className={clsx('shimmer relative w-full bg-gradient-to-br from-[#201a3a] via-[#151322] to-[#0e0e16]', vertical ? 'aspect-[9/16] max-h-[560px]' : 'aspect-video')}>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-5 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/15 text-[#d6c9ff] shadow-[0_0_40px_-5px_rgba(155,123,255,0.55)]">
                  <Sparkles size={24} />
                </span>
                <p className="text-sm font-semibold text-cream">{phase}…</p>
                <p className="max-w-sm text-xs leading-relaxed text-faint">
                  {provider.audio
                    ? 'Picture and sound are generated together. This usually takes one to three minutes — longer clips and 1080p can take a little more.'
                    : 'CogVideoX-Flash is rendering a silent clip. Free generations can queue during busy periods and usually take a few minutes.'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-3.5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">Prompt</p>
              <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-[#d4d1e4]">{generation.prompt}</p>
            </div>
            <div className="shrink-0 text-[11px] text-faint sm:max-w-[190px] sm:text-right">
              <p className="font-semibold text-muted">You can leave this page.</p>
              <p className="mt-0.5">Rendering keeps running in the background and will be waiting in History.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-faint">
            <span>
              {provider.free
                ? 'Free · no per-clip charge from Zhipu'
                : `Estimated Google cost ${formatUsd(generation.estimatedCostUsd)}`}
            </span>
            <span>Started {formatDate(generation.startedAt ?? generation.createdAt)}</span>
            <span>Clip ID {generation.id.slice(0, 12)}…</span>
          </div>
        </div>
      </div>
    );
  }

  if (generation.status === 'failed') {
    return (
      <div className="card overflow-hidden">
        <div className="border-b border-danger/15 bg-danger/[0.05] px-4 py-4 sm:px-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/15 text-rose-300">
              <AlertCircle size={20} />
            </span>
            <div>
              <h2 className="text-base font-bold text-rose-50">This clip didn’t finish</h2>
              <p className="mt-1 text-sm leading-relaxed text-rose-100/75">
                {generation.errorMessage ||
                  `${provider.modelName} could not complete this generation. Try again or adjust the prompt.`}
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">Prompt</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#d4d1e4]">{generation.prompt}</p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-faint">
              <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.mode === 'image' ? 'Image to video' : 'Text to video'}</span>
              <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.aspectRatio}</span>
              <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.durationSeconds}s</span>
              <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.resolution}</span>
              <span className="rounded-md bg-white/[0.05] px-2 py-1">Failed {timeAgo(generation.completedAt ?? generation.createdAt)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button onClick={onRetry} loading={retryBusy}>
              <RefreshCw size={15} /> Retry generation
            </Button>
            <Button variant="secondary" onClick={onReuse}>
              <RotateCcw size={15} /> Edit prompt
            </Button>
            <Button variant="ghost" onClick={onDelete} className="text-rose-300 hover:bg-danger/10 hover:text-rose-200">
              <Trash2 size={15} /> Delete
            </Button>
          </div>
          <p className="text-[11px] text-faint">
            {provider.free
              ? 'This free model has no per-clip charge. Retrying creates a fresh job.'
              : 'Failed requests are not billed by Google. Retrying creates a fresh job.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <Pill tone="success">
            <CheckCircle2 size={12} /> Complete
          </Pill>
          <span className="text-[11px] text-faint">{timeAgo(generation.completedAt ?? generation.createdAt)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-faint">
          <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.mode === 'image' ? 'Image to video' : 'Text to video'}</span>
          <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.aspectRatio}</span>
          <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.durationSeconds}s</span>
          <span className="rounded-md bg-white/[0.05] px-2 py-1">{generation.resolution}</span>
          <span className="rounded-md bg-white/[0.05] px-2 py-1">{provider.audio ? 'With sound' : 'Silent'}</span>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div
          className={clsx(
            'overflow-hidden rounded-2xl border border-white/[0.08] bg-black',
            vertical ? 'mx-auto w-full max-w-[340px]' : 'w-full',
          )}
        >
          {generation.videoUrl ? (
            <video
              key={generation.id}
              src={generation.videoUrl}
              controls
              playsInline
              preload="metadata"
              className={clsx('w-full bg-black object-contain', vertical ? 'aspect-[9/16] max-h-[580px]' : 'aspect-video')}
            />
          ) : (
            <div className="flex aspect-video items-center justify-center text-sm text-faint">Video not available.</div>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-black/20 p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">Prompt</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#d8d5e8]">{generation.prompt}</p>
            </div>
            {generation.sourceImageUrl ? (
              <div className="hidden shrink-0 sm:block">
                <img
                  src={generation.sourceImageUrl}
                  alt="Starting frame"
                  className="h-16 w-16 rounded-xl border border-white/10 object-cover"
                />
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {generation.videoUrl ? (
            <a
              href={generation.videoUrl}
              download={`muse-video-${generation.id}.mp4`}
              className={buttonClasses('primary', 'md')}
            >
              <Download size={16} /> Download MP4
            </a>
          ) : null}
          <Button variant="secondary" onClick={onReuse}>
            <RotateCcw size={15} /> Reuse prompt & settings
          </Button>
          <Button variant="ghost" onClick={onDelete} className="text-rose-300 hover:bg-danger/10 hover:text-rose-200">
            <Trash2 size={15} /> Delete
          </Button>
          <Link
            to="/history"
            className="ring-focus ml-auto hidden items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[#cbbdff] transition hover:text-white sm:inline-flex"
          >
            Open History <ArrowRight size={13} />
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-faint">
          <span>
            {provider.free
              ? 'Free · no per-clip charge from Zhipu'
              : `Estimated Google cost ${formatUsd(generation.estimatedCostUsd)}`}
          </span>
          <span>Created {formatDate(generation.createdAt)}</span>
          <span>Model {provider.modelName}</span>
          <Link to="/history" className="ring-focus rounded font-semibold text-[#cbbdff] hover:text-white sm:hidden">
            Open History
          </Link>
        </div>
      </div>
    </div>
  );
}
