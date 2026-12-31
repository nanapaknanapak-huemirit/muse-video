import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ProviderId } from '../data/catalog';
import { apiFetch } from './api';
import type { ApiKeysStatus, AppConfig, User } from './types';

const EMPTY_API_KEYS: ApiKeysStatus = {
  gemini: { connected: false },
  zhipu: { connected: false },
  clod: { connected: false },
};

type ToastTone = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface AppContextValue {
  user: User | null;
  userLoading: boolean;
  config: AppConfig | undefined;
  configLoading: boolean;
  apiKeys: ApiKeysStatus;
  apiKeysLoading: boolean;
  refreshApiKeys: () => Promise<unknown>;
  authOpen: boolean;
  authReason: string | null;
  openAuth: (reason?: string) => void;
  closeAuth: () => void;
  apiKeyOpen: boolean;
  apiKeyReason: string | null;
  apiKeyProvider: ProviderId;
  openApiKey: (reason?: string, provider?: ProviderId) => void;
  closeApiKey: () => void;
  toast: (message: string, tone?: ToastTone) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [authOpen, setAuthOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [apiKeyOpen, setApiKeyOpen] = useState(false);
  const [apiKeyReason, setApiKeyReason] = useState<string | null>(null);
  const [apiKeyProvider, setApiKeyProvider] = useState<ProviderId>('gemini');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextToastId = useRef(1);

  const sessionQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<{ user: User | null }>('/api/auth/me'),
    staleTime: 30_000,
  });

  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: () => apiFetch<AppConfig>('/api/config'),
    staleTime: Infinity,
  });

  const user = sessionQuery.data?.user ?? null;

  const apiKeysQuery = useQuery({
    queryKey: ['api-keys', user?.id],
    queryFn: () => apiFetch<{ keys: ApiKeysStatus }>('/api/account/api-keys'),
    enabled: Boolean(user),
    staleTime: 15_000,
  });

  const refreshApiKeys = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['api-keys'] }),
    [queryClient],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextToastId.current++;
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast],
  );

  const openAuth = useCallback((reason?: string) => {
    setAuthReason(reason ?? null);
    setAuthOpen(true);
  }, []);

  const closeAuth = useCallback(() => {
    setAuthOpen(false);
    setAuthReason(null);
  }, []);

  const openApiKey = useCallback(
    (reason?: string, provider: ProviderId = 'gemini') => {
      if (!user) {
        setAuthReason('Sign in to connect your API key.');
        setAuthOpen(true);
        return;
      }
      setApiKeyProvider(provider);
      setApiKeyReason(reason ?? null);
      setApiKeyOpen(true);
    },
    [user],
  );

  const closeApiKey = useCallback(() => {
    setApiKeyOpen(false);
    setApiKeyReason(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      userLoading: sessionQuery.isLoading,
      config: configQuery.data,
      configLoading: configQuery.isLoading,
      apiKeys: apiKeysQuery.data?.keys ?? EMPTY_API_KEYS,
      apiKeysLoading: apiKeysQuery.isLoading,
      refreshApiKeys,
      authOpen,
      authReason,
      openAuth,
      closeAuth,
      apiKeyOpen,
      apiKeyReason,
      apiKeyProvider,
      openApiKey,
      closeApiKey,
      toast,
    }),
    [
      user,
      sessionQuery.isLoading,
      configQuery.data,
      configQuery.isLoading,
      apiKeysQuery.data,
      apiKeysQuery.isLoading,
      refreshApiKeys,
      authOpen,
      authReason,
      openAuth,
      closeAuth,
      apiKeyOpen,
      apiKeyReason,
      apiKeyProvider,
      openApiKey,
      closeApiKey,
      toast,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6">
        {toasts.map((item) => {
          const Icon = item.tone === 'success' ? CheckCircle2 : item.tone === 'error' ? AlertCircle : Info;
          return (
            <div
              key={item.id}
              role="status"
              className={`toast-in glass-strong pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm shadow-2xl ${
                item.tone === 'error'
                  ? 'border-danger/30 text-rose-100'
                  : item.tone === 'success'
                    ? 'border-success/30 text-emerald-50'
                    : 'text-cream'
              }`}
            >
              <Icon
                size={17}
                className={`mt-0.5 shrink-0 ${
                  item.tone === 'success' ? 'text-success' : item.tone === 'error' ? 'text-danger' : 'text-accent'
                }`}
              />
              <span className="leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="ring-focus ml-1 rounded p-0.5 text-muted transition hover:text-cream"
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
