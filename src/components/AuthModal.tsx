import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Code2, ShieldCheck, Sparkles } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { User } from '../lib/types';
import { Button, Modal, Spinner } from './ui';

let googleScriptPromise: Promise<void> | null = null;
function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;
  const loaded = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    const script = existing ?? document.createElement('script');
    const onLoad = () => {
      if (window.google?.accounts?.id) resolve();
      else reject(new Error('Google sign-in did not initialize.'));
    };
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', () => reject(new Error('Could not load Google sign-in.')), { once: true });
    if (!existing) {
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
  googleScriptPromise = loaded.catch((error: unknown) => {
    googleScriptPromise = null;
    throw error;
  });
  return googleScriptPromise;
}

export function AuthModal() {
  const { authOpen, authReason, closeAuth, config, toast } = useApp();
  const queryClient = useQueryClient();
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const finishSignIn = useCallback(
    async (user: User | null | undefined, message: string) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me'] }),
        queryClient.invalidateQueries({ queryKey: ['api-keys'] }),
      ]);
      toast(message, 'success');
      closeAuth();
    },
    [closeAuth, queryClient, toast],
  );

  const handleCredential = useCallback(
    async (response: { credential?: string }) => {
      if (!response.credential) {
        setGoogleError('Google did not return a credential. Try again.');
        return;
      }
      setBusy(true);
      setGoogleError(null);
      try {
        const data = await apiFetch<{ user: User }>('/api/auth/google', {
          method: 'POST',
          body: JSON.stringify({ credential: response.credential }),
        });
        await finishSignIn(data.user, `Welcome, ${data.user.name.split(' ')[0]}!`);
      } catch (error) {
        setGoogleError(errorMessage(error));
      } finally {
        setBusy(false);
      }
    },
    [finishSignIn],
  );

  useEffect(() => {
    if (!authOpen) {
      setGoogleError(null);
      return;
    }
    const clientId = config?.auth.googleClientId;
    if (!clientId) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !googleButtonRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: handleCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        googleButtonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: 320,
          logo_alignment: 'center',
        });
      })
      .catch((error) => {
        if (!cancelled) setGoogleError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [authOpen, config?.auth.googleClientId, handleCredential]);

  const signInDev = async () => {
    setDevBusy(true);
    setGoogleError(null);
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/dev', { method: 'POST', body: '{}' });
      await finishSignIn(data.user, `Signed in locally as ${data.user.name}.`);
    } catch (error) {
      setGoogleError(errorMessage(error));
    } finally {
      setDevBusy(false);
    }
  };

  const googleConfigured = Boolean(config?.auth.googleClientId);
  const devEnabled = Boolean(config?.auth.devEnabled);
  const anyMethod = googleConfigured || devEnabled;

  return (
    <Modal
      open={authOpen}
      onClose={() => {
        if (!busy && !devBusy) closeAuth();
      }}
      size="sm"
      title="Welcome to Muse Video"
      description={
        authReason ||
        'Sign in to generate clips, keep a private history and connect your own Gemini, Zhipu or CLōD API key.'
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-accent/20 bg-accent/[0.07] p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Sparkles size={17} />
          </div>
          <div className="text-sm leading-relaxed text-[#d9d3ef]">
            <span className="font-semibold text-cream">Free to use.</span> No subscription and no credits — try the
            free Zhipu CogVideoX-Flash or CLōD LTX 2.5 track with your own key, or use Gemini with your own Google key and pay Google directly.
          </div>
        </div>

        {googleConfigured ? (
          <div className="space-y-2">
            <div ref={googleButtonRef} className="flex min-h-[44px] justify-center overflow-hidden rounded-full" />
            {busy ? (
              <div className="flex items-center justify-center gap-2 text-sm text-muted">
                <Spinner size={16} /> Signing you in…
              </div>
            ) : null}
          </div>
        ) : null}

        {googleConfigured && devEnabled ? (
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-faint">or</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>
        ) : null}

        {devEnabled ? (
          <div className="space-y-2">
            <Button variant="secondary" size="lg" full loading={devBusy} onClick={signInDev} disabled={busy}>
              {!devBusy ? <Code2 size={17} /> : null}
              Continue with local dev login
            </Button>
            <p className="text-center text-xs leading-relaxed text-faint">
              Local development only. No Google account needed; the same dev account is reused.
            </p>
          </div>
        ) : null}

        {!anyMethod ? (
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3.5 text-sm leading-relaxed text-amber-100">
            Sign-in is not configured yet. Add <code className="text-amber-200">GOOGLE_CLIENT_ID</code> to the server
            environment to enable Google sign-in.
          </div>
        ) : null}

        {googleError ? (
          <p className="rounded-xl border border-danger/25 bg-danger/10 px-3.5 py-2.5 text-sm text-rose-200" role="alert">
            {googleError}
          </p>
        ) : null}

        <div className="flex items-start gap-2.5 border-t border-white/[0.07] pt-4 text-xs leading-relaxed text-faint">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-muted" />
          <span>
            We only store your name, email and avatar for your account. Your API keys are encrypted and never shown
            again after saving.
          </span>
        </div>
      </div>
    </Modal>
  );
}
