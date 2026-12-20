import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  RotateCcw,
  StickyNote,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import { MarkdownText } from '../components/MarkdownText';
import { formatDuration } from '../lib/constants';
import type { Sermon } from '../lib/types';

type PulpitTheme = 'alabaster' | 'sepia' | 'amber-night';
type PulpitWidth = 'narrow' | 'medium' | 'wide';

interface PulpitSection {
  id: string;
  label: string;
  content: string;
}

interface PulpitModeProps {
  sermon: Sermon;
  onClose: () => void;
}

function buildSections(sermon: Sermon): PulpitSection[] {
  const sections: PulpitSection[] = [];
  if (sermon.scriptureText || sermon.scriptureRef) {
    sections.push({
      id: 'scripture',
      label: 'Passage',
      content: [
        sermon.scriptureRef ? `### ${sermon.scriptureRef}` : '',
        sermon.scriptureText ? `> ${sermon.scriptureText.replace(/\n/g, '\n> ')}` : '',
        sermon.centralIdea ? `\n**Idée centrale :** ${sermon.centralIdea}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    });
  }
  if (sermon.introduction?.trim()) {
    sections.push({ id: 'intro', label: 'Introduction', content: sermon.introduction });
  }
  if (sermon.development?.trim()) {
    const parts = sermon.development.split(/(?=^##\s+)/gm).filter((p) => p.trim());
    if (parts.length > 1) {
      parts.forEach((p, idx) => {
        const headingMatch = p.match(/^##\s+(.+)$/m);
        const label = headingMatch ? headingMatch[1].trim().slice(0, 26) : `Point ${idx + 1}`;
        sections.push({ id: `dev-${idx}`, label, content: p.trim() });
      });
    } else {
      sections.push({ id: 'dev', label: 'Développement', content: sermon.development });
    }
  }
  if (sermon.illustrations?.trim()) {
    sections.push({
      id: 'illustrations',
      label: 'Illustrations',
      content: sermon.illustrations,
    });
  }
  if (sermon.applications?.trim()) {
    sections.push({
      id: 'applications',
      label: 'Applications',
      content: sermon.applications,
    });
  }
  if (sermon.conclusion?.trim()) {
    sections.push({ id: 'conclusion', label: 'Conclusion', content: sermon.conclusion });
  }
  if (sections.length === 0) {
    sections.push({
      id: 'empty',
      label: 'Notes',
      content: sermon.centralIdea || 'Aucune section rédigée pour le moment.',
    });
  }
  return sections;
}

const THEME_CLASSES: Record<PulpitTheme, { bg: string; panel: string; text: string; muted: string; border: string; accent: string }> = {
  alabaster: {
    bg: 'bg-[#FBF9F5]',
    panel: 'bg-white',
    text: 'text-[#1C1917]',
    muted: 'text-[#6B655D]',
    border: 'border-[#E4DFD6]',
    accent: 'text-[#1E3A5F]',
  },
  sepia: {
    bg: 'bg-[#F4ECD8]',
    panel: 'bg-[#FBF5E6]',
    text: 'text-[#2E251A]',
    muted: 'text-[#6F5F4B]',
    border: 'border-[#DFD2B6]',
    accent: 'text-[#734F1F]',
  },
  'amber-night': {
    bg: 'bg-[#0C0B0A]',
    panel: 'bg-[#171512]',
    text: 'text-[#F6DFB6]',
    muted: 'text-[#B29A70]',
    border: 'border-[#2E2920]',
    accent: 'text-[#E3B465]',
  },
};

const WIDTH_CLASSES: Record<PulpitWidth, string> = {
  narrow: 'max-w-2xl',
  medium: 'max-w-4xl',
  wide: 'max-w-6xl',
};

export function PulpitMode({ sermon, onClose }: PulpitModeProps) {
  const sections = useMemo(() => buildSections(sermon), [sermon]);
  const [sectionIdx, setSectionIdx] = useState(0);
  const [theme, setTheme] = useState<PulpitTheme>('amber-night');
  const [fontSize, setFontSize] = useState(26);
  const [lineHeight, setLineHeight] = useState(1.7);
  const [width, setWidth] = useState<PulpitWidth>('medium');

  const [showControls, setShowControls] = useState(false);
  const [showScripture, setShowScripture] = useState(false);
  const [showCues, setShowCues] = useState(false);

  // Timer
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [wakeLocked, setWakeLocked] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const targetSec = Math.max(60, (sermon.targetMinutes || 30) * 60);
  const remainingSec = targetSec - elapsedSec;
  const ratio = elapsedSec / targetSec;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setSectionIdx((i) => Math.min(sections.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setSectionIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ' ') {
        e.preventDefault();
        setRunning((r) => !r);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sections.length, onClose]);

  // Cleanup Wake Lock on unmount
  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  const toggleWakeLock = async () => {
    if (wakeLocked && wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLocked(false);
      return;
    }
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        setWakeLocked(true);
      }
    } catch {
      setWakeLocked(false);
    }
  };

  const t = THEME_CLASSES[theme];
  const current = sections[sectionIdx] || sections[0];
  const timerColor =
    ratio >= 1
      ? 'text-rose-500'
      : ratio >= 0.8
        ? 'text-amber-500'
        : t.accent;

  return (
    <div className={`fixed inset-0 z-[100] flex flex-col ${t.bg} ${t.text} transition-colors`}>
      {/* Top bar */}
      <header className={`flex flex-wrap items-center justify-between gap-3 border-b ${t.border} ${t.panel} px-4 py-3 sm:px-6`}>
        <div className="min-w-0">
          <p className={`text-[11px] uppercase tracking-[0.18em] ${t.muted}`}>
            Mode Chaire · {sectionIdx + 1}/{sections.length}
          </p>
          <h2 className="truncate font-serif text-lg font-semibold">{sermon.title}</h2>
        </div>

        {/* Timer */}
        <div className="flex items-center gap-2">
          <div className={`rounded-lg border ${t.border} px-3 py-1.5 font-mono text-base font-semibold tabular-nums ${timerColor}`}>
            {formatDuration(elapsedSec)}
            <span className={`ml-2 text-xs font-normal ${t.muted}`}>
              {remainingSec >= 0 ? `(-${formatDuration(remainingSec)})` : `(+${formatDuration(Math.abs(remainingSec))})`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`rounded-lg border ${t.border} p-2 hover:opacity-80`}
            title="Démarrer / Pause (Espace)"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setElapsedSec(0);
            }}
            className={`rounded-lg border ${t.border} p-2 hover:opacity-80`}
            title="Réinitialiser le chronomètre"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5">
          {(sermon.scriptureText || sermon.scriptureRef) && (
            <button
              type="button"
              onClick={() => {
                setShowScripture((v) => !v);
                setShowCues(false);
                setShowControls(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-2.5 py-2 text-xs hover:opacity-80`}
              title="Passage biblique"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Texte</span>
            </button>
          )}
          {sermon.pulpitNotes?.trim() && (
            <button
              type="button"
              onClick={() => {
                setShowCues((v) => !v);
                setShowScripture(false);
                setShowControls(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-2.5 py-2 text-xs hover:opacity-80`}
              title="Repères privés"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Repères</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleWakeLock}
            className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-2.5 py-2 text-xs hover:opacity-80 ${
              wakeLocked ? t.accent : ''
            }`}
            title="Maintenir l'écran allumé"
          >
            {wakeLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowControls((v) => !v);
              setShowScripture(false);
              setShowCues(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-2.5 py-2 text-xs hover:opacity-80`}
            title="Réglages d'affichage"
          >
            <Type className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`ml-1 inline-flex items-center gap-1 rounded-lg border ${t.border} px-3 py-2 text-xs font-medium hover:opacity-80`}
          >
            <X className="h-4 w-4" />
            Quitter
          </button>
        </div>
      </header>

      {/* Progress line */}
      <div className="h-1 w-full bg-black/10">
        <div
          className={`h-full transition-all duration-500 ${
            ratio >= 1 ? 'bg-rose-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-[#8B6D3B]'
          }`}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>

      {/* Collapsible popover bar */}
      {showControls && (
        <div className={`flex flex-wrap items-center justify-center gap-6 border-b ${t.border} ${t.panel} px-6 py-3 text-xs`}>
          <div className="flex items-center gap-2">
            <span className={t.muted}>Thème :</span>
            {[
              { id: 'alabaster' as const, label: 'Albâtre' },
              { id: 'sepia' as const, label: 'Sépia' },
              { id: 'amber-night' as const, label: 'Nuit Ambre' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`rounded-md border px-2.5 py-1 ${
                  theme === opt.id ? `${t.accent} border-current font-semibold` : t.border
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <span className={t.muted}>Taille ({fontSize}px)</span>
            <input
              type="range"
              min={18}
              max={42}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-2">
            <span className={t.muted}>Interligne ({lineHeight.toFixed(1)})</span>
            <input
              type="range"
              min={1.4}
              max={2.1}
              step={0.1}
              value={lineHeight}
              onChange={(e) => setLineHeight(Number(e.target.value))}
            />
          </label>
          <div className="flex items-center gap-1.5">
            <span className={t.muted}>Largeur :</span>
            {(['narrow', 'medium', 'wide'] as PulpitWidth[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWidth(w)}
                className={`rounded border px-2 py-0.5 ${
                  width === w ? `${t.accent} border-current` : t.border
                }`}
              >
                {w === 'narrow' ? 'Étroite' : w === 'medium' ? 'Moyenne' : 'Large'}
              </button>
            ))}
          </div>
        </div>
      )}

      {showScripture && (
        <div className={`border-b ${t.border} ${t.panel} px-6 py-4`}>
          <div className="mx-auto max-w-4xl">
            <p className={`text-xs font-semibold uppercase tracking-widest ${t.accent}`}>
              {sermon.scriptureRef || 'Passage principal'}
            </p>
            <p
              className="mt-2 whitespace-pre-wrap text-base leading-relaxed"
              style={{ fontFamily: 'Lora, Georgia, serif' }}
            >
              {sermon.scriptureText || 'Aucun texte copié.'}
            </p>
          </div>
        </div>
      )}

      {showCues && (
        <div className={`border-b ${t.border} ${t.panel} px-6 py-4`}>
          <div className="mx-auto max-w-4xl">
            <p className={`text-xs font-semibold uppercase tracking-widest ${t.accent}`}>
              Repères privés de chaire
            </p>
            <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">{sermon.pulpitNotes}</p>
          </div>
        </div>
      )}

      {/* Main readable area */}
      <main className="flex-1 overflow-y-auto px-6 py-8 sm:px-10 sm:py-12">
        <div className={`mx-auto ${WIDTH_CLASSES[width]}`}>
          <p className={`mb-4 font-sans text-xs uppercase tracking-[0.2em] ${t.accent}`}>
            {current.label}
          </p>
          <div
            style={{
              fontFamily: 'Lora, Georgia, serif',
              fontSize: `${fontSize}px`,
              lineHeight,
            }}
          >
            <MarkdownText
              text={current.content}
              className="!text-inherit !text-[length:inherit] !leading-[inherit]"
            />
          </div>
        </div>
      </main>

      {/* Bottom section navigator */}
      <footer className={`flex flex-wrap items-center justify-between gap-3 border-t ${t.border} ${t.panel} px-4 py-3 sm:px-6`}>
        <button
          type="button"
          onClick={() => setSectionIdx((i) => Math.max(0, i - 1))}
          disabled={sectionIdx === 0}
          className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-4 py-2 text-sm font-medium disabled:opacity-35`}
        >
          <ChevronLeft className="h-4 w-4" />
          Précédent
        </button>

        <div className="flex max-w-full gap-1.5 overflow-x-auto py-0.5">
          {sections.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSectionIdx(idx)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs transition ${
                idx === sectionIdx
                  ? `${t.accent} border-current font-semibold`
                  : `${t.border} ${t.muted}`
              }`}
            >
              {idx + 1}. {s.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSectionIdx((i) => Math.min(sections.length - 1, i + 1))}
          disabled={sectionIdx === sections.length - 1}
          className={`inline-flex items-center gap-1.5 rounded-lg border ${t.border} px-4 py-2 text-sm font-medium disabled:opacity-35`}
        >
          Suivant
          <ChevronRight className="h-4 w-4" />
        </button>
      </footer>
    </div>
  );
}
