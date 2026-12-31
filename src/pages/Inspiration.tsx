import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Compass, Search, Sparkles, X } from 'lucide-react';
import { INSPIRATION, INSPIRATION_CATEGORIES } from '../data/catalog';
import { HoverVideo } from '../components/HoverVideo';
import { Button } from '../components/ui';

export function InspirationPage() {
  const navigate = useNavigate();
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INSPIRATION.filter((item) => {
      const matchesCategory = category === 'All' || item.category === category;
      const matchesQuery =
        !q || item.title.toLowerCase().includes(q) || item.prompt.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [category, query]);

  const usePrompt = (item: (typeof INSPIRATION)[number]) => {
    const params = new URLSearchParams();
    params.set('prompt', item.prompt);
    params.set('aspect', item.aspect);
    params.set('duration', '5');
    params.set('resolution', '720p');
    navigate(`/generate?${params.toString()}`);
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="relative overflow-hidden rounded-[28px] border border-white/[0.07] bg-gradient-to-br from-[#1b1436] via-[#12111d] to-[#0e0e17] px-5 py-9 sm:px-8 sm:py-11">
        <div className="orb right-[5%] top-[-60%] h-[340px] w-[340px] bg-accent/20" />
        <div className="orb bottom-[-70%] left-[20%] h-[300px] w-[300px] bg-pink/10" />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#b8a6ff]">
            <Compass size={14} /> Inspiration gallery
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-cream sm:text-[44px] sm:leading-[1.05]">
            Real prompts, <span className="text-gradient">ready to remix.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-[15px]">
            Sample clips that any of the three video tracks can help you create. Hover any clip for a preview, then use its
            prompt to jump into the studio with the idea pre-filled.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-faint">
            <span>{INSPIRATION.length} sample prompts</span>
            <span className="h-1 w-1 rounded-full bg-faint/50" />
            <span>{INSPIRATION_CATEGORIES.length - 1} categories</span>
            <span className="h-1 w-1 rounded-full bg-faint/50" />
            <span>Hover to preview · click to remix</span>
          </div>
        </div>
      </div>

      <div className="mt-7 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {INSPIRATION_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={`ring-focus shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                category === item
                  ? 'border-accent/35 bg-accent/15 text-cream'
                  : 'border-white/[0.08] bg-white/[0.03] text-muted hover:border-white/15 hover:text-cream'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-[260px]">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search prompts…"
            aria-label="Search prompts"
            className="field h-10 pl-9 pr-9 text-sm"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ring-focus absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint transition hover:bg-white/[0.06] hover:text-cream"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card mt-8 flex flex-col items-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] text-faint">
            <Search size={20} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-cream">No prompts found</h2>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">
            Try a different category or search term — or start with a blank prompt in the studio.
          </p>
          <Button
            variant="secondary"
            className="mt-5"
            onClick={() => {
              setQuery('');
              setCategory('All');
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => usePrompt(item)}
              className="ring-focus group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-panel-2 text-left transition duration-300 hover:-translate-y-0.5 hover:border-accent/35 hover:shadow-[0_24px_60px_-30px_rgba(155,123,255,0.5)]"
            >
              <div className="aspect-video w-full">
                <HoverVideo src={item.video} poster={item.poster} alt={item.title} />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-black/10" />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3.5">
                <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[10px] font-semibold text-white/90 backdrop-blur-md">
                  {item.category}
                </span>
                <span className="inline-flex translate-y-0 items-center gap-1 rounded-full border border-white/15 bg-black/50 px-2.5 py-1.5 text-[11px] font-semibold text-white opacity-100 backdrop-blur-md transition duration-200 group-hover:bg-accent sm:translate-y-[-4px] sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100">
                  Use prompt <ArrowUpRight size={12} />
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-4">
                <p className="text-[15px] font-bold text-white">{item.title}</p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/65">{item.prompt}</p>
                <div className="mt-2.5 flex items-center gap-2 text-[10px] font-semibold text-white/50">
                  <span>{item.aspect}</span>
                  <span className="h-1 w-1 rounded-full bg-white/30" />
                  <span>5s · 720p</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="mt-12 flex flex-col items-center justify-between gap-5 rounded-[24px] border border-white/[0.07] bg-gradient-to-r from-[#1a1430] to-[#11111b] px-6 py-7 sm:flex-row sm:px-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Sparkles size={19} />
          </div>
          <div>
            <h2 className="text-[15px] font-bold text-cream">Have a better idea?</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Write your own scene from scratch, or upload a photo as the first frame.
            </p>
          </div>
        </div>
        <Button onClick={() => navigate('/generate')} className="w-full sm:w-auto">
          <Sparkles size={16} /> Open the studio
        </Button>
      </div>
    </div>
  );
}
