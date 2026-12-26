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
import { useLanguage } from '../context/LanguageContext';

interface BookAudioBarProps {
  open: boolean;
  onClose: () => void;
  bookTitle: string;
  chapterTitle: string;
  chapterText: string;
  language?: string;
  onChapterFinished?: () => void;
}

const SPEED_OPTIONS = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75];

function chunkTextForSpeech(raw: string): string[] {
  const clean = (raw || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?…»])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    if (piece.length > 260) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < piece.length; i += 220) {
        chunks.push(piece.slice(i, i + 220).trim());
      }
      continue;
    }
    if ((current + ' ' + piece).trim().length <= 240) {
      current = (current + ' ' + piece).trim();
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function BookAudioBar({
  open,
  onClose,
  bookTitle,
  chapterTitle,
  chapterText,
  language,
  onChapterFinished,
}: BookAudioBarProps) {
  const { t } = useLanguage();
  const [supported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    try {
      return localStorage.getItem('ese_book_tts_voice') || localStorage.getItem('ese_bible_tts_voice') || '';
    } catch {
      return '';
    }
  });
  const [rate, setRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('ese_book_tts_rate'));
      return Number.isFinite(saved) && saved >= 0.7 && saved <= 2 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [chunkIdx, setChunkIdx] = useState(0);
  const [repeatMode, setRepeatMode] = useState<'none' | 'one' | 'all'>('all');
  const [simplePhraseLoop, setSimplePhraseLoop] = useState(false);
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);

  const chunks = useMemo(() => chunkTextForSpeech(chapterText), [chapterText]);
  const cancelledRef = useRef(false);
  const playingRef = useRef(false);
  const chunkIdxRef = useRef(0);
  const chunksRef = useRef(chunks);
  const rateRef = useRef(rate);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const repeatModeRef = useRef(repeatMode);
  const simplePhraseLoopRef = useRef(simplePhraseLoop);

  chunksRef.current = chunks;
  rateRef.current = rate;
  repeatModeRef.current = repeatMode;
  simplePhraseLoopRef.current = simplePhraseLoop;
  playingRef.current = playing;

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
  }, []);

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices() || []);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [supported]);

  const sortedVoices = useMemo(() => {
    const fr = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
    const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const others = voices.filter(
      (v) => !v.lang.toLowerCase().startsWith('fr') && !v.lang.toLowerCase().startsWith('en')
    );
    return [...fr, ...en, ...others];
  }, [voices]);

  const activeVoice = useMemo(() => {
    if (selectedVoiceURI) {
      const exact = sortedVoices.find((v) => v.voiceURI === selectedVoiceURI);
      if (exact) return exact;
    }
    const langCode = (language || '').toLowerCase();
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

  const speakAt = useCallback(
    (idx: number) => {
      if (!supported) return;
      const list = chunksRef.current;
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
      chunkIdxRef.current = idx;
      setChunkIdx(idx);

      const utter = new SpeechSynthesisUtterance(list[idx]);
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
        if (simplePhraseLoopRef.current) {
          speakAt(idx);
          return;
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
    [supported, language, onChapterFinished, stopSpeech]
  );

  // Stop when closed or unmounted
  useEffect(() => {
    if (!open) stopSpeech();
    return () => stopSpeech();
  }, [open, stopSpeech]);

  // Reset or continue seamlessly when chapter changes
  useEffect(() => {
    const wasPlaying = playingRef.current;
    setChunkIdx(0);
    chunkIdxRef.current = 0;
    if (open && wasPlaying && chunks.length > 0) {
      const tmr = window.setTimeout(() => speakAt(0), 120);
      return () => window.clearTimeout(tmr);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterTitle, chunks.length]);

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
    speakAt(chunkIdxRef.current);
  };

  const cycleRate = () => {
    const idx = SPEED_OPTIONS.indexOf(rate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setRate(next);
    try {
      localStorage.setItem('ese_book_tts_rate', String(next));
    } catch {
      // ignore
    }
    if (playing && !paused) {
      speakAt(chunkIdxRef.current);
    }
  };

  if (!open) return null;

  return (
    <div className="relative z-40 shrink-0 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2.5 text-xs shadow-sm sm:px-5">
      <div className="mx-auto flex max-w-[960px] flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Volume2 className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--app-ink)]">
                {t.reader.audioTitle} · {chapterTitle || bookTitle}
              </p>
              <p className="truncate text-[10px] text-[var(--app-ink-muted)]">
                {chunks.length > 0
                  ? `${t.reader.phraseLabel} ${Math.min(chunks.length, chunkIdx + 1)} / ${chunks.length} · ${chunks[chunkIdx]?.slice(0, 80) || ''}`
                  : bookTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            aria-label={t.common.closeMenu}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {supported && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakAt(Math.max(0, chunkIdx - 1))}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)]"
              aria-label={t.reader.prev}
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
                  <Pause className="h-3.5 w-3.5" /> {t.reader.pause}
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> {paused ? t.reader.resume : t.reader.listen}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={stopSpeech}
              title={t.reader.stop}
              aria-label={t.reader.stop}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:text-rose-600"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => speakAt(chunkIdx + 1)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)]"
              aria-label={t.reader.next}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={cycleRate}
              className="h-8 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--app-ink)]"
            >
              {rate}×
            </button>
            <button
              type="button"
              onClick={() => setSimplePhraseLoop((v) => !v)}
              title="Lire ce passage en boucle"
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium ${
                simplePhraseLoop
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
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium ${
                repeatMode !== 'none'
                  ? 'border-[var(--app-accent)]/50 bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : 'border-[var(--app-border)] text-[var(--app-ink-muted)]'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 className="h-3 w-3" /> : <Repeat className="h-3 w-3" />}
              {repeatMode === 'one'
                ? 'Répéter chap.'
                : repeatMode === 'all'
                  ? t.reader.autoNextChapter
                  : 'Sans rép.'}
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceMenu((v) => !v)}
              className="ml-auto h-8 cursor-pointer rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
            >
              {t.reader.voicesLabel} ({sortedVoices.length})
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
                      localStorage.setItem('ese_book_tts_voice', v.voiceURI);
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
                  <span className="shrink-0 text-[10px] text-[var(--app-ink-muted)]">{v.lang}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
