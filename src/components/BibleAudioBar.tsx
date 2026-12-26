import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { ParsedBibleVerse } from '../lib/types';

interface BibleAudioBarProps {
  open: boolean;
  onClose: () => void;
  bookName: string;
  chapter: number;
  language?: string;
  verses: ParsedBibleVerse[];
  startVerse?: number | null;
  onActiveVerseChange: (verse: number | null) => void;
  onChapterFinished?: () => void;
}

const SPEED_OPTIONS = [0.8, 0.9, 1, 1.15, 1.3, 1.5];

export function BibleAudioBar({
  open,
  onClose,
  bookName,
  chapter,
  language,
  verses,
  startVerse,
  onActiveVerseChange,
  onChapterFinished,
}: BibleAudioBarProps) {
  const [supported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    try {
      return localStorage.getItem('ese_bible_tts_voice') || '';
    } catch {
      return '';
    }
  });
  const [rate, setRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('ese_bible_tts_rate'));
      return Number.isFinite(saved) && saved >= 0.7 && saved <= 1.8 ? saved : 0.95;
    } catch {
      return 0.95;
    }
  });
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [repeatMode, setRepeatMode] = useState<'none' | 'one' | 'all'>('all');
  const [simpleVerseLoop, setSimpleVerseLoop] = useState(false);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);

  const cancelledRef = useRef(false);
  const currentIdxRef = useRef(0);
  const versesRef = useRef(verses);
  const loopARef = useRef<number | null>(null);
  const loopBRef = useRef<number | null>(null);
  const rateRef = useRef(rate);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const repeatModeRef = useRef(repeatMode);
  const simpleVerseLoopRef = useRef(simpleVerseLoop);

  versesRef.current = verses;
  loopARef.current = loopA;
  loopBRef.current = loopB;
  rateRef.current = rate;
  repeatModeRef.current = repeatMode;
  simpleVerseLoopRef.current = simpleVerseLoop;

  const stopSpeech = useCallback(() => {
    cancelledRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPlaying(false);
    setPaused(false);
    onActiveVerseChange(null);
  }, [onActiveVerseChange]);

  // Load installed system/offline voices
  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [supported]);

  const sortedVoices = useMemo(() => {
    const french = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
    const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const others = voices.filter(
      (v) =>
        !v.lang.toLowerCase().startsWith('fr') && !v.lang.toLowerCase().startsWith('en')
    );
    // Prefer local offline French voices first
    const score = (v: SpeechSynthesisVoice) => {
      const n = v.name.toLowerCase();
      let s = 0;
      if (v.localService) s += 10;
      if (v.lang.toLowerCase().startsWith('fr-fr')) s += 5;
      if (n.includes('natural') || n.includes('neural') || n.includes('amelie') || n.includes('thomas') || n.includes('hortense') || n.includes('denise')) {
        s += 4;
      }
      if (n.includes('google') || n.includes('microsoft') || n.includes('samsung')) s += 2;
      return s;
    };
    const frSorted = [...french].sort((a, b) => score(b) - score(a));
    return [...frSorted, ...english, ...others];
  }, [voices]);

  const activeVoice = useMemo(() => {
    if (selectedVoiceURI) {
      const exact = sortedVoices.find((v) => v.voiceURI === selectedVoiceURI);
      if (exact) return exact;
    }
    const langCode = (language || '').toLowerCase();
    if (langCode.startsWith('mg')) {
      return (
        sortedVoices.find((v) => v.lang.toLowerCase().startsWith('mg')) ||
        sortedVoices.find((v) => v.lang.toLowerCase().startsWith('fr')) ||
        sortedVoices[0] ||
        null
      );
    }
    if (langCode.startsWith('en')) {
      return (
        sortedVoices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
        sortedVoices[0] ||
        null
      );
    }
    return (
      sortedVoices.find((v) => v.lang.toLowerCase().startsWith('fr')) ||
      sortedVoices[0] ||
      null
    );
  }, [selectedVoiceURI, sortedVoices, language]);

  voiceRef.current = activeVoice;

  const hasFrenchVoice = useMemo(
    () => voices.some((v) => v.lang.toLowerCase().startsWith('fr')),
    [voices]
  );

  // Stop when closing or unmounting
  useEffect(() => {
    if (!open) {
      stopSpeech();
    }
    return () => {
      stopSpeech();
    };
  }, [open, stopSpeech]);

  // Reset loop markers when chapter changes
  useEffect(() => {
    setLoopA(null);
    setLoopB(null);
    if (startVerse) {
      const idx = verses.findIndex((v) => v.verse === startVerse);
      if (idx >= 0) {
        setCurrentIdx(idx);
        currentIdxRef.current = idx;
        return;
      }
    }
    setCurrentIdx(0);
    currentIdxRef.current = 0;
  }, [bookName, chapter, startVerse, verses]);

  const speakAt = useCallback(
    (idx: number) => {
      if (!supported) return;
      const list = versesRef.current;
      if (list.length === 0) return;
      if (idx < 0 || idx >= list.length) {
        if (repeatModeRef.current === 'one') {
          speakAt(0);
          return;
        }
        if (repeatModeRef.current === 'all' && onChapterFinished) {
          onChapterFinished();
          return;
        }
        stopSpeech();
        return;
      }

      cancelledRef.current = false;
      currentIdxRef.current = idx;
      setCurrentIdx(idx);
      const verse = list[idx];
      onActiveVerseChange(verse.verse);
      document.getElementById(`verse-${verse.verse}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });

      const utter = new SpeechSynthesisUtterance(verse.text);
      utter.rate = rateRef.current;
      utter.pitch = 1;
      if (voiceRef.current) {
        utter.voice = voiceRef.current;
        utter.lang = voiceRef.current.lang;
      } else {
        utter.lang = (language || '').toLowerCase().startsWith('en') ? 'en-US' : 'fr-FR';
      }

      utter.onend = () => {
        if (cancelledRef.current) return;
        if (simpleVerseLoopRef.current) {
          speakAt(idx);
          return;
        }
        const a = loopARef.current;
        const b = loopBRef.current;
        if (a !== null && b !== null && b >= a) {
          if (verse.verse >= b) {
            const aIdx = versesRef.current.findIndex((v) => v.verse >= a);
            speakAt(aIdx >= 0 ? aIdx : 0);
            return;
          }
        }
        speakAt(idx + 1);
      };

      utter.onerror = () => {
        if (!cancelledRef.current) {
          setPlaying(false);
          setPaused(false);
        }
      };

      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
        setPlaying(true);
        setPaused(false);
      } catch {
        setPlaying(false);
        setPaused(false);
      }
    },
    [supported, language, onActiveVerseChange, onChapterFinished, stopSpeech]
  );

  const handlePlayPause = () => {
    if (!supported) return;
    if (playing && !paused) {
      window.speechSynthesis.pause();
      setPaused(true);
      return;
    }
    if (playing && paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      return;
    }
    const targetIdx =
      loopA !== null
        ? Math.max(0, verses.findIndex((v) => v.verse >= loopA))
        : currentIdx;
    speakAt(targetIdx);
  };

  const handleSetLoopA = () => {
    const v = verses[currentIdx]?.verse;
    if (!v) return;
    setLoopA(v);
    if (loopB !== null && loopB < v) setLoopB(null);
  };

  const handleSetLoopB = () => {
    const v = verses[currentIdx]?.verse;
    if (!v) return;
    const base = loopA ?? verses[0]?.verse ?? v;
    if (loopA === null) setLoopA(base);
    if (v >= base) setLoopB(v);
  };

  const cycleRate = () => {
    const idx = SPEED_OPTIONS.indexOf(rate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setRate(next);
    try {
      localStorage.setItem('ese_bible_tts_rate', String(next));
    } catch {
      // ignore
    }
    if (playing && !paused) {
      speakAt(currentIdxRef.current);
    }
  };

  if (!open) return null;

  const activeVerseNum = verses[currentIdx]?.verse || 1;

  return (
    <div className="space-y-2 rounded-xl border border-[var(--app-gold)]/45 bg-[var(--app-surface)] p-3 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Volume2 className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-[var(--app-ink)]">
              Lecture audio hors ligne · {bookName} {chapter}:{activeVerseNum}
            </p>
            <p className="truncate text-[10px] text-[var(--app-ink-muted)]">
              {!supported
                ? 'Synthèse vocale non prise en charge sur ce navigateur.'
                : activeVoice
                  ? `${activeVoice.name} (${activeVoice.lang})${activeVoice.localService ? ' · Hors ligne' : ''}`
                  : 'Voix par défaut du téléphone'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSpeech();
            onClose();
          }}
          aria-label="Fermer la lecture audio"
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!hasFrenchVoice && supported && (
        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-300">
          Astuce : installez un pack vocal <strong>Français</strong> dans les réglages TTS de votre téléphone pour une lecture hors ligne plus naturelle.
        </p>
      )}

      {supported && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => speakAt(Math.max(0, currentIdx - 1))}
            title="Verset précédent"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handlePlayPause}
            className="app-accent-btn inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold"
          >
            {playing && !paused ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> {paused ? 'Reprendre' : 'Écouter'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={stopSpeech}
            title="Arrêter"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:text-rose-600"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => speakAt(currentIdx + 1)}
            title="Verset suivant"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={cycleRate}
            title="Vitesse de lecture"
            className="h-8 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--app-ink)]"
          >
            {rate}×
          </button>

          <button
            type="button"
            onClick={handleSetLoopA}
            title="Définir le verset A de boucle"
            className={`h-8 cursor-pointer rounded-lg border px-2 text-[11px] font-medium tabular-nums ${
              loopA !== null
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)]'
            }`}
          >
            A{loopA !== null ? `:${loopA}` : ''}
          </button>

          <button
            type="button"
            onClick={handleSetLoopB}
            title="Définir le verset B de boucle"
            className={`h-8 cursor-pointer rounded-lg border px-2 text-[11px] font-medium tabular-nums ${
              loopB !== null
                ? 'border-[var(--app-gold)] bg-[var(--app-gold)]/15 text-[var(--app-gold)]'
                : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)]'
            }`}
          >
            B{loopB !== null ? `:${loopB}` : ''}
          </button>

          {(loopA !== null || loopB !== null) && (
            <button
              type="button"
              onClick={() => {
                setLoopA(null);
                setLoopB(null);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] px-2 text-[10px] text-[var(--app-ink-muted)] hover:text-rose-600"
            >
              <Repeat className="h-3 w-3" />
              Eff.
            </button>
          )}

          <button
            type="button"
            onClick={() => setSimpleVerseLoop((v) => !v)}
            title="Répéter le verset actuel en boucle"
            className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[10px] font-semibold ${
              simpleVerseLoop
                ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
            }`}
          >
            <Repeat1 className="h-3 w-3" />
            Boucle
          </button>

          <button
            type="button"
            onClick={() =>
              setRepeatMode((m) => (m === 'all' ? 'one' : m === 'one' ? 'none' : 'all'))
            }
            title="Mode de répétition de lecture"
            className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[10px] font-medium ${
              repeatMode !== 'none'
                ? 'border-[var(--app-accent)]/50 bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="h-3 w-3" /> : <Repeat className="h-3 w-3" />}
            {repeatMode === 'one'
              ? 'Rép. chap.'
              : repeatMode === 'all'
                ? 'Chap. suiv.'
                : 'Sans rép.'}
          </button>

          <button
            type="button"
            onClick={() => setShowVoiceMenu((v) => !v)}
            className="ml-auto h-8 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
          >
            Voix ({sortedVoices.filter((v) => v.lang.toLowerCase().startsWith('fr')).length} FR)
          </button>
        </div>
      )}

      {showVoiceMenu && sortedVoices.length > 0 && (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-1.5">
          {sortedVoices.slice(0, 30).map((v) => {
            const isSelected = activeVoice?.voiceURI === v.voiceURI;
            return (
              <button
                key={v.voiceURI}
                type="button"
                onClick={() => {
                  setSelectedVoiceURI(v.voiceURI);
                  try {
                    localStorage.setItem('ese_bible_tts_voice', v.voiceURI);
                  } catch {
                    // ignore
                  }
                  setShowVoiceMenu(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[11px] ${
                  isSelected
                    ? 'bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                    : 'text-[var(--app-ink)] hover:bg-[var(--app-surface)]'
                }`}
              >
                <span className="truncate">{v.name}</span>
                <span className="shrink-0 text-[10px] text-[var(--app-ink-muted)]">
                  {v.lang}
                  {v.localService ? ' · Local' : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
