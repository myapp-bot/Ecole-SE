import { useEffect, useState, type RefObject } from 'react';
import { Repeat, X } from 'lucide-react';

interface AbLoopBarProps {
  mediaRef: RefObject<HTMLMediaElement | null>;
  srcKey?: string | null;
  compact?: boolean;
}

function fmtTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '--:--';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AbLoopBar({ mediaRef, srcKey, compact = false }: AbLoopBarProps) {
  const [pointA, setPointA] = useState<number | null>(null);
  const [pointB, setPointB] = useState<number | null>(null);
  const [enabled, setEnabled] = useState(false);

  // Reset loop markers when the media source changes
  useEffect(() => {
    setPointA(null);
    setPointB(null);
    setEnabled(false);
  }, [srcKey]);

  // Enforce A -> B jump on timeupdate
  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !enabled || pointA === null || pointB === null || pointB <= pointA + 0.3) {
      return;
    }

    const onTimeUpdate = () => {
      if (el.currentTime >= pointB || el.currentTime < pointA - 0.5) {
        el.currentTime = pointA;
        if (el.paused) {
          el.play().catch(() => {});
        }
      }
    };

    const onEnded = () => {
      el.currentTime = pointA;
      el.play().catch(() => {});
    };

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('ended', onEnded);
    };
  }, [mediaRef, enabled, pointA, pointB]);

  const handleSetA = () => {
    const el = mediaRef.current;
    if (!el) return;
    const t = el.currentTime || 0;
    setPointA(t);
    if (pointB !== null && pointB <= t + 0.3) {
      setPointB(null);
      setEnabled(false);
    }
  };

  const handleSetB = () => {
    const el = mediaRef.current;
    if (!el) return;
    const t = el.currentTime || 0;
    const baseA = pointA ?? 0;
    if (t <= baseA + 0.3) return;
    if (pointA === null) setPointA(0);
    setPointB(t);
    setEnabled(true);
    el.currentTime = baseA;
    if (el.paused) {
      el.play().catch(() => {});
    }
  };

  const handleToggle = () => {
    if (pointA === null || pointB === null || pointB <= pointA + 0.3) return;
    setEnabled((prev) => {
      const next = !prev;
      const el = mediaRef.current;
      if (next && el) {
        if (el.currentTime < pointA || el.currentTime >= pointB) {
          el.currentTime = pointA;
        }
        if (el.paused) el.play().catch(() => {});
      }
      return next;
    });
  };

  const handleClear = () => {
    setPointA(null);
    setPointB(null);
    setEnabled(false);
  };

  const hasRange = pointA !== null && pointB !== null && pointB > pointA + 0.3;

  return (
    <div
      className={`flex min-w-0 flex-wrap items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)]/80 ${
        compact ? 'px-2 py-1.5 text-[10px]' : 'px-2.5 py-2 text-[11px]'
      }`}
    >
      <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--app-ink-muted)]">
        <Repeat className={`h-3 w-3 ${enabled ? 'text-[var(--app-accent)]' : ''}`} />
        Boucle A–B
      </span>

      <button
        type="button"
        onClick={handleSetA}
        className={`cursor-pointer rounded-md border px-2 py-0.5 font-medium tabular-nums transition ${
          pointA !== null
            ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-accent)]'
        }`}
      >
        A {pointA !== null ? fmtTime(pointA) : ''}
      </button>

      <button
        type="button"
        onClick={handleSetB}
        className={`cursor-pointer rounded-md border px-2 py-0.5 font-medium tabular-nums transition ${
          pointB !== null
            ? 'border-[var(--app-gold)] bg-[var(--app-gold)]/15 text-[var(--app-gold)]'
            : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-gold)]'
        }`}
      >
        B {pointB !== null ? fmtTime(pointB) : ''}
      </button>

      {hasRange && (
        <button
          type="button"
          onClick={handleToggle}
          className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition ${
            enabled
              ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
              : 'border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
          }`}
        >
          {enabled ? 'ON' : 'OFF'}
        </button>
      )}

      {(pointA !== null || pointB !== null) && (
        <button
          type="button"
          onClick={handleClear}
          title="Effacer la boucle A–B"
          aria-label="Effacer la boucle A–B"
          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[var(--app-ink-muted)] hover:bg-[var(--app-surface)] hover:text-rose-600"
        >
          <X className="h-3 w-3" />
        </button>
      )}

      {hasRange && (
        <span className="ml-auto font-mono text-[10px] tabular-nums text-[var(--app-ink-muted)]">
          {fmtTime(pointA)} → {fmtTime(pointB)}
        </span>
      )}
    </div>
  );
}
