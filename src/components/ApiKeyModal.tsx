import { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, ExternalLink, KeyRound, Lock, ReceiptText } from 'lucide-react';
import clsx from 'clsx';
import { PROVIDERS, providerFor, type ProviderId } from '../data/catalog';
import { apiFetch, errorMessage } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { ApiKeyStatus } from '../lib/types';
import { Button, Modal } from './ui';

export function ApiKeyModal() {
  const { apiKeyOpen, apiKeyReason, apiKeyProvider, closeApiKey, apiKeys, refreshApiKeys, toast } = useApp();
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>(apiKeyProvider);
  const [keyValue, setKeyValue] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (apiKeyOpen) {
      setSelectedProvider(apiKeyProvider);
      setKeyValue('');
      setShowKey(false);
      setError(null);
    }
  }, [apiKeyOpen, apiKeyProvider]);

  const provider = providerFor(selectedProvider);
  const status = apiKeys[selectedProvider];
  const connected = Boolean(status && status.connected);
  const last4 = status && status.connected ? status.last4 : null;

  const selectProvider = (next: ProviderId) => {
    if (busy || next === selectedProvider) return;
    setSelectedProvider(next);
    setKeyValue('');
    setShowKey(false);
    setError(null);
  };

  const save = async () => {
    const trimmed = keyValue.trim();
    if (trimmed.length < 8) {
      setError(`Paste your complete ${provider.keyLabel} API key.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<ApiKeyStatus & { connected: true }>(
        `/api/account/api-keys/${selectedProvider}`,
        {
          method: 'PUT',
          body: JSON.stringify({ apiKey: trimmed }),
        },
      );
      await refreshApiKeys();
      setKeyValue('');
      toast(
        result.connected
          ? `${provider.modelName} key saved · ending in ${result.last4}`
          : 'API key saved.',
        'success',
      );
      closeApiKey();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={apiKeyOpen}
      onClose={() => {
        if (!busy) closeApiKey();
      }}
      size="md"
      title={connected ? `${provider.modelName} key` : `Connect your ${provider.keyLabel} API key`}
      description={
        apiKeyReason ||
        (provider.free
          ? 'CogVideoX-Flash is free on Zhipu BigModel — generation runs on your own Zhipu API key.'
          : 'Gemini Omni Flash runs on your own Google Gemini key, billed directly by Google.')
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/[0.07] bg-black/20 p-1.5">
          {PROVIDERS.map((option) => {
            const optionStatus = apiKeys[option.id];
            const active = option.id === selectedProvider;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => selectProvider(option.id)}
                disabled={busy}
                className={clsx(
                  'ring-focus rounded-xl px-3 py-2.5 text-left transition disabled:opacity-60',
                  active
                    ? 'bg-white/10 text-cream shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                    : 'text-muted hover:bg-white/[0.04] hover:text-cream',
                )}
              >
                <span className="flex items-center gap-2 text-xs font-semibold">
                  <span
                    className={clsx(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      optionStatus?.connected ? 'bg-success' : 'bg-white/20',
                    )}
                  />
                  {option.modelName}
                  {option.free ? (
                    <span className="ml-auto rounded-md border border-success/20 bg-success/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">
                      Free
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 block text-[10px] leading-snug text-faint">{option.company}</span>
              </button>
            );
          })}
        </div>

        {connected ? (
          <div className="flex items-center gap-3 rounded-2xl border border-success/20 bg-success/[0.06] px-4 py-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
              <CheckCircle2 size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-emerald-100">{provider.keyLabel} key connected</p>
              <p className="text-xs text-emerald-200/70">
                Ending in {last4} · stored encrypted on this server
              </p>
            </div>
          </div>
        ) : null}

        <div>
          <label htmlFor="api-key-input" className="mb-2 block text-sm font-semibold text-cream">
            {connected ? `Replace ${provider.keyLabel} API key` : `${provider.keyLabel} API key`}
          </label>
          <div className="relative">
            <div className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint">
              <KeyRound size={16} />
            </div>
            <input
              id="api-key-input"
              type={showKey ? 'text' : 'password'}
              value={keyValue}
              onChange={(event) => setKeyValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !busy) void save();
              }}
              placeholder={provider.keyPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="field h-12 pl-10 pr-11 font-mono text-sm"
              disabled={busy}
            />
            <button
              type="button"
              onClick={() => setShowKey((current) => !current)}
              className="ring-focus absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition hover:bg-white/[0.06] hover:text-cream"
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
            >
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-faint">
            The key is validated with {provider.company}, encrypted with AES-256-GCM and never sent back to this browser
            after saving.
          </p>
        </div>

        {error ? (
          <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm leading-relaxed text-rose-200" role="alert">
            {error}
          </p>
        ) : null}

        <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 text-sm">
          <div className="flex items-start gap-3">
            <ReceiptText size={16} className="mt-0.5 shrink-0 text-accent" />
            {provider.free ? (
              <p className="leading-relaxed text-muted">
                <span className="font-semibold text-cream">CogVideoX-Flash is free on Zhipu BigModel.</span> There is no
                per-clip charge from Zhipu, but you need a Zhipu account and free-model rate and concurrency limits
                apply. Clips are 5 seconds, 1080p and silent.
              </p>
            ) : (
              <p className="leading-relaxed text-muted">
                <span className="font-semibold text-cream">Google bills your account directly.</span> Video generation
                has no Gemini free tier, so billing must be enabled on your Google AI Studio / Cloud project. A 5s 720p
                clip costs about <span className="font-semibold text-cream">$0.35</span>.
              </p>
            )}
          </div>
          <div className="flex items-start gap-3">
            <Lock size={16} className="mt-0.5 shrink-0 text-accent" />
            <p className="leading-relaxed text-muted">
              Your key is only decrypted in server memory while your own generation is running.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <a
            href={provider.keyHelpUrl}
            target="_blank"
            rel="noreferrer"
            className="ring-focus inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-[#c6b6ff] transition hover:text-white sm:justify-start"
          >
            {provider.keyHelpLabel} <ExternalLink size={14} />
          </a>
          <div className="flex gap-2.5">
            <Button variant="ghost" onClick={closeApiKey} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              {connected ? 'Replace key' : 'Save key'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
