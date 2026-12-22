import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignJustify,
  AlignLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  LayoutList,
  Layers,
  Lightbulb,
  ListChecks,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Sparkles,
  StickyNote,
  Target,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import { MarkdownText } from '../components/MarkdownText';
import { formatDuration } from '../lib/constants';
import type { Sermon, SermonPoint } from '../lib/types';

function parseStructuredPoints(raw?: string): SermonPoint[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type PulpitTheme = 'amber-night' | 'obsidian' | 'alabaster' | 'sepia';
type PulpitWidth = 'narrow' | 'medium' | 'wide';
type PulpitViewMode = 'steps' | 'outline' | 'teleprompter';
type PulpitFont = 'lora' | 'cormorant' | 'manrope';
type StepKind =
  | 'cover'
  | 'scripture'
  | 'idea'
  | 'intro'
  | 'point'
  | 'illustration'
  | 'application'
  | 'conclusion';

interface PulpitStep {
  id: string;
  kind: StepKind;
  badge: string;
  title: string;
  content: string;
  keyVerses: string[];
  estimatedMinutes: number;
  wordCount: number;
}

interface PulpitModeProps {
  sermon: Sermon;
  onClose: () => void;
}

const STEP_META: Record<StepKind, { label: string; icon: typeof BookOpen }> = {
  cover: { label: 'Ouverture', icon: Sparkles },
  scripture: { label: 'Passage clé', icon: BookOpen },
  idea: { label: 'Idée centrale', icon: Compass },
  intro: { label: 'Introduction', icon: Sparkles },
  point: { label: 'Point clé', icon: Target },
  illustration: { label: 'Illustration', icon: Lightbulb },
  application: { label: 'Application', icon: ListChecks },
  conclusion: { label: 'Conclusion & Appel', icon: Flag },
};

const FONT_CSS: Record<PulpitFont, { label: string; css: string }> = {
  lora: { label: 'Lora', css: "var(--font-reading, 'Lora', Georgia, serif)" },
  cormorant: { label: 'Cormorant', css: "var(--font-serif, 'Cormorant Garamond', Georgia, serif)" },
  manrope: { label: 'Manrope', css: "var(--font-sans, 'Manrope', system-ui, sans-serif)" },
};

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Extracts explicit Bible references and blockquote verses inside a section so
 * the preacher gets a dedicated "Versets clés" cue card on every step.
 */
function extractKeyVerses(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const add = (val: string) => {
    const clean = val.trim();
    if (clean.length < 4 || clean.length > 260) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      found.push(clean);
    }
  };

  // Blockquotes (> ...)
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('>')) {
      add(trimmed.replace(/^>\s?/, ''));
    }
  }

  // Quoted verses with inline references like « ... » (Jean 3:16)
  const quoteRegex = /«\s*([^»]{8,220})\s*»(?:\s*\(([^)]{3,40})\))?/g;
  let m: RegExpExecArray | null = quoteRegex.exec(text);
  while (m !== null) {
    add(m[2] ? `« ${m[1].trim()} » — ${m[2].trim()}` : `« ${m[1].trim()} »`);
    m = quoteRegex.exec(text);
  }

  // Standalone scripture references (French book names)
  const refRegex =
    /\b(?:[123]\s)?(?:Genèse|Exode|Lévitique|Nombres|Deutéronome|Josué|Juges|Ruth|Samuel|Rois|Chroniques|Esdras|Néhémie|Esther|Job|Psaumes?|Ps\.?|Proverbes|Pr\.?|Ecclésiaste|Cantique|Ésaïe|Esaïe|Jérémie|Lamentations|Ézéchiel|Daniel|Osée|Joël|Amos|Abdias|Jonas|Michée|Nahum|Habakuk|Sophonie|Aggée|Zacharie|Malachie|Matthieu|Mt\.?|Marc|Mc\.?|Luc|Lc\.?|Jean|Jn\.?|Actes|Ac\.?|Romains|Rm\.?|Corinthiens|Co\.?|Galates|Ga\.?|Éphésiens|Ep\.?|Philippiens|Ph\.?|Colossiens|Col\.?|Thessaloniciens|Th\.?|Timothée|Tm\.?|Tite|Tt\.?|Philémon|Hébreux|Hé\.?|Jacques|Jc\.?|Pierre|Pi\.?|Jude|Apocalypse|Ap\.?)\s+\d{1,3}[:.,]\s?\d{1,3}(?:[-–]\d{1,3})?/gi;
  let r: RegExpExecArray | null = refRegex.exec(text);
  while (r !== null) {
    const candidate = r[0].trim();
    const alreadyQuoted = found.some((f) => f.toLowerCase().includes(candidate.toLowerCase()));
    if (!alreadyQuoted) add(candidate);
    r = refRegex.exec(text);
  }

  return found.slice(0, 4);
}

function buildSteps(sermon: Sermon): PulpitStep[] {
  const raw: Omit<PulpitStep, 'estimatedMinutes'>[] = [];

  // 1. Cover slide
  raw.push({
    id: 'cover',
    kind: 'cover',
    badge: 'Ouverture',
    title: sermon.title || 'Prédication',
    content: sermon.centralIdea?.trim() || '',
    keyVerses: sermon.scriptureRef ? [sermon.scriptureRef] : [],
    wordCount: countWords(sermon.centralIdea || ''),
  });

  // 2. Scripture passage slide
  if (sermon.scriptureText?.trim() || sermon.scriptureRef?.trim()) {
    const content = sermon.scriptureText?.trim()
      ? `> ${sermon.scriptureText.trim().replace(/\n/g, '\n> ')}`
      : 'Lecture du passage biblique principal.';
    raw.push({
      id: 'scripture',
      kind: 'scripture',
      badge: 'Passage clé',
      title: sermon.scriptureRef || 'Écriture principale',
      content,
      keyVerses: [],
      wordCount: countWords(sermon.scriptureText || ''),
    });
  }

  // 3. Central idea slide if distinct from cover
  if (sermon.centralIdea?.trim() && sermon.centralIdea.trim().length > 30) {
    raw.push({
      id: 'idea',
      kind: 'idea',
      badge: 'Idée centrale',
      title: 'Le fil conducteur du message',
      content: sermon.centralIdea.trim(),
      keyVerses: extractKeyVerses(sermon.centralIdea),
      wordCount: countWords(sermon.centralIdea),
    });
  }

  // 4. Introduction
  if (sermon.introduction?.trim()) {
    raw.push({
      id: 'intro',
      kind: 'intro',
      badge: 'Introduction',
      title: 'Accroche & entrée en matière',
      content: sermon.introduction.trim(),
      keyVerses: extractKeyVerses(sermon.introduction),
      wordCount: countWords(sermon.introduction),
    });
  }

  // 4b. Structured points (with supporting verse + Bible/daily illustration)
  const structuredPts = parseStructuredPoints(sermon.structuredPoints);
  if (structuredPts.length > 0) {
    structuredPts.forEach((pt, idx) => {
      const illusLabel =
        pt.illustrationType === 'bible' ? 'Illustration biblique' : 'Illustration du quotidien';
      const contentParts = [
        pt.content?.trim() || '',
        pt.illustration?.trim() ? `\n\n> **${illusLabel}** — ${pt.illustration.trim()}` : '',
      ].filter(Boolean);
      const verses: string[] = [];
      if (pt.verseRef?.trim()) {
        verses.push(
          pt.verseText?.trim()
            ? `« ${pt.verseText.trim()} » — ${pt.verseRef.trim()}`
            : pt.verseRef.trim()
        );
      }
      for (const v of extractKeyVerses(contentParts.join('\n'))) {
        if (!verses.some((x) => x.toLowerCase().includes(v.toLowerCase()))) verses.push(v);
      }
      raw.push({
        id: `spoint-${pt.id || idx}`,
        kind: 'point',
        badge: `Point ${idx + 1}`,
        title: pt.title?.trim() || `Point ${idx + 1}`,
        content: contentParts.join('\n') || 'Point à développer.',
        keyVerses: verses.slice(0, 4),
        wordCount: countWords(contentParts.join(' ')),
      });
    });
  }

  // 5. Development points (auto-split on ## headings)
  if (sermon.development?.trim()) {
    const parts = sermon.development.split(/(?=^##\s+)/gm).filter((p) => p.trim());
    if (parts.length > 1) {
      parts.forEach((p, idx) => {
        const headingMatch = p.match(/^##\s+(.+)$/m);
        const title = headingMatch ? headingMatch[1].trim() : `Point ${idx + 1}`;
        const body = headingMatch ? p.replace(/^##\s+.+$/m, '').trim() : p.trim();
        raw.push({
          id: `point-${idx}`,
          kind: 'point',
          badge: `Point ${idx + 1}`,
          title,
          content: body || p.trim(),
          keyVerses: extractKeyVerses(p),
          wordCount: countWords(p),
        });
      });
    } else {
      raw.push({
        id: 'point-0',
        kind: 'point',
        badge: 'Développement',
        title: 'Développement du message',
        content: sermon.development.trim(),
        keyVerses: extractKeyVerses(sermon.development),
        wordCount: countWords(sermon.development),
      });
    }
  }

  // 6. Illustrations
  if (sermon.illustrations?.trim()) {
    raw.push({
      id: 'illustrations',
      kind: 'illustration',
      badge: 'Illustration',
      title: 'Exemples & images concrètes',
      content: sermon.illustrations.trim(),
      keyVerses: extractKeyVerses(sermon.illustrations),
      wordCount: countWords(sermon.illustrations),
    });
  }

  // 7. Applications
  if (sermon.applications?.trim()) {
    raw.push({
      id: 'applications',
      kind: 'application',
      badge: 'Applications',
      title: 'Mise en pratique concrète',
      content: sermon.applications.trim(),
      keyVerses: extractKeyVerses(sermon.applications),
      wordCount: countWords(sermon.applications),
    });
  }

  // 8. Conclusion & call
  if (sermon.conclusion?.trim()) {
    raw.push({
      id: 'conclusion',
      kind: 'conclusion',
      badge: 'Conclusion & Appel',
      title: 'Prière finale & envoi',
      content: sermon.conclusion.trim(),
      keyVerses: extractKeyVerses(sermon.conclusion),
      wordCount: countWords(sermon.conclusion),
    });
  }

  // Distribute targetMinutes proportionally based on word counts
  const targetMin = Math.max(5, sermon.targetMinutes || 30);
  const totalWords = Math.max(1, raw.reduce((sum, s) => sum + Math.max(18, s.wordCount), 0));

  return raw.map((s) => {
    const share = Math.max(18, s.wordCount) / totalWords;
    const est = s.kind === 'cover' ? 1 : Math.max(1, Math.round(share * targetMin));
    return { ...s, estimatedMinutes: est };
  });
}

const THEME_CLASSES: Record<
  PulpitTheme,
  {
    label: string;
    bg: string;
    panel: string;
    card: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    gold: string;
    accentBg: string;
  }
> = {
  'amber-night': {
    label: 'Nuit Ambre',
    bg: 'bg-[#0C0B0A]',
    panel: 'bg-[#141210]',
    card: 'bg-[#1A1714]',
    text: 'text-[#F5E4C3]',
    muted: 'text-[#B29A70]',
    border: 'border-[#2E2920]',
    accent: 'text-[#E3B465]',
    gold: 'text-[#D6A656]',
    accentBg: 'bg-[#E3B465]/15 border-[#E3B465]/40',
  },
  obsidian: {
    label: 'Obsidienne',
    bg: 'bg-[#060709]',
    panel: 'bg-[#0F1116]',
    card: 'bg-[#151820]',
    text: 'text-[#F2F4F8]',
    muted: 'text-[#8F96A3]',
    border: 'border-[#222731]',
    accent: 'text-[#8BB3E6]',
    gold: 'text-[#D5B57D]',
    accentBg: 'bg-[#8BB3E6]/15 border-[#8BB3E6]/40',
  },
  alabaster: {
    label: 'Albâtre',
    bg: 'bg-[#FBF9F5]',
    panel: 'bg-white',
    card: 'bg-[#F4F1EA]',
    text: 'text-[#1C1917]',
    muted: 'text-[#6B655D]',
    border: 'border-[#E4DFD6]',
    accent: 'text-[#1E3A5F]',
    gold: 'text-[#8B6D3B]',
    accentBg: 'bg-[#1E3A5F]/10 border-[#1E3A5F]/30',
  },
  sepia: {
    label: 'Sépia',
    bg: 'bg-[#F4ECD8]',
    panel: 'bg-[#FBF5E6]',
    card: 'bg-[#EDE1C6]',
    text: 'text-[#2E251A]',
    muted: 'text-[#6F5F4B]',
    border: 'border-[#DFD2B6]',
    accent: 'text-[#734F1F]',
    gold: 'text-[#8A5D24]',
    accentBg: 'bg-[#734F1F]/10 border-[#734F1F]/30',
  },
};

const WIDTH_CLASSES: Record<PulpitWidth, string> = {
  narrow: 'max-w-2xl',
  medium: 'max-w-4xl',
  wide: 'max-w-6xl',
};

export function PulpitMode({ sermon, onClose }: PulpitModeProps) {
  const steps = useMemo(() => buildSteps(sermon), [sermon]);
  const [viewMode, setViewMode] = useState<PulpitViewMode>('steps');
  const [stepIdx, setStepIdx] = useState(0);
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());

  // Appearance
  const [theme, setTheme] = useState<PulpitTheme>('amber-night');
  const [font, setFont] = useState<PulpitFont>('lora');
  const [fontSize, setFontSize] = useState(25);
  const [lineHeight, setLineHeight] = useState(1.7);
  const [width, setWidth] = useState<PulpitWidth>('medium');
  const [textAlign, setTextAlign] = useState<'left' | 'justify'>('left');

  // Drawers
  const [showRail, setShowRail] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showScripture, setShowScripture] = useState(false);
  const [showCues, setShowCues] = useState(false);

  // Teleprompter auto-scroll
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  // Timer & wake lock
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [wakeLocked, setWakeLocked] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const targetSec = Math.max(60, (sermon.targetMinutes || 30) * 60);
  const remainingSec = targetSec - elapsedSec;
  const ratio = elapsedSec / targetSec;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  // Teleprompter smooth scroll loop
  useEffect(() => {
    if (viewMode !== 'teleprompter' || !autoScroll) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (mainScrollRef.current) {
        mainScrollRef.current.scrollTop += dt * 36 * scrollSpeed;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [viewMode, autoScroll, scrollSpeed]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && viewMode === 'steps') {
        setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && viewMode === 'steps') {
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault();
        if (viewMode === 'teleprompter') {
          setAutoScroll((v) => !v);
        } else {
          setRunning((r) => !r);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steps.length, viewMode, onClose]);

  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  // Scroll back to top on step change
  useEffect(() => {
    if (viewMode === 'steps' && mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [stepIdx, viewMode]);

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

  const toggleCompleted = (id: string) => {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const goToStep = (idx: number) => {
    const safe = Math.max(0, Math.min(steps.length - 1, idx));
    setStepIdx(safe);
    setViewMode('steps');
    setShowRail(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (viewMode !== 'steps') return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (viewMode !== 'steps' || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 70) {
      if (delta < 0 && stepIdx < steps.length - 1) setStepIdx((i) => i + 1);
      if (delta > 0 && stepIdx > 0) setStepIdx((i) => i - 1);
    }
  };

  const t = THEME_CLASSES[theme];
  const current = steps[stepIdx] || steps[0];
  const nextStep = steps[stepIdx + 1] || null;
  const CurrentIcon = STEP_META[current.kind].icon;
  const timerColor =
    ratio >= 1 ? 'text-rose-500' : ratio >= 0.8 ? 'text-amber-500' : t.accent;

  return (
    <div className={`fixed inset-0 z-[100] flex flex-col ${t.bg} ${t.text} transition-colors`}>
      {/* Top lectern bar */}
      <header className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5 sm:px-5 ${t.border} ${t.panel}`}>
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRail((v) => !v)}
            className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium lg:hidden ${t.border}`}
            title="Plan des étapes"
          >
            <LayoutList className="h-4 w-4" />
            <span className="tabular-nums">{stepIdx + 1}/{steps.length}</span>
          </button>
          <div className="min-w-0">
            <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${t.muted}`}>
              Mode Chaire · {sermon.date || 'Orateur'}
            </p>
            <h2 className="truncate font-serif text-base font-semibold sm:text-lg">
              {sermon.title || 'Prédication'}
            </h2>
          </div>
        </div>

        {/* 3 View Mode Switcher */}
        <div className={`inline-flex shrink-0 items-center rounded-lg border p-0.5 text-[11px] ${t.border} ${t.card}`}>
          {([
            ['steps', 'Étapes', Layers],
            ['outline', 'Plan', LayoutList],
            ['teleprompter', 'Continu', ScrollText],
          ] as [PulpitViewMode, string, typeof Layers][]).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setViewMode(id);
                if (id !== 'teleprompter') setAutoScroll(false);
              }}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                viewMode === id ? `${t.accentBg} ${t.accent} border` : `${t.muted} border border-transparent`
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Timer + actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${t.border} ${timerColor}`}>
            <span>{formatDuration(elapsedSec)}</span>
            <span className={`hidden text-[11px] font-normal sm:inline ${t.muted}`}>
              {remainingSec >= 0 ? `(-${formatDuration(remainingSec)})` : `(+${formatDuration(Math.abs(remainingSec))})`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`cursor-pointer rounded-lg border p-2 hover:opacity-80 ${t.border}`}
            title="Démarrer / Pause (Espace)"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setElapsedSec(0);
            }}
            className={`hidden cursor-pointer rounded-lg border p-2 hover:opacity-80 sm:inline-flex ${t.border}`}
            title="Réinitialiser"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          {(sermon.scriptureText || sermon.scriptureRef) && (
            <button
              type="button"
              onClick={() => {
                setShowScripture((v) => !v);
                setShowCues(false);
                setShowControls(false);
              }}
              className={`cursor-pointer rounded-lg border p-2 text-xs hover:opacity-80 ${t.border} ${showScripture ? t.accentBg : ''}`}
              title="Passage biblique"
            >
              <BookOpen className="h-3.5 w-3.5" />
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
              className={`cursor-pointer rounded-lg border p-2 text-xs hover:opacity-80 ${t.border} ${showCues ? t.accentBg : ''}`}
              title="Repères privés"
            >
              <StickyNote className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleWakeLock}
            className={`cursor-pointer rounded-lg border p-2 text-xs hover:opacity-80 ${t.border} ${wakeLocked ? t.accent : ''}`}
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
            className={`cursor-pointer rounded-lg border p-2 text-xs hover:opacity-80 ${t.border} ${showControls ? t.accentBg : ''}`}
            title="Réglages d'affichage"
          >
            <Type className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium hover:opacity-80 ${t.border}`}
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quitter</span>
          </button>
        </div>
      </header>

      {/* Time progress rail */}
      <div className="h-1 w-full bg-black/15">
        <div
          className={`h-full transition-all duration-500 ${
            ratio >= 1 ? 'bg-rose-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-[#C4A56E]'
          }`}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>

      {/* Collapsible typography & theme drawer */}
      {showControls && (
        <div className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-3 border-b px-4 py-3 text-xs ${t.border} ${t.panel}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(THEME_CLASSES) as PulpitTheme[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTheme(k)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 ${
                  theme === k ? `${t.accentBg} ${t.accent} font-semibold` : t.border
                }`}
              >
                {THEME_CLASSES[k].label}
              </button>
            ))}
          </div>

          <select
            value={font}
            onChange={(e) => setFont(e.target.value as PulpitFont)}
            aria-label="Police"
            className={`rounded-md border bg-transparent px-2 py-1 text-xs ${t.border}`}
          >
            {(Object.keys(FONT_CSS) as PulpitFont[]).map((k) => (
              <option key={k} value={k} className="bg-white text-[#1C1917]">
                {FONT_CSS[k].label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 tabular-nums">
            <span className={t.muted}>{fontSize}px</span>
            <input
              type="range"
              min={18}
              max={48}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
            />
          </label>

          <label className="flex items-center gap-2 tabular-nums">
            <span className={t.muted}>Interl. {lineHeight.toFixed(1)}</span>
            <input
              type="range"
              min={1.4}
              max={2.1}
              step={0.1}
              value={lineHeight}
              onChange={(e) => setLineHeight(Number(e.target.value))}
            />
          </label>

          <div className="flex items-center gap-1">
            {(['narrow', 'medium', 'wide'] as PulpitWidth[]).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWidth(w)}
                className={`cursor-pointer rounded border px-2 py-1 ${
                  width === w ? `${t.accentBg} ${t.accent}` : t.border
                }`}
              >
                {w === 'narrow' ? 'Étroit' : w === 'medium' ? 'Moyen' : 'Large'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTextAlign((a) => (a === 'left' ? 'justify' : 'left'))}
              className={`ml-1 cursor-pointer rounded border p-1.5 ${t.border}`}
              title="Alterner alignement"
            >
              {textAlign === 'left' ? <AlignLeft className="h-3.5 w-3.5" /> : <AlignJustify className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Quick Scripture overlay */}
      {showScripture && (
        <div className={`border-b px-5 py-4 ${t.border} ${t.panel}`}>
          <div className="mx-auto max-w-4xl">
            <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${t.gold}`}>
              {sermon.scriptureRef || 'Passage principal'}
            </p>
            <p
              className="mt-2 whitespace-pre-wrap text-base leading-relaxed"
              style={{ fontFamily: FONT_CSS.lora.css }}
            >
              {sermon.scriptureText || 'Aucun texte saisi.'}
            </p>
          </div>
        </div>
      )}

      {/* Quick private cues overlay */}
      {showCues && (
        <div className={`border-b px-5 py-4 ${t.border} ${t.panel}`}>
          <div className="mx-auto max-w-4xl">
            <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${t.gold}`}>
              Repères privés de chaire
            </p>
            <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">
              {sermon.pulpitNotes}
            </p>
          </div>
        </div>
      )}

      {/* Teleprompter speed bar */}
      {viewMode === 'teleprompter' && (
        <div className={`flex flex-wrap items-center justify-center gap-4 border-b px-4 py-2 text-xs ${t.border} ${t.card}`}>
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium ${t.accentBg} ${t.accent}`}
          >
            {autoScroll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{autoScroll ? 'Pause défilement' : 'Défilement auto'}</span>
          </button>
          <label className="flex items-center gap-2 tabular-nums">
            <span className={t.muted}>Vitesse ({scrollSpeed.toFixed(1)}x)</span>
            <input
              type="range"
              min={0.4}
              max={2.6}
              step={0.1}
              value={scrollSpeed}
              onChange={(e) => setScrollSpeed(Number(e.target.value))}
            />
          </label>
        </div>
      )}

      {/* Body: Left Step Rail (desktop) + Main Stage */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Step timeline rail */}
        <aside
          className={`${
            showRail ? 'fixed inset-y-0 left-0 z-[110] flex w-72 shadow-2xl' : 'hidden lg:flex lg:w-64 xl:w-72'
          } shrink-0 flex-col border-r ${t.border} ${t.panel}`}
        >
          <div className={`flex items-center justify-between border-b px-4 py-3 ${t.border}`}>
            <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${t.muted}`}>
              Déroulé ({steps.length} étapes)
            </p>
            <button
              type="button"
              onClick={() => setShowRail(false)}
              className="cursor-pointer lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
            {steps.map((s, idx) => {
              const Icon = STEP_META[s.kind].icon;
              const active = viewMode === 'steps' && idx === stepIdx;
              const done = completedIds.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    active ? `${t.accentBg} ${t.accent}` : `border-transparent hover:bg-black/5`
                  }`}
                >
                  <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${done ? 'text-emerald-500' : t.gold}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-[0.08em]">
                      <span className={done ? 'text-emerald-500' : t.muted}>
                        {idx + 1}. {s.badge}
                      </span>
                      <span className={`tabular-nums ${t.muted}`}>~{s.estimatedMinutes} min</span>
                    </div>
                    <p className={`mt-0.5 truncate text-xs font-medium ${done ? 'line-through opacity-60' : ''}`}>
                      {s.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
          <div className={`border-t px-4 py-3 text-[11px] ${t.border} ${t.muted}`}>
            <span className="tabular-nums">
              {completedIds.size}/{steps.length} étapes présentées · Objectif {sermon.targetMinutes || 30} min
            </span>
          </div>
        </aside>

        {/* Backdrop for mobile rail */}
        {showRail && (
          <div
            className="fixed inset-0 z-[105] bg-black/50 lg:hidden"
            onClick={() => setShowRail(false)}
          />
        )}

        {/* Main reading stage */}
        <main
          ref={mainScrollRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex-1 overflow-y-auto px-5 py-7 sm:px-10 sm:py-10"
        >
          {/* MODE 1: ÉTAPES (Focused Step-by-Step Slides) */}
          {viewMode === 'steps' && (
            <div className={`mx-auto space-y-6 pb-8 ${WIDTH_CLASSES[width]}`}>
              {/* Step header badge + time + done toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] ${t.gold}`}>
                    <CurrentIcon className="h-4 w-4" />
                    {current.badge}
                  </span>
                  <span className={`text-xs tabular-nums ${t.muted}`}>
                    · Étape {stepIdx + 1}/{steps.length} · ~{current.estimatedMinutes} min
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleCompleted(current.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    completedIds.has(current.id)
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-500'
                      : `${t.border} ${t.muted}`
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{completedIds.has(current.id) ? 'Présenté' : 'Marquer dit'}</span>
                </button>
              </div>

              {/* Cover special layout */}
              {current.kind === 'cover' ? (
                <div className={`rounded-2xl border p-8 text-center sm:p-14 ${t.border} ${t.card}`}>
                  {sermon.series && (
                    <p className={`mb-3 text-xs font-semibold uppercase tracking-[0.2em] ${t.gold}`}>
                      {sermon.series}
                    </p>
                  )}
                  <h1
                    className="font-serif font-semibold leading-tight"
                    style={{
                      fontFamily: FONT_CSS.cormorant.css,
                      fontSize: `${Math.min(58, fontSize + 18)}px`,
                    }}
                  >
                    {current.title}
                  </h1>
                  {sermon.scriptureRef && (
                    <p className={`mt-5 text-base font-medium sm:text-lg ${t.accent}`}>
                      {sermon.scriptureRef}
                    </p>
                  )}
                  {current.content && (
                    <p
                      className={`mx-auto mt-6 max-w-2xl leading-relaxed ${t.muted}`}
                      style={{ fontFamily: FONT_CSS[font].css, fontSize: `${Math.max(18, fontSize - 4)}px` }}
                    >
                      {current.content}
                    </p>
                  )}
                  <p className={`mt-8 text-xs tabular-nums ${t.muted}`}>
                    {sermon.audience || 'Assemblée'} · {sermon.targetMinutes || 30} min · {steps.length} étapes
                  </p>
                </div>
              ) : (
                <>
                  <h1
                    className="font-serif font-semibold leading-tight"
                    style={{
                      fontFamily: FONT_CSS.cormorant.css,
                      fontSize: `${Math.min(50, fontSize + 12)}px`,
                    }}
                  >
                    {current.title}
                  </h1>

                  {/* Key Verses callout box */}
                  {current.keyVerses.length > 0 && (
                    <div className={`rounded-2xl border p-4 sm:p-5 ${t.border} ${t.card}`}>
                      <p className={`mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${t.gold}`}>
                        <BookOpen className="h-3.5 w-3.5" />
                        Versets clés de cette étape
                      </p>
                      <div className="space-y-2">
                        {current.keyVerses.map((v, i) => (
                          <p
                            key={i}
                            className="border-l-2 border-[#C4A56E]/70 pl-3 font-serif italic leading-relaxed"
                            style={{ fontSize: `${Math.max(17, fontSize - 4)}px` }}
                          >
                            {v}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Step body */}
                  <div
                    style={{
                      fontFamily: FONT_CSS[font].css,
                      fontSize: `${fontSize}px`,
                      lineHeight,
                      textAlign,
                    }}
                  >
                    <MarkdownText
                      ignoreGlobalPrefs
                      text={current.content}
                      className="text-current"
                    />
                  </div>
                </>
              )}

              {/* Next step preview card */}
              {nextStep && (
                <button
                  type="button"
                  onClick={() => setStepIdx(stepIdx + 1)}
                  className={`mt-8 flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border p-4 text-left transition hover:opacity-90 ${t.border} ${t.card}`}
                >
                  <div className="min-w-0">
                    <p className={`text-[10px] font-semibold uppercase tracking-[0.14em] ${t.muted}`}>
                      Étape suivante · ~{nextStep.estimatedMinutes} min
                    </p>
                    <p className="mt-0.5 truncate font-serif text-lg font-medium">
                      {nextStep.badge} — {nextStep.title}
                    </p>
                  </div>
                  <ArrowRight className={`h-5 w-5 shrink-0 ${t.accent}`} />
                </button>
              )}
            </div>
          )}

          {/* MODE 2: PLAN STRUCTURÉ (Overview of all steps) */}
          {viewMode === 'outline' && (
            <div className={`mx-auto space-y-4 pb-10 ${WIDTH_CLASSES[width]}`}>
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="font-serif text-3xl font-semibold">Plan de la prédication</h1>
                <p className={`text-xs tabular-nums ${t.muted}`}>
                  {completedIds.size}/{steps.length} étapes dites · {sermon.targetMinutes || 30} min prévues
                </p>
              </div>
              {steps.map((s, idx) => {
                const Icon = STEP_META[s.kind].icon;
                const done = completedIds.has(s.id);
                return (
                  <article
                    key={s.id}
                    className={`rounded-2xl border p-5 transition ${t.border} ${t.card} ${done ? 'opacity-65' : ''}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em]">
                          <Icon className={`h-3.5 w-3.5 ${t.gold}`} />
                          <span className={t.gold}>{idx + 1}. {s.badge}</span>
                          <span className={`tabular-nums ${t.muted}`}>· ~{s.estimatedMinutes} min</span>
                        </div>
                        <h3 className="mt-1 font-serif text-2xl font-medium leading-snug">
                          {s.title}
                        </h3>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompleted(s.id)}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                            done ? 'border-emerald-500/50 text-emerald-500' : `${t.border} ${t.muted}`
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{done ? 'Dit' : 'Cocher'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => goToStep(idx)}
                          className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium ${t.accentBg} ${t.accent}`}
                        >
                          Projeter
                        </button>
                      </div>
                    </div>

                    {s.keyVerses.length > 0 && (
                      <p className={`mt-2.5 text-xs ${t.muted}`}>
                        <strong className={t.gold}>Versets :</strong> {s.keyVerses.slice(0, 3).join(' · ')}
                      </p>
                    )}

                    {s.content && (
                      <div
                        className="mt-3 line-clamp-4 opacity-85"
                        style={{
                          fontFamily: FONT_CSS[font].css,
                          fontSize: `${Math.max(15, fontSize - 7)}px`,
                          lineHeight: 1.6,
                        }}
                      >
                        <MarkdownText ignoreGlobalPrefs text={s.content} className="text-current" />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* MODE 3: TÉLÉSOUFFLEUR (Continuous Reading) */}
          {viewMode === 'teleprompter' && (
            <div className={`mx-auto space-y-12 pb-32 ${WIDTH_CLASSES[width]}`}>
              {steps.map((s, idx) => (
                <section
                  key={s.id}
                  className={`space-y-4 border-b pb-10 last:border-b-0 ${t.border}`}
                >
                  <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${t.gold}`}>
                    {idx + 1}. {s.badge} · ~{s.estimatedMinutes} min
                  </p>
                  <h2
                    className="font-serif font-semibold leading-tight"
                    style={{
                      fontFamily: FONT_CSS.cormorant.css,
                      fontSize: `${Math.min(48, fontSize + 10)}px`,
                    }}
                  >
                    {s.title}
                  </h2>
                  {s.keyVerses.length > 0 && (
                    <div className={`rounded-xl border-l-2 border-[#C4A56E] px-4 py-2 font-serif italic ${t.card}`}>
                      {s.keyVerses.map((v, vi) => (
                        <p key={vi} style={{ fontSize: `${Math.max(18, fontSize - 3)}px` }}>
                          {v}
                        </p>
                      ))}
                    </div>
                  )}
                  {s.content && (
                    <div
                      style={{
                        fontFamily: FONT_CSS[font].css,
                        fontSize: `${fontSize}px`,
                        lineHeight,
                        textAlign,
                      }}
                    >
                      <MarkdownText ignoreGlobalPrefs text={s.content} className="text-current" />
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Bottom step navigator (visible in Steps mode) */}
      {viewMode === 'steps' && (
        <footer className={`flex items-center justify-between gap-2 border-t px-3 py-2.5 sm:px-5 ${t.border} ${t.panel}`}>
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0}
            className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-3.5 text-xs font-medium disabled:opacity-35 sm:text-sm ${t.border}`}
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Précédent</span>
          </button>

          <div className="no-scrollbar flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto px-1">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                title={`${idx + 1}. ${s.badge} — ${s.title}`}
                className={`h-2.5 shrink-0 cursor-pointer rounded-full transition-all ${
                  idx === stepIdx
                    ? 'w-7 bg-[#C4A56E]'
                    : completedIds.has(s.id)
                    ? 'w-2.5 bg-emerald-500/70'
                    : 'w-2.5 bg-current/25 hover:bg-current/45'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
            disabled={stepIdx === steps.length - 1}
            className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-3.5 text-xs font-medium disabled:opacity-35 sm:text-sm ${t.accentBg} ${t.accent}`}
          >
            <span className="hidden sm:inline">Suivant</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      )}
    </div>
  );
}
