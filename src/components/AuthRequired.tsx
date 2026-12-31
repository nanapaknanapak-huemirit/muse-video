import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../lib/app-context';
import { Button, Spinner } from './ui';

export function PageLoading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[52vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <Spinner size={24} />
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}

export function AuthRequired({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { user, userLoading, openAuth } = useApp();

  if (userLoading) return <PageLoading label="Checking your session…" />;

  if (!user) {
    return (
      <div className="mx-auto flex min-h-[62vh] max-w-[640px] flex-col items-center justify-center px-4 py-14 text-center sm:px-6">
        <div className="glass-strong relative w-full overflow-hidden rounded-[28px] px-6 py-10 sm:px-10">
          <div className="orb left-1/2 top-[-45%] h-[280px] w-[280px] -translate-x-1/2 bg-accent/25" />
          <div className="relative">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/15 text-[#d6c9ff]">
              <Sparkles size={24} />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-cream sm:text-[30px]">{title}</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">{description}</p>
            <Button size="lg" className="mt-6" onClick={() => openAuth(description)}>
              <LogIn size={17} /> Sign in to continue
            </Button>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-faint">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-success" /> Free account
              </span>
              <span>No card required</span>
              <span>Bring your own Zhipu, CLōD or Gemini key</span>
            </div>
            <p className="mt-7 border-t border-white/[0.07] pt-5 text-xs text-faint">
              Just looking around?{' '}
              <Link to="/inspiration" className="ring-focus rounded font-semibold text-[#cbbdff] hover:text-white">
                Browse the inspiration gallery
              </Link>{' '}
              without an account.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
