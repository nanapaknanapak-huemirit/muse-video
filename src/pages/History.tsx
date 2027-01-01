import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  History as HistoryIcon,
  Image as ImageIcon,
  Play,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  VolumeX,
  X,
} from 'lucide-react';
import { AuthRequired, PageLoading } from '../components/AuthRequired';
import { Button, IconButton, Modal, Pill, Spinner, buttonClasses } from '../components/ui';
import { providerFor, resolveProviderId } from '../data/catalog';
import { ApiError, apiFetch, errorMessage } from '../lib/api';
import { assetUrl } from '../lib/asset';
import { useApp } from '../lib/app-context';
import { formatCost, formatDate, formatDuration, formatUsd, renderPhase, timeAgo } from '../lib/format';
import type { Generation } from '../lib/types';

type HistoryFilter = 'all' | 'succeeded' | 'active' | 'failed';
type AspectFilter = 'all' | '16:9' | '9:16';

const STATUS_TABS: Array<{ value: HistoryFilter; label: string }> = [
  { value: 'all', label: 'All clips' },
  { value: 'succeeded', label: 'Complete' },
  { value: 'active', label: 'Rendering' },
  { value: 'failed', label: 'Failed' },
];

function isActiveGeneration(generation: Generation | undefined | null): boolean {
  return generation?.status === 'queued' || generation?.status === 'running';
}

function isFilteredStatus(generation: Generation, filter: HistoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return isActiveGeneration(generation);
  return generation.status === filter;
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

export function HistoryPage() {
  const { userLoading } = useApp();
  if (userLoading) return <PageLoading label="Loading your library…" />;
  return (
    <AuthRequired
      title="Sign in to see your History"
      description="Your generated clips are private to your account. Sign in to watch, download or reuse them."
    >
      <HistoryContent />
    </AuthRequired>
  );
}

function HistoryContent() {
  const { user, apiKeys, openApiKey, openAuth, toast } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [aspectFilter, setAspectFilter] = useState<AspectFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Generation | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const generationsQuery = useQuery({
    queryKey: ['generations', 'history'],
    queryFn: () => apiFetch<{ generations: Generation[] }>('/api/generations?limit=100'),
    enabled: Boolean(user),
    refetchInterval: (query) => {
      const list = query.state.data?.generations ?? [];
      return list.some(isActiveGeneration) ? 2500 : false;
    },
  });

  const generations = useMemo(
    () => generationsQuery.data?.generations ?? [],
    [generationsQuery.data],
  );

  const stats = useMemo(() => {
    const succeeded = generations.filter((item) => item.status === 'succeeded');
    const active = generations.filter(isActiveGeneration);
    const failed = generations.filter((item) => item.status === 'failed');
    const spend = succeeded.reduce((sum, item) => sum + item.estimatedCostUsd, 0);
    return {
      total: generations.length,
      succeeded: succeeded.length,
      active: active.length,
      failed: failed.length,
      spend,
    };
  }, [generations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return generations.filter((item) => {
      const matchesStatus = isFilteredStatus(item, filter);
      const matchesAspect = aspectFilter === 'all' || item.aspectRatio === aspectFilter;
      const matchesSearch =
        !q ||
        item.prompt.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        providerFor(resolveProviderId(item.provider)).modelName.toLowerCase().includes(q);
      return matchesStatus && matchesAspect && matchesSearch;
    });
  }, [generations, filter, aspectFilter, search]);

  const hasFilters = filter !== 'all' || aspectFilter !== 'all' || search.trim() !== '';

  const clearFilters = () => {
    setFilter('all');
    setAspectFilter('all');
    setSearch('');
  };

  const detailQuery = useQuery({
    queryKey: ['generation', selectedId],
    queryFn: () => apiFetch<{ generation: Generation }>(`/api/generations/${selectedId}`),
    enabled: Boolean(user && selectedId),
    refetchInterval: (query) => {
      const status = query.state.data?.generation.status;
      return status === 'queued' || status === 'running' ? 2000 : false;
    },
  });

  const selected = selectedId
    ? detailQuery.data?.generation ?? generations.find((item) => item.id === selectedId) ?? null
    : null;
  const selectedStatus = detailQuery.data?.generation.status;
  const selectedDetailId = detailQuery.data?.generation.id;

  useEffect(() => {
    if (selectedStatus && selectedStatus !== 'queued' && selectedStatus !== 'running') {
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
    }
  }, [selectedStatus, selectedDetailId, queryClient]);

  const handleActionError = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      setSelectedId(null);
      setDeleteTarget(null);
      openAuth('Your session expired. Sign in again to continue.');
      return;
    }
    toast(errorMessage(error), 'error');
  };

  const openDetails = (item: Generation) => {
    setSelectedId(item.id);
  };

  const reuseSettings = (item: Generation) => {
    const params = new URLSearchParams();
    params.set('prompt', item.prompt);
    params.set('mode', item.mode);
    params.set('aspect', item.aspectRatio);
    params.set('duration', String(item.durationSeconds));
    params.set('resolution', item.resolution);
    params.set('provider', resolveProviderId(item.provider));
    setSelectedId(null);
    navigate(`/generate?${params.toString()}`);
    if (item.mode === 'image') {
      toast('Settings loaded. Add the starting image again in the studio.', 'info');
    }
  };

  const retryGeneration = async (item: Generation, selectNew = false) => {
    const providerId = resolveProviderId(item.provider);
    const provider = providerFor(providerId);
    if (!apiKeys[providerId]?.connected) {
      setSelectedId(null);
      openApiKey(`Connect your ${provider.keyLabel} API key to retry this clip.`, providerId);
      return;
    }
    setActionBusy(true);
    try {
      const data = await apiFetch<{ generation: Generation }>(`/api/generations/${item.id}/retry`, {
        method: 'POST',
        body: '{}',
      });
      const created = data.generation;
      queryClient.setQueryData(['generation', created.id], { generation: created });
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
      if (selectNew) setSelectedId(created.id);
      toast('Retry started. Rendering continues in the background.', 'info');
    } catch (error) {
      handleActionError(error);
    } finally {
      setActionBusy(false);
    }
  };

  const requestDelete = (item: Generation) => {
    setSelectedId(null);
    setDeleteTarget(item);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    try {
      const id = deleteTarget.id;
      await apiFetch(`/api/generations/${id}`, { method: 'DELETE' });
      queryClient.removeQueries({ queryKey: ['generation', id] });
      queryClient.setQueryData<{ generations: Generation[] }>(['generations', 'history'], (current) =>
        current
          ? { generations: current.generations.filter((item) => item.id !== id) }
          : current,
      );
      if (selectedId === id) setSelectedId(null);
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['generations'] });
      toast('Clip deleted.', 'success');
    } catch (error) {
      handleActionError(error);
    } finally {
      setActionBusy(false);
    }
  };

  const closeDetails = () => {
    if (!actionBusy) setSelectedId(null);
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">
            <HistoryIcon size={13} /> Your library
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-cream sm:text-[38px]">
            History
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            Every clip you generate is saved here privately. Watch, download or delete your videos, or reuse a prompt and
            its settings in the studio.
          </p>
        </div>
        <Link to="/generate" className={buttonClasses('primary', 'md')}>
          <Sparkles size={16} /> New video
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total clips" value={String(stats.total)} icon={HistoryIcon} />
        <StatCard label="Complete" value={String(stats.succeeded)} icon={CheckCircle2} />
        <StatCard label="Rendering" value={String(stats.active)} icon={Clock3} />
        <StatCard label="Est. paid API spend" value={formatUsd(stats.spend)} icon={ReceiptText} />
      </div>

      <div className="card mt-6 p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.value === 'all'
                  ? stats.total
                  : tab.value === 'succeeded'
                    ? stats.succeeded
                    : tab.value === 'active'
                      ? stats.active
                      : stats.failed;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilter(tab.value)}
                  className={clsx(
                    'ring-focus inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition',
                    filter === tab.value
                      ? 'bg-accent/15 text-cream shadow-[inset_0_0_0_1px_rgba(155,123,255,0.3)]'
                      : 'text-muted hover:bg-white/[0.05] hover:text-cream',
                  )}
                >
                  {tab.label}
                  <span
                    className={clsx(
                      'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                      filter === tab.value ? 'bg-accent/20 text-[#d8ccff]' : 'bg-white/[0.05] text-faint',
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full sm:w-[160px]">
              <select
                value={aspectFilter}
                onChange={(event) => setAspectFilter(event.target.value as AspectFilter)}
                aria-label="Filter by aspect ratio"
                className="field h-10 px-3.5 text-sm"
              >
                <option value="all">All formats</option>
                <option value="16:9">16:9 Landscape</option>
                <option value="9:16">9:16 Vertical</option>
              </select>
            </div>
            <div className="relative w-full sm:w-[240px]">
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search prompts…"
                aria-label="Search your clips"
                className="field h-10 pl-9 pr-9 text-sm"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="ring-focus absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint transition hover:bg-white/[0.06] hover:text-cream"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {stats.active > 0 ? (
          <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-[11px] font-medium text-amber-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
            {stats.active === 1 ? '1 clip is rendering' : `${stats.active} clips are rendering`} · updates live
          </div>
        ) : null}
      </div>

      {generationsQuery.isLoading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="card overflow-hidden">
              <div className="shimmer aspect-video w-full bg-white/[0.035]" />
              <div className="space-y-2.5 p-4">
                <div className="h-3 w-4/5 rounded bg-white/[0.05]" />
                <div className="h-3 w-3/5 rounded bg-white/[0.04]" />
                <div className="mt-4 h-9 w-full rounded-xl bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      ) : generationsQuery.isError ? (
        <div className="card mt-6 flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-danger/20 bg-danger/10 text-rose-300">
            <AlertCircle size={21} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-cream">Couldn’t load your history</h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
            {errorMessage(generationsQuery.error)}
          </p>
          <Button variant="secondary" className="mt-5" onClick={() => void generationsQuery.refetch()}>
            <RefreshCw size={15} /> Try again
          </Button>
        </div>
      ) : generations.length === 0 ? (
        <EmptyLibrary />
      ) : filtered.length === 0 ? (
        <div className="card mt-6 flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-faint">
            <Search size={20} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-cream">No clips match those filters</h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
            Try a different status, format or search term to find the clip you’re looking for.
          </p>
          {hasFilters ? (
            <Button variant="secondary" className="mt-5" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-center justify-between gap-3 text-[11px] text-faint">
            <span>
              Showing {filtered.length} of {generations.length} {generations.length === 1 ? 'clip' : 'clips'}
            </span>
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="ring-focus rounded font-semibold text-[#cbbdff] transition hover:text-white"
              >
                Clear filters
              </button>
            ) : null}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
              <ClipCard
                key={item.id}
                generation={item}
                retryBusy={actionBusy}
                onOpen={() => openDetails(item)}
                onRetry={() => void retryGeneration(item)}
                onReuse={() => reuseSettings(item)}
                onDelete={() => requestDelete(item)}
              />
            ))}
          </div>
        </>
      )}

      <Modal
        open={selectedId !== null}
        onClose={closeDetails}
        size="lg"
        title={selected ? 'Clip details' : 'Loading clip'}
        description={
          selected
            ? `Created ${formatDate(selected.createdAt)} · Clip ID ${selected.id.slice(0, 12)}…`
            : undefined
        }
      >
        {selected ? (
          <div className="space-y-4">
            {selected.status === 'succeeded' && selected.videoUrl ? (
              <div
                className={clsx(
                  'overflow-hidden rounded-2xl border border-white/[0.08] bg-black',
                  selected.aspectRatio === '9:16' ? 'mx-auto w-full max-w-[300px]' : 'w-full',
                )}
              >
                <video
                  key={selected.id}
                  src={selected.videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className={clsx(
                    'w-full bg-black object-contain',
                    selected.aspectRatio === '9:16' ? 'aspect-[9/16] max-h-[520px]' : 'aspect-video',
                  )}
                />
              </div>
            ) : null}

            {isActiveGeneration(selected) ? <ActiveProgress generation={selected} /> : null}

            {selected.status === 'failed' ? (
              <div className="rounded-2xl border border-danger/20 bg-danger/[0.06] p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/15 text-rose-300">
                    <AlertCircle size={19} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-rose-50">This clip didn’t finish</p>
                    <p className="mt-1 text-sm leading-relaxed text-rose-100/75">
                      {selected.errorMessage ||
                        `${providerFor(resolveProviderId(selected.provider)).modelName} could not complete this generation. Try again or adjust the prompt.`}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">Prompt</p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#d8d5e8]">{selected.prompt}</p>
                </div>
                {selected.sourceImageUrl ? (
                  <div className="hidden shrink-0 sm:block">
                    <img
                      src={selected.sourceImageUrl}
                      alt="Starting frame"
                      className="h-16 w-16 rounded-xl border border-white/10 object-cover"
                    />
                  </div>
                ) : null}
              </div>
              {selected.sourceImageUrl ? (
                <div className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3 text-[11px] text-faint sm:hidden">
                  <ImageIcon size={13} /> Started from a reference image
                </div>
              ) : null}
            </div>

            <MetaGrid generation={selected} />

            {selected.status === 'succeeded' && selected.localVideoPath ? (
              <OpenCodeClipPath path={selected.localVideoPath} />
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-4">
              {selected.status === 'succeeded' && selected.videoUrl ? (
                <a
                  href={selected.videoUrl}
                  download={`muse-video-${selected.id}.mp4`}
                  className={buttonClasses('primary', 'md')}
                >
                  <Download size={16} /> Download MP4
                </a>
              ) : null}
              {selected.status === 'failed' ? (
                <Button onClick={() => void retryGeneration(selected, true)} loading={actionBusy}>
                  {!actionBusy ? <RefreshCw size={15} /> : null}
                  Retry generation
                </Button>
              ) : null}
              {!isActiveGeneration(selected) ? (
                <Button variant="secondary" onClick={() => reuseSettings(selected)}>
                  <RotateCcw size={15} /> Reuse settings
                </Button>
              ) : null}
              <Link
                to={`/generate?gen=${selected.id}&provider=${resolveProviderId(selected.provider)}`}
                onClick={() => setSelectedId(null)}
                className={buttonClasses('ghost', 'md')}
              >
                <ExternalLink size={15} /> Open in studio
              </Link>
              {!isActiveGeneration(selected) ? (
                <Button
                  variant="ghost"
                  onClick={() => requestDelete(selected)}
                  className="ml-auto text-rose-300 hover:bg-danger/10 hover:text-rose-200"
                >
                  <Trash2 size={15} /> Delete
                </Button>
              ) : null}
            </div>
          </div>
        ) : detailQuery.isError ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/10 text-rose-300">
              <AlertCircle size={21} />
            </div>
            <p className="mt-3 text-sm font-semibold text-cream">Couldn’t load this clip</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
              {errorMessage(detailQuery.error)}
            </p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => void detailQuery.refetch()}>
              Try again
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="shimmer aspect-video rounded-2xl bg-white/[0.04]" />
            <div className="h-3 w-4/5 rounded bg-white/[0.05]" />
            <div className="h-3 w-3/5 rounded bg-white/[0.04]" />
          </div>
        )}
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!actionBusy) setDeleteTarget(null);
        }}
        size="sm"
        title="Delete this clip?"
        description="The video file, reference image and history entry will be permanently removed from your account. This cannot be undone."
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={actionBusy}>
            Cancel
          </Button>
          <Button variant="danger" loading={actionBusy} onClick={() => void confirmDelete()}>
            <Trash2 size={15} /> Delete clip
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof HistoryIcon;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">{label}</p>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
          <Icon size={14} />
        </span>
      </div>
      <p className="mt-2 truncate text-xl font-extrabold tracking-tight text-cream sm:text-2xl">{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: Generation['status'] }) {
  if (status === 'succeeded') {
    return (
      <Pill tone="success">
        <CheckCircle2 size={12} /> Complete
      </Pill>
    );
  }
  if (status === 'failed') {
    return (
      <Pill tone="danger">
        <AlertCircle size={12} /> Failed
      </Pill>
    );
  }
  return (
    <Pill tone="warn">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
      {status === 'queued' ? 'Queued' : 'Rendering'}
    </Pill>
  );
}

function ClipPreview({ generation }: { generation: Generation }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (hovered) {
      video.muted = true;
      void video.play().catch(() => undefined);
    } else {
      video.pause();
      try {
        video.currentTime = 0.05;
      } catch {
        // Metadata may not be loaded yet.
      }
    }
  }, [hovered, generation.videoUrl]);

  if (generation.status === 'succeeded' && generation.videoUrl) {
    const vertical = generation.aspectRatio === '9:16';
    return (
      <div
        className="relative h-full w-full"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-[#1b1436] via-[#12111d] to-[#0b0b13]" />
        <video
          ref={videoRef}
          src={`${generation.videoUrl}#t=0.05`}
          muted
          loop
          playsInline
          preload="metadata"
          className={clsx(
            'relative h-full w-full object-cover transition duration-500',
            vertical && 'object-contain',
            hovered && 'scale-[1.02]',
          )}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
      </div>
    );
  }

  if (isActiveGeneration(generation)) {
    const queued = generation.status === 'queued';
    const provider = providerFor(resolveProviderId(generation.provider));
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-[#1c1638] via-[#13121f] to-[#0d0d16]">
        <div className="orb left-1/2 top-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 bg-accent/25 glow-pulse" />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/15 text-[#d6c9ff]">
          <Spinner size={18} />
        </span>
        <p className="relative text-xs font-semibold text-cream">{queued ? 'Queued' : 'Rendering'}</p>
        <p className="relative inline-flex items-center gap-1 text-[11px] text-faint">
          {provider.audio ? 'Picture and sound' : (
            <>
              <VolumeX size={11} /> Silent render
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-[#2a121d] via-[#17111a] to-[#0d0d16]">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-danger/25 bg-danger/15 text-rose-300">
        <AlertCircle size={19} />
      </span>
      <p className="text-xs font-semibold text-rose-50">Generation failed</p>
      <p className="text-[11px] text-rose-200/50">Open to see why</p>
    </div>
  );
}

function ClipCard({
  generation,
  retryBusy,
  onOpen,
  onRetry,
  onReuse,
  onDelete,
}: {
  generation: Generation;
  retryBusy: boolean;
  onOpen: () => void;
  onRetry: () => void;
  onReuse: () => void;
  onDelete: () => void;
}) {
  const active = isActiveGeneration(generation);
  const succeeded = generation.status === 'succeeded';
  const failed = generation.status === 'failed';
  const viewLabel = active ? 'View progress' : failed ? 'View error' : 'View clip';
  const provider = providerFor(resolveProviderId(generation.provider));

  return (
    <article className="card card-hover group relative flex flex-col overflow-hidden">
      <div className="relative aspect-video w-full overflow-hidden bg-[#0b0b13]">
        <ClipPreview generation={generation} />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
          <StatusBadge status={generation.status} />
          <span className="rounded-full border border-white/10 bg-black/50 px-2 py-1 text-[10px] font-semibold text-white/80 backdrop-blur-md">
            {generation.aspectRatio} · {generation.durationSeconds}s
          </span>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="ring-focus absolute inset-0 z-10"
          aria-label={`Open clip details: ${generation.prompt}`}
        >
          <span className="sr-only">Open clip details</span>
        </button>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 bg-gradient-to-t from-black/85 via-black/20 to-transparent p-3 pt-10">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[10px] font-semibold text-white/80 backdrop-blur-md">
            {generation.mode === 'image' ? <ImageIcon size={11} /> : <Play size={11} />}
            {generation.mode === 'image' ? 'Image to video' : 'Text to video'}
          </span>
          <span className="text-[10px] font-medium text-white/65">{generation.resolution}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <button type="button" onClick={onOpen} className="ring-focus rounded text-left">
          <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-cream transition group-hover:text-white">
            {generation.prompt}
          </p>
        </button>
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11px] text-faint">
          <span>{timeAgo(generation.completedAt ?? generation.createdAt)}</span>
          <span className="text-faint/50">·</span>
          <span>{provider.modelName}</span>
          <span className="text-faint/50">·</span>
          <span className={provider.free ? 'font-semibold text-emerald-300' : undefined}>
            {provider.free ? 'Free' : `Est. ${formatUsd(generation.estimatedCostUsd)}`}
          </span>
        </p>

        <div className="mt-auto flex items-center gap-1 pt-3.5">
          <button
            type="button"
            onClick={onOpen}
            className="ring-focus inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 text-xs font-semibold text-cream transition hover:border-white/15 hover:bg-white/[0.08]"
          >
            {viewLabel} <ArrowRight size={13} />
          </button>
          {failed ? (
            <IconButton label="Retry generation" onClick={onRetry} disabled={retryBusy}>
              {retryBusy ? <Spinner size={15} /> : <RefreshCw size={15} />}
            </IconButton>
          ) : null}
          {succeeded && generation.videoUrl ? (
            <a
              href={generation.videoUrl}
              download={`muse-video-${generation.id}.mp4`}
              aria-label="Download MP4"
              title="Download MP4"
              className="ring-focus inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-white/[0.07] hover:text-cream"
            >
              <Download size={15} />
            </a>
          ) : null}
          <IconButton label="Reuse prompt and settings" onClick={onReuse}>
            <RotateCcw size={15} />
          </IconButton>
          {!active ? (
            <IconButton
              label="Delete clip"
              onClick={onDelete}
              className="hover:bg-danger/10 hover:text-rose-300"
            >
              <Trash2 size={15} />
            </IconButton>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function OpenCodeClipPath({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const fileName = path.split(/[\\/]/).pop() ?? path;

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-black/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-faint">OpenCode export</p>
          <p className="mt-1 truncate text-[11px] font-semibold text-cream" title={path}>
            {fileName}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void copyPath()}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy path'}
        </Button>
      </div>
      <p className="mt-2 break-all text-[11px] leading-relaxed text-faint">{path}</p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
        Attach this MP4 in OpenCode Desktop, or ask the agent to call <code>muse_video_show</code> to play it in the
        session timeline and Media tab (enable Settings → Experimental → Media in the timeline).
      </p>
    </div>
  );
}

function MetaGrid({ generation }: { generation: Generation }) {
  const provider = providerFor(resolveProviderId(generation.provider));
  const meta: Array<[string, string]> = [
    ['Mode', generation.mode === 'image' ? 'Image to video' : 'Text to video'],
    ['Aspect ratio', generation.aspectRatio],
    ['Duration', `${generation.durationSeconds}s`],
    ['Resolution', generation.resolution],
    [provider.costLabel, formatCost(generation.estimatedCostUsd)],
    ['Model', provider.modelName],
    ['Audio', provider.audio ? 'With sound' : 'Silent'],
    ['Created', formatDate(generation.createdAt)],
    [
      generation.status === 'failed' ? 'Failed' : 'Completed',
      generation.completedAt ? formatDate(generation.completedAt) : '—',
    ],
  ];

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {meta.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-faint">{label}</p>
          <p className="mt-1 text-[11px] font-semibold leading-snug text-cream">{value}</p>
        </div>
      ))}
    </div>
  );
}

function ActiveProgress({ generation }: { generation: Generation }) {
  const elapsed = useElapsedSeconds(generation.startedAt ?? generation.createdAt, true);
  const queued = generation.status === 'queued';
  const provider = providerFor(resolveProviderId(generation.provider));
  const phase = queued ? 'Waiting for a render slot' : renderPhase(elapsed, provider.id);

  return (
    <div className="relative flex min-h-[280px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#1c1638] via-[#13121f] to-[#0d0d16] px-5 py-10 text-center">
      <div className="orb left-[15%] top-[-30%] h-[240px] w-[240px] bg-accent/20 glow-pulse" />
      <div className="orb bottom-[-40%] right-[10%] h-[240px] w-[240px] bg-pink/10 glow-pulse" />
      <div className="relative">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/15 text-[#d6c9ff] shadow-[0_0_40px_-5px_rgba(155,123,255,0.55)]">
          <Sparkles size={24} />
        </span>
        <p className="mt-4 text-sm font-bold text-cream">{phase}…</p>
        <p className="mt-1.5 text-xs text-faint">
          {queued ? 'This clip will start as soon as a render slot is free.' : `Rendering for ${formatDuration(elapsed)}`}
        </p>
        <p className="mx-auto mt-3 max-w-sm text-xs leading-relaxed text-faint">
          {provider.progressNote} You can close this dialog; rendering continues in the background.
        </p>
      </div>
    </div>
  );
}

function EmptyLibrary() {
  return (
    <div className="card relative mt-6 overflow-hidden">
      <div className="absolute inset-0 opacity-[0.14]">
        <img src={assetUrl('/hero-fallback.webp')} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-panel via-panel/85 to-panel/50" />
      </div>
      <div className="relative flex flex-col items-center px-6 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-[#cfc0ff]">
          <HistoryIcon size={23} />
        </div>
        <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-cream">
          Your first clip is waiting
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          Generate a video in the studio and it will show up here automatically. You can watch, download, reuse or delete
          every clip from this page.
        </p>
        <Link to="/generate" className={buttonClasses('primary', 'md') + ' mt-5'}>
          <Sparkles size={16} /> Open the studio
        </Link>
      </div>
    </div>
  );
}
