import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock3,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  UserRound,
  Video,
} from 'lucide-react';
import { AuthRequired, PageLoading } from '../components/AuthRequired';
import { Button, Modal, Pill } from '../components/ui';
import { PROVIDERS, providerFor, type ProviderId } from '../data/catalog';
import { apiFetch, errorMessage } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatDate, formatUsd, initials } from '../lib/format';
import type { Generation, User } from '../lib/types';

type ConfirmAction =
  | { type: 'remove-key'; provider: ProviderId }
  | { type: 'delete-account' }
  | null;

export function SettingsPage() {
  const { userLoading } = useApp();
  if (userLoading) return <PageLoading label="Loading your account…" />;
  return (
    <AuthRequired
      title="Sign in to manage your account"
      description="Your profile, API keys and generation history are tied to your account."
    >
      <SettingsContent />
    </AuthRequired>
  );
}

function SettingsContent() {
  const { user, config, apiKeys, apiKeysLoading, refreshApiKeys, openApiKey, toast } = useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generationsQuery = useQuery({
    queryKey: ['generations', 'settings'],
    queryFn: () => apiFetch<{ generations: Generation[] }>('/api/generations?limit=100'),
    enabled: Boolean(user),
  });

  const stats = useMemo(() => {
    const generations = generationsQuery.data?.generations ?? [];
    const succeeded = generations.filter((item) => item.status === 'succeeded');
    const active = generations.filter((item) => item.status === 'queued' || item.status === 'running');
    const failed = generations.filter((item) => item.status === 'failed');
    const spend = succeeded.reduce((sum, item) => sum + item.estimatedCostUsd, 0);
    return { total: generations.length, succeeded: succeeded.length, active: active.length, failed: failed.length, spend };
  }, [generationsQuery.data]);

  if (!user) return null;

  const signOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', body: '{}' });
      queryClient.removeQueries({ queryKey: ['generations'] });
      queryClient.removeQueries({ queryKey: ['api-keys'] });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      toast('Signed out.', 'info');
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runConfirm = async () => {
    if (!confirmAction) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmAction.type === 'remove-key') {
        const provider = providerFor(confirmAction.provider);
        await apiFetch(`/api/account/api-keys/${confirmAction.provider}`, { method: 'DELETE' });
        await refreshApiKeys();
        toast(`${provider.modelName} API key removed.`, 'success');
      } else {
        await apiFetch('/api/account', { method: 'DELETE' });
        queryClient.removeQueries({ queryKey: ['generations'] });
        queryClient.removeQueries({ queryKey: ['api-keys'] });
        await queryClient.invalidateQueries({ queryKey: ['me'] });
        toast('Your account and clips were deleted.', 'success');
        navigate('/');
      }
      setConfirmAction(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const connectedCount = PROVIDERS.filter((provider) => apiKeys[provider.id].connected).length;
  const limits = config?.limits;
  const removeProvider = confirmAction?.type === 'remove-key' ? providerFor(confirmAction.provider) : null;

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b8a6ff]">Account</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-cream sm:text-[38px]">Settings</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          Manage your profile, your encrypted API keys and the clips saved to your account.
        </p>
      </div>

      {error ? (
        <div className="mb-5 rounded-xl border border-danger/25 bg-danger/10 px-4 py-3 text-sm text-rose-200" role="alert">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* Profile */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.05] text-muted">
                <UserRound size={16} />
              </span>
              <h2 className="text-[15px] font-bold text-cream">Profile</h2>
              {user.email === 'dev@muse.local' ? (
                <Pill tone="warn" className="ml-auto">
                  Local dev account
                </Pill>
              ) : null}
            </div>
            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
              <Avatar user={user} size={64} />
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-cream">{user.name}</p>
                <p className="mt-0.5 truncate text-sm text-muted">{user.email}</p>
                <p className="mt-1.5 text-xs text-faint">Member since {formatDate(user.createdAt)}</p>
              </div>
              <Button variant="secondary" onClick={() => void signOut()} loading={busy && !confirmAction}>
                {!busy ? <LogOut size={15} /> : null}
                Sign out
              </Button>
            </div>
          </section>

          {/* API keys */}
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/12 text-accent">
                <KeyRound size={16} />
              </span>
              <h2 className="text-[15px] font-bold text-cream">API keys</h2>
              <Pill tone={connectedCount > 0 ? 'success' : 'warn'} className="ml-auto">
                {connectedCount} of {PROVIDERS.length} connected
              </Pill>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-faint">
              Connect one or both keys. The free track uses Zhipu; Gemini adds native audio, longer clips and more
              resolutions. Keys are validated before saving and never returned to this browser.
            </p>

            <div className="mt-5 space-y-3">
              {PROVIDERS.map((provider) => {
                const status = apiKeys[provider.id];
                const connected = status.connected;
                const last4 = status.connected ? status.last4 : null;
                const updatedAt = status.connected ? status.updatedAt : null;
                return (
                  <div
                    key={provider.id}
                    className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            connected ? 'bg-success/15 text-success' : 'bg-white/[0.05] text-muted'
                          }`}
                        >
                          {connected ? <Lock size={18} /> : <KeyRound size={18} />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-cream">{provider.modelName}</p>
                            {provider.free ? (
                              <span className="rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Free model
                              </span>
                            ) : (
                              <span className="rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-[#d3c5ff]">
                                Paid API
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {provider.company} · {provider.summary}
                          </p>
                        </div>
                      </div>
                      {apiKeysLoading ? (
                        <span className="text-xs text-faint">Checking…</span>
                      ) : connected ? (
                        <Pill tone="success">
                          <CheckCircle2 size={12} /> Connected
                        </Pill>
                      ) : (
                        <Pill tone="warn">Not connected</Pill>
                      )}
                    </div>

                    {connected ? (
                      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-success/20 bg-success/[0.05] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-semibold text-emerald-100">Key ending in {last4}</p>
                          <p className="mt-0.5 text-xs text-emerald-200/65">
                            Encrypted with AES-256-GCM · updated {updatedAt ? formatDate(updatedAt) : 'recently'}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button size="sm" variant="secondary" onClick={() => openApiKey(undefined, provider.id)}>
                            Replace
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setConfirmAction({ type: 'remove-key', provider: provider.id })}
                          >
                            <Trash2 size={14} /> Remove
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 rounded-xl border border-amber-400/15 bg-amber-400/[0.04] p-3.5">
                        <p className="text-[13px] leading-relaxed text-amber-100/75">
                          {provider.id === 'zhipu'
                            ? 'Create a Zhipu BigModel API key. CogVideoX-Flash is listed as a free model; Zhipu account eligibility and free-model rate limits apply.'
                            : 'Create a key in Google AI Studio on a project with billing enabled. Gemini video generation has no free tier.'}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <Button
                            size="sm"
                            onClick={() =>
                              openApiKey(`Add your ${provider.keyLabel} API key to start generating.`, provider.id)
                            }
                          >
                            <KeyRound size={14} /> Connect {provider.keyLabel} key
                          </Button>
                          <a
                            href={provider.keyHelpUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="ring-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[#c6b6ff] transition hover:text-white"
                          >
                            {provider.keyHelpLabel} <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 grid gap-2 text-xs leading-relaxed text-faint">
              <p className="flex items-start gap-2">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-success" />
                Full keys are never sent back to this browser. They are only decrypted in server memory while one of your
                clips is rendering.
              </p>
              <p className="flex items-start gap-2">
                <ReceiptText size={14} className="mt-0.5 shrink-0 text-accent" />
                Google bills your own AI Studio / Cloud project directly; Zhipu's free model has no per-clip charge. Muse
                Video charges nothing. See{' '}
                <Link to="/pricing" className="ring-focus rounded font-semibold text-[#cbbdff] hover:text-white">
                  estimated costs
                </Link>
                .
              </p>
            </div>
          </section>

          {/* Danger zone */}
          <section className="rounded-[20px] border border-danger/20 bg-danger/[0.03] p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger/10 text-rose-300">
                <TriangleAlert size={16} />
              </span>
              <h2 className="text-[15px] font-bold text-rose-100">Danger zone</h2>
            </div>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-cream">Delete account</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
                  Permanently removes your account, encrypted API keys, generation history, uploaded images and
                  rendered videos. This cannot be undone.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setConfirmAction({ type: 'delete-account' })}>
                <Trash2 size={14} /> Delete account
              </Button>
            </div>
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/12 text-accent">
                <Video size={16} />
              </span>
              <h2 className="text-[15px] font-bold text-cream">Usage</h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Stat label="Clips created" value={String(stats.total)} icon={Sparkles} />
              <Stat label="Completed" value={String(stats.succeeded)} icon={CheckCircle2} />
              <Stat label="In progress" value={String(stats.active)} icon={Clock3} />
              <Stat label="Est. spend" value={formatUsd(stats.spend)} icon={ReceiptText} />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-faint">
              Estimated from listed clip rates for your completed generations in the latest 100 clips. Google bills your
              Google project directly; Zhipu's free model costs $0. Check your provider console for actual usage.
            </p>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-cream">Free account limits</h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li className="flex items-start justify-between gap-3">
                <span>Concurrent clips</span>
                <span className="font-semibold text-cream">{limits?.maxConcurrentPerUser ?? 2}</span>
              </li>
              <li className="flex items-start justify-between gap-3">
                <span>Generations per day</span>
                <span className="font-semibold text-cream">{limits?.dailyLimit ?? 25}</span>
              </li>
              <li className="flex items-start justify-between gap-3">
                <span>Free track</span>
                <span className="text-right font-semibold text-cream">5s · 1080p · silent</span>
              </li>
              <li className="flex items-start justify-between gap-3">
                <span>Gemini track</span>
                <span className="text-right font-semibold text-cream">5–15s · 360p–1080p</span>
              </li>
            </ul>
            <p className="mt-3 border-t border-white/[0.06] pt-3 text-[11px] leading-relaxed text-faint">
              Limits keep your key and the shared server healthy. Failed videos do not count toward spend; all
              generations count toward the daily limit.
            </p>
          </section>

          <div className="flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[11px] leading-relaxed text-faint">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-success" />
            <p>
              Muse Video never sees or stores your Google password. Sign-in only shares your basic profile (name,
              email and avatar).
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmAction !== null}
        onClose={() => {
          if (!busy) setConfirmAction(null);
        }}
        size="sm"
        title={removeProvider ? `Remove ${removeProvider.modelName} API key?` : 'Delete your account?'}
        description={
          removeProvider
            ? `You can still browse and view your existing clips, but you will need to add a ${removeProvider.keyLabel} key again before generating with ${removeProvider.modelName}.`
            : 'This permanently deletes your profile, API keys, uploaded images and every generated clip in your History. It cannot be undone.'
        }
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setConfirmAction(null)} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={() => void runConfirm()}
          >
            {confirmAction?.type === 'remove-key' ? 'Remove key' : 'Delete account permanently'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function Avatar({ user, size }: { user: User; size: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#f472b6] text-lg font-bold text-white ring-1 ring-white/15"
      style={{ width: size, height: size }}
    >
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(user.name)}
    </span>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Video }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-faint">
        <Icon size={12} className="text-accent" />
        {label}
      </div>
      <p className="mt-2 text-lg font-bold text-cream">{value}</p>
    </div>
  );
}
