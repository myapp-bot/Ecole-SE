import { useEffect, useState } from 'react';
import { ChevronRight, Pause, Play, Settings2, Sparkles } from 'lucide-react';
import { useMotivationBannerPrefs } from '../lib/motivationVerses';

interface MotivationVerseBannerProps {
  onConfigure?: () => void;
}

export function MotivationVerseBanner({ onConfigure }: MotivationVerseBannerProps) {
  const [prefs] = useMotivationBannerPrefs();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = prefs.verses.length;
  const safeIdx = count > 0 ? index % count : 0;
  const current = prefs.verses[safeIdx];

  useEffect(() => {
    if (!prefs.enabled || prefs.mode !== 'rotate' || paused || count <= 1) return;
    const t = window.setInterval(() => {
      setIndex((i) => (i + 1) % count);
    }, prefs.intervalSec * 1000);
    return () => window.clearInterval(t);
  }, [prefs.enabled, prefs.mode, prefs.intervalSec, paused, count]);

  if (!prefs.enabled || !current) return null;

  return (
    <div className="mb-4 flex w-full min-w-0 max-w-full items-center gap-2 overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />

      {prefs.mode === 'marquee' ? (
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div
            className="verse-marquee-track flex w-max items-center gap-8 whitespace-nowrap"
            style={{
              animationPlayState: paused ? 'paused' : 'running',
              animationDuration: `${Math.max(18, prefs.verses.length * prefs.intervalSec)}s`,
            }}
          >
            {[...prefs.verses, ...prefs.verses].map((v, i) => (
              <span key={`${v.id}-${i}`} className="inline-flex items-baseline gap-1.5">
                <span className="font-serif text-[13px] font-bold italic text-[var(--app-ink)]">
                  « {v.text} »
                </span>
                {v.reference && (
                  <span className="font-sans text-[11px] font-bold text-[var(--app-gold)]">
                    — {v.reference}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-[13px] font-bold italic text-[var(--app-ink)] sm:text-[13.5px]">
            « {current.text} »{' '}
            {current.reference && (
              <span className="font-sans text-[11px] font-bold not-italic text-[var(--app-gold)]">
                — {current.reference}
              </span>
            )}
          </p>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          title={paused ? 'Reprendre le défilement' : 'Mettre en pause'}
          aria-label={paused ? 'Reprendre' : 'Pause'}
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
        >
          {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
        </button>
        {prefs.mode === 'rotate' && count > 1 && (
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % count)}
            title="Verset suivant"
            aria-label="Verset suivant"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
        {onConfigure && (
          <button
            type="button"
            onClick={onConfigure}
            title="Personnaliser les versets défilants"
            aria-label="Personnaliser les versets"
            className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]"
          >
            <Settings2 className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
