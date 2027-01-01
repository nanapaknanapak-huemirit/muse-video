import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { LoaderCircle, X } from 'lucide-react';
import { assetUrl } from '../lib/asset';

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', full = false): string {
  return clsx(
    'ring-focus inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-45',
    size === 'sm' && 'h-9 px-3.5 text-[13px]',
    size === 'md' && 'h-10 px-4 text-sm',
    size === 'lg' && 'h-12 px-5 text-[15px]',
    variant === 'primary' &&
      'bg-gradient-to-r from-[#8b6cff] to-[#c084fc] text-white shadow-[0_10px_30px_-10px_rgba(139,108,255,0.8)] hover:brightness-110 active:brightness-95',
    variant === 'secondary' &&
      'border border-white/10 bg-white/[0.04] text-cream hover:border-white/20 hover:bg-white/[0.08]',
    variant === 'soft' && 'bg-accent/15 text-[#d8ccff] hover:bg-accent/25',
    variant === 'ghost' && 'text-muted hover:bg-white/[0.06] hover:text-cream',
    variant === 'danger' && 'border border-danger/25 bg-danger/10 text-rose-200 hover:bg-danger/20',
    full && 'w-full',
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  loading?: boolean;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  full = false,
  loading = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(buttonClasses(variant, size, full), className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <LoaderCircle size={17} className="spin-slow" /> : null}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        'ring-focus inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-white/[0.07] hover:text-cream disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="ring-focus flex items-center gap-2.5 rounded-lg" aria-label="Muse Video home">
      <span className="relative block h-9 w-9 shrink-0 overflow-hidden rounded-[11px] shadow-[0_0_24px_-6px_rgba(155,123,255,0.65)] ring-1 ring-white/15">
        <img src={assetUrl('/logo-64.webp')} alt="" className="h-full w-full object-cover" />
      </span>
      {!compact ? (
        <span className="font-display text-[19px] font-bold tracking-tight text-cream">
          Muse <span className="text-gradient">Video</span>
        </span>
      ) : null}
    </Link>
  );
}

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={clsx('spin-slow text-accent', className)} />;
}

const modalSizes = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-3xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
  hideClose = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  size?: keyof typeof modalSizes;
  hideClose?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = window.setTimeout(() => panelRef.current?.focus(), 30);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Dialog'}
        tabIndex={-1}
        className={clsx(
          'glass-strong fade-up relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] outline-none sm:rounded-3xl sm:p-6',
          modalSizes[size],
        )}
      >
        {!hideClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="ring-focus absolute right-4 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-white/10 hover:text-cream"
          >
            <X size={17} />
          </button>
        ) : null}
        {title || description ? (
          <div className="mb-5 pr-8">
            {title ? <h2 className="font-display text-xl font-bold tracking-tight text-cream">{title}</h2> : null}
            {description ? <p className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p> : null}
          </div>
        ) : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Pill({
  children,
  className,
  tone = 'neutral',
}: {
  children: ReactNode;
  className?: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warn' | 'danger';
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide',
        tone === 'neutral' && 'border-white/10 bg-white/[0.04] text-muted',
        tone === 'accent' && 'border-accent/25 bg-accent/10 text-[#d4c6ff]',
        tone === 'success' && 'border-success/25 bg-success/10 text-emerald-300',
        tone === 'warn' && 'border-amber-400/25 bg-amber-400/10 text-amber-200',
        tone === 'danger' && 'border-danger/25 bg-danger/10 text-rose-300',
        className,
      )}
    >
      {children}
    </span>
  );
}
