import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import {
  Clapperboard,
  Compass,
  ExternalLink,
  Gift,
  History,
  Home,
  KeyRound,
  LogIn,
  Menu,
  Settings,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { PROVIDERS, providerBadge } from '../data/catalog';
import { useApp } from '../lib/app-context';
import { initials } from '../lib/format';
import { Button, Logo } from './ui';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Home',
  '/generate': 'Create',
  '/history': 'History',
  '/inspiration': 'Inspiration',
  '/pricing': 'Free access',
  '/settings': 'Settings',
};

function pageTitle(pathname: string): string {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  if (pathname.startsWith('/generate')) return 'Create';
  return 'Muse Video';
}

function NavItem({
  to,
  icon: Icon,
  label,
  end = false,
  badge,
  onClick,
}: {
  to: string;
  icon: typeof Home;
  label: string;
  end?: boolean;
  badge?: string;
  onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        clsx(
          'ring-focus group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
          isActive
            ? 'bg-white/[0.08] text-cream shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]'
            : 'text-muted hover:bg-white/[0.04] hover:text-cream',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={18} className={isActive ? 'text-accent' : 'text-faint transition group-hover:text-muted'} />
          <span>{label}</span>
          {badge ? (
            <span className="ml-auto rounded-md border border-accent/20 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#d2c2ff]">
              {badge}
            </span>
          ) : null}
          {isActive && !badge ? (
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_8px_2px_rgba(155,123,255,0.6)]" />
          ) : null}
        </>
      )}
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, apiKeys, openAuth } = useApp();
  const connectedCount = PROVIDERS.filter((provider) => apiKeys[provider.id]?.connected).length;

  return (
    <>
      <div className="flex h-[72px] shrink-0 items-center justify-between px-5">
        <Logo />
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <nav className="space-y-1" aria-label="Main navigation">
          <NavItem to="/" icon={Home} label="Home" end onClick={onNavigate} />
          <NavItem to="/generate" icon={Sparkles} label="Create" onClick={onNavigate} />
          <NavItem to="/history" icon={History} label="History" onClick={onNavigate} />
          <NavItem to="/inspiration" icon={Compass} label="Inspiration" onClick={onNavigate} />
          <NavItem to="/pricing" icon={Gift} label="Free access" badge="Free" onClick={onNavigate} />
        </nav>

        <div className="mt-7 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-faint">Video tracks</div>
        <div className="mt-2 space-y-2">
          {PROVIDERS.map((provider) => (
            <div
              key={provider.id}
              className={clsx(
                'rounded-2xl border p-3',
                provider.free
                  ? 'border-success/20 bg-gradient-to-br from-success/[0.08] to-transparent'
                  : 'border-accent/20 bg-gradient-to-br from-accent/[0.10] to-transparent',
              )}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={clsx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    provider.free ? 'bg-success/10 text-emerald-300' : 'bg-accent/15 text-accent',
                  )}
                >
                  {provider.free ? <Gift size={16} /> : <Clapperboard size={16} />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-cream">{provider.modelName}</p>
                  <p className="text-[11px] text-muted">
                    {provider.company} · {providerBadge(provider)} · {provider.audio ? 'With sound' : 'Silent'}
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-success shadow-[0_0_8px_1px_rgba(52,211,153,0.55)]" />
                {provider.durations.length > 1
                  ? `${provider.durations[0]}–${provider.durations[provider.durations.length - 1]}s`
                  : `${provider.durations[0]}s`}{' '}
                · up to {provider.resolutions[provider.resolutions.length - 1]}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-7 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-faint">Workspace</div>
        <nav className="mt-2 space-y-1" aria-label="Workspace navigation">
          <NavItem to="/settings" icon={Settings} label="Settings" onClick={onNavigate} />
        </nav>

        <div className="mt-7 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-cream">
            <KeyRound size={14} className="text-accent" />
            Free · bring your own key
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
            No subscription or credits. Start free with your own Zhipu or CLōD key, or connect Gemini for longer clips
            and pay Google only for what you generate.
          </p>
          <Link
            to="/pricing"
            onClick={onNavigate}
            className="ring-focus mt-2.5 inline-flex rounded text-[11px] font-semibold text-[#cbbdff] transition hover:text-white"
          >
            How free access works →
          </Link>
        </div>
      </div>

      <div className="shrink-0 border-t border-white/[0.07] p-3">
        {user ? (
          <Link
            to="/settings"
            onClick={onNavigate}
            className="ring-focus flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.05]"
          >
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-cream">{user.name}</p>
              <p className="flex items-center gap-1.5 truncate text-[11px] text-faint">
                <span
                  className={clsx(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    connectedCount > 0 ? 'bg-success' : 'bg-amber-400',
                  )}
                />
                {connectedCount > 0
                  ? `${connectedCount} ${connectedCount === 1 ? 'API key' : 'API keys'} connected`
                  : 'Add an API key'}
              </p>
            </div>
            <Settings size={15} className="shrink-0 text-faint" />
          </Link>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.06] to-transparent p-3.5">
            <p className="text-sm font-semibold text-cream">Save your creations</p>
            <p className="mt-1 text-[11px] leading-relaxed text-faint">
              Sign in to generate clips, keep a private history and connect your Gemini, Zhipu or CLōD key.
            </p>
            <Button size="sm" full className="mt-3" onClick={() => openAuth('Sign in to start creating.')}>
              <LogIn size={15} /> Sign in
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function UserAvatar({
  name,
  avatarUrl,
  size = 32,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#7c5cff] to-[#f472b6] text-[11px] font-bold text-white ring-1 ring-white/15"
      style={{ width: size, height: size }}
    >
      {avatarUrl ? <img src={avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(name || 'M')}
    </span>
  );
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-white/[0.06] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1240px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <Logo />
          <p className="max-w-md text-xs leading-relaxed text-faint">
            Free AI video studio with three BYOK tracks: Zhipu CogVideoX-Flash, CLōD LTX 2.5 (3 free videos/day) and
            Gemini Omni Flash (paid, native audio). No subscription, no credits, no watermark.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
          <Link to="/" className="ring-focus rounded transition hover:text-cream">Home</Link>
          <Link to="/generate" className="ring-focus rounded transition hover:text-cream">Create</Link>
          <Link to="/inspiration" className="ring-focus rounded transition hover:text-cream">Inspiration</Link>
          <Link to="/pricing" className="ring-focus rounded transition hover:text-cream">Free access</Link>
          <Link to="/settings" className="ring-focus rounded transition hover:text-cream">Settings</Link>
          <a
            href="https://github.com/nanapaknanapak-huemirit/muse-video"
            target="_blank"
            rel="noreferrer"
            className="ring-focus inline-flex items-center gap-1.5 rounded transition hover:text-cream"
          >
            <ExternalLink size={13} /> GitHub
          </a>
        </div>
      </div>
      <div className="mx-auto mt-6 flex max-w-[1240px] flex-col gap-1 border-t border-white/[0.05] pt-5 text-[11px] text-faint sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} Muse Video. A free BYOK studio.</span>
        <span>AI-generated video can make mistakes. Check important details before sharing.</span>
      </div>
    </footer>
  );
}

export function AppShell() {
  const { user, apiKeys, apiKeysLoading, openAuth, openApiKey } = useApp();
  const connectedProviders = PROVIDERS.filter((provider) => apiKeys[provider.id]?.connected);
  const connectedCount = connectedProviders.length;
  const keyButtonLabel = apiKeysLoading
    ? 'Checking keys…'
    : connectedCount === 1
      ? `${connectedProviders[0].keyLabel} key linked`
      : connectedCount > 1
        ? `${connectedCount} keys linked`
        : 'Add API key';
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  const title = pageTitle(location.pathname);

  return (
    <div className="min-h-screen bg-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-white/[0.07] bg-ink-2 md:flex">
        <SidebarContent />
      </aside>

      <div className="flex min-h-screen flex-col md:pl-[264px]">
        {/* Promo strip */}
        <div className="relative z-20 flex min-h-[34px] items-center justify-center gap-2 bg-gradient-to-r from-[#231541] via-[#4d2585] to-[#231541] px-3 py-2 text-center text-[11px] font-medium text-[#e9e2ff] sm:text-xs">
          <Sparkles size={13} className="hidden shrink-0 text-[#d7c8ff] sm:block" />
          <span>
            <span className="font-bold text-white">Free to use</span> · Start free with Zhipu or CLōD, or connect
            Gemini for longer clips with sound. No subscription, no credits.
          </span>
          <Link
            to="/pricing"
            className="ring-focus ml-1 shrink-0 rounded font-semibold text-white underline decoration-white/40 underline-offset-2 transition hover:decoration-white"
          >
            See how
          </Link>
        </div>

        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink/80 backdrop-blur-xl">
          <div className="flex h-[62px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="ring-focus inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-white/[0.06] hover:text-cream md:hidden"
                aria-label="Open navigation"
              >
                <Menu size={20} />
              </button>
              <div className="md:hidden">
                <Logo compact />
              </div>
              <div className="hidden items-center gap-2 text-sm md:flex">
                <span className="text-faint">Muse Video</span>
                <span className="text-faint/50">/</span>
                <span className="font-semibold text-cream">{title}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => openApiKey()}
                    className={clsx(
                      'ring-focus hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:inline-flex',
                      apiKeysLoading
                        ? 'border-white/10 bg-white/[0.04] text-muted'
                        : connectedCount > 0
                          ? 'border-success/20 bg-success/[0.07] text-emerald-200 hover:bg-success/[0.12]'
                          : 'border-amber-400/25 bg-amber-400/[0.08] text-amber-200 hover:bg-amber-400/[0.14]',
                    )}
                  >
                    <span
                      className={clsx(
                        'h-1.5 w-1.5 rounded-full',
                        apiKeysLoading
                          ? 'bg-muted'
                          : connectedCount > 0
                            ? 'bg-success shadow-[0_0_7px_1px_rgba(52,211,153,0.55)]'
                            : 'bg-amber-400',
                      )}
                    />
                    {keyButtonLabel}
                  </button>
                  <Link
                    to="/settings"
                    className="ring-focus inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-1 transition hover:bg-white/[0.08] sm:pr-3"
                    aria-label="Open account settings"
                  >
                    <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size={30} />
                    <span className="hidden max-w-[110px] truncate text-xs font-semibold text-cream sm:inline">
                      {user.name.split(' ')[0]}
                    </span>
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => openAuth('Sign in to start creating.')}
                    className="ring-focus hidden h-9 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted transition hover:bg-white/[0.06] hover:text-cream sm:inline-flex"
                  >
                    Sign in
                  </button>
                  <Button size="sm" onClick={() => openAuth('Sign in to start creating.')}>
                    <Sparkles size={15} /> Start creating
                  </Button>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 pb-20 md:pb-0">
          <Outlet />
        </div>
        <Footer />
      </div>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-[70] md:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fade-up absolute inset-y-0 left-0 flex w-[290px] max-w-[86vw] flex-col border-r border-white/10 bg-ink-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="ring-focus absolute right-3 top-[22px] z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-white/10 hover:text-cream"
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      {/* Mobile bottom navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-ink-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
          {[
            { to: '/', label: 'Home', icon: Home, end: true },
            { to: '/generate', label: 'Create', icon: Sparkles },
            { to: '/history', label: 'History', icon: History },
          ].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'ring-focus flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition',
                  isActive ? 'text-cream' : 'text-faint hover:text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon size={19} className={isActive ? 'text-accent' : ''} />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
          {user ? (
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                clsx(
                  'ring-focus flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold transition',
                  isActive ? 'text-cream' : 'text-faint hover:text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <User size={19} className={isActive ? 'text-accent' : ''} />
                  Account
                </>
              )}
            </NavLink>
          ) : (
            <button
              type="button"
              onClick={() => openAuth('Sign in to start creating.')}
              className="ring-focus flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-[10px] font-semibold text-faint transition hover:text-muted"
            >
              <User size={19} />
              Account
            </button>
          )}
        </div>
      </nav>
    </div>
  );
}
