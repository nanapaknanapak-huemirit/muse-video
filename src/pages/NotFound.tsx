import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { buttonClasses } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[62vh] max-w-[640px] flex-col items-center justify-center px-4 py-14 text-center sm:px-6">
      <div className="glass-strong relative w-full overflow-hidden rounded-[28px] px-6 py-11 sm:px-10">
        <div className="orb left-1/2 top-[-50%] h-[280px] w-[280px] -translate-x-1/2 bg-accent/25" />
        <div className="relative">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/25 bg-accent/15 text-[#d6c9ff]">
            <Compass size={24} />
          </div>
          <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#b8a6ff]">404 · Scene not found</p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-cream sm:text-[30px]">
            This frame doesn’t exist
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            The page you’re looking for may have been moved or deleted. Head back to the studio or browse the inspiration
            gallery for your next idea.
          </p>
          <div className="mt-6 flex flex-col-reverse items-center justify-center gap-2.5 sm:flex-row">
            <Link to="/" className={buttonClasses('secondary', 'md')}>
              <ArrowLeft size={15} /> Back home
            </Link>
            <Link to="/generate" className={buttonClasses('primary', 'md')}>
              Open the studio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
