import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  HeartHandshake,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { apiUrl } from '../lib/api';

export interface BibleStudyData {
  summary: string;
  deepStudy: string;
  who: string[];
  where: string[];
  themes: string[];
  keyVerses: string[];
  application: string;
  prayer: string;
  generatedAt?: number;
}

interface BibleStudySheetProps {
  reference: string;
  passageText?: string;
  stepNumber?: number;
  onJumpReference?: (ref: string) => void;
  compact?: boolean;
}

const CACHE_KEY = 'ese_bible_study_cache_v1';

function readCache(key: string): BibleStudyData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, BibleStudyData>;
    return map[key] || null;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: BibleStudyData): void {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, BibleStudyData>) : {};
    map[key] = { ...value, generatedAt: Date.now() };
    // Keep at most 40 recent studies so localStorage stays lean
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys
        .sort((a, b) => (map[a].generatedAt || 0) - (map[b].generatedAt || 0))
        .slice(0, keys.length - 40)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function BibleStudySheet({
  reference,
  passageText = '',
  stepNumber = 2,
  onJumpReference,
  compact = false,
}: BibleStudySheetProps) {
  const { language: appLang } = useLanguage();
  const [lang, setLang] = useState<'fr' | 'mg' | 'en'>(appLang === 'mg' ? 'mg' : 'fr');
  const [mode, setMode] = useState<'summary' | 'deep'>('summary');
  const [study, setStudy] = useState<BibleStudyData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Follow-up Q&A ("Demander sur ce passage")
  const [qaOpen, setQaOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);

  const cacheKey = `${reference.trim().toLowerCase()}__${lang}`;

  const fetchStudy = useCallback(
    async (force = false) => {
      if (!reference.trim()) return;
      if (!force) {
        const cached = readCache(cacheKey);
        if (cached) {
          setStudy(cached);
          setError('');
          return;
        }
      }

      setLoading(true);
      setError('');
      try {
        const res = await fetch(apiUrl('/api/ai/bible-study'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reference,
            passageText: passageText.slice(0, 8000),
            mode,
            language: lang,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Impossible de générer l’étude.');
        }
        const next: BibleStudyData = {
          summary: data.summary || '',
          deepStudy: data.deepStudy || '',
          who: Array.isArray(data.who) ? data.who : [],
          where: Array.isArray(data.where) ? data.where : [],
          themes: Array.isArray(data.themes) ? data.themes : [],
          keyVerses: Array.isArray(data.keyVerses) ? data.keyVerses : [],
          application: data.application || '',
          prayer: data.prayer || '',
        };
        setStudy(next);
        writeCache(cacheKey, next);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Connexion requise pour générer cette étude biblique (elle sera ensuite conservée hors ligne).'
        );
      } finally {
        setLoading(false);
      }
    },
    [reference, passageText, mode, lang, cacheKey]
  );

  useEffect(() => {
    const cached = readCache(cacheKey);
    if (cached) {
      setStudy(cached);
      setError('');
    } else {
      setStudy(null);
      fetchStudy(false);
    }
    setQaHistory([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || qaLoading) return;
    setQaLoading(true);
    setQuestion('');
    try {
      const res = await fetch(apiUrl('/api/ai/bible-study'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference,
          passageText: passageText.slice(0, 6000),
          language: lang,
          followUpQuestion: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Erreur de réponse.');
      setQaHistory((prev) => [...prev, { q, a: String(data.answer || '') }]);
    } catch (err) {
      setQaHistory((prev) => [
        ...prev,
        {
          q,
          a:
            err instanceof Error
              ? err.message
              : 'Impossible de répondre hors ligne. Réessayez avec une connexion internet.',
        },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <div className="min-w-0 max-w-full space-y-3">
      {/* Numbered Section Header */}
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
          {stepNumber}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
              {lang === 'fr'
                ? 'Comprendre ce passage'
                : lang === 'mg'
                  ? 'Fahatakarana ity andalan-teny ity'
                  : 'Understand this passage'}
            </h3>
            <button
              type="button"
              onClick={() => fetchStudy(true)}
              disabled={loading}
              title={lang === 'fr' ? 'Régénérer' : lang === 'mg' ? 'Havaozina' : 'Regenerate'}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[10px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              {lang === 'fr' ? 'Actualiser' : lang === 'mg' ? 'Havaozina' : 'Refresh'}
            </button>
          </div>
          <p className="text-xs text-[var(--app-ink-muted)]">
            {lang === 'fr'
              ? `Résumé, qui et où — et recherche approfondie (${reference}).`
              : lang === 'mg'
                ? `Famintinana, iza sy aiza — ary fandalinana lalina (${reference}).`
                : `Summary, who & where — and in-depth study (${reference}).`}
          </p>
        </div>
      </div>

      {/* Warm Editorial Study Card */}
      <div
        className={`relative min-w-0 space-y-4 rounded-2xl border border-[#E5C9A2] bg-[#FCF7ED] text-[#2C2318] shadow-xs dark:border-[#5D4830] dark:bg-[#1E1913] dark:text-[#F0E6D8] ${
          compact ? 'p-3.5' : 'p-4 sm:p-5'
        }`}
      >
        {/* Language & Mode Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-black/5 p-0.5 text-xs dark:bg-white/10">
            <button
              type="button"
              onClick={() => setLang('fr')}
              className={`cursor-pointer rounded-full px-3 py-1 font-semibold transition ${
                lang === 'fr'
                  ? 'bg-white text-[#9A4D0D] shadow-xs dark:bg-[#2F261C] dark:text-[#E5B076]'
                  : 'text-[#6B5A45] dark:text-[#BBA78E]'
              }`}
            >
              Français
            </button>
            <button
              type="button"
              onClick={() => setLang('mg')}
              className={`cursor-pointer rounded-full px-3 py-1 font-semibold transition ${
                lang === 'mg'
                  ? 'bg-white text-[#9A4D0D] shadow-xs dark:bg-[#2F261C] dark:text-[#E5B076]'
                  : 'text-[#6B5A45] dark:text-[#BBA78E]'
              }`}
            >
              Malagasy
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`cursor-pointer rounded-full px-3 py-1 font-semibold transition ${
                lang === 'en'
                  ? 'bg-white text-[#9A4D0D] shadow-xs dark:bg-[#2F261C] dark:text-[#E5B076]'
                  : 'text-[#6B5A45] dark:text-[#BBA78E]'
              }`}
            >
              English
            </button>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('summary')}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 font-semibold transition ${
                mode === 'summary'
                  ? 'bg-[#9A4D0D] text-white shadow-xs'
                  : 'border border-[#DEC49E] bg-white/70 text-[#5C4630] dark:border-[#5A442B] dark:bg-white/5 dark:text-[#DECBB3]'
              }`}
            >
              {lang === 'fr' ? 'Résumé' : 'Summary'}
            </button>
            <button
              type="button"
              onClick={() => setMode('deep')}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 font-semibold transition ${
                mode === 'deep'
                  ? 'bg-[#9A4D0D] text-white shadow-xs'
                  : 'border border-[#DEC49E] bg-white/70 text-[#5C4630] dark:border-[#5A442B] dark:bg-white/5 dark:text-[#DECBB3]'
              }`}
            >
              {lang === 'fr' ? 'Étude approfondie' : 'Deep Study'}
            </button>
          </div>
        </div>

        {/* Loading / Error / Study Content */}
        {loading && !study ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-[#7A6144] dark:text-[#C5B096]">
            <Loader2 className="h-5 w-5 animate-spin text-[#9A4D0D]" />
            <span>
              {lang === 'fr'
                ? 'Préparation de l’étude et mise en cache hors ligne…'
                : 'Preparing study guide and caching offline…'}
            </span>
          </div>
        ) : error && !study ? (
          <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-[#5C3A10] dark:text-amber-200">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => fetchStudy(true)}
              className="cursor-pointer rounded-lg bg-[#9A4D0D] px-3 py-1.5 text-[11px] font-semibold text-white"
            >
              {lang === 'fr' ? 'Réessayer' : 'Retry'}
            </button>
          </div>
        ) : study ? (
          <div className="space-y-4">
            {/* Body Copy */}
            <div className="space-y-2.5 text-[14.5px] leading-[1.68] text-[#2C2318] dark:text-[#EFE5D7]">
              {(mode === 'summary' ? study.summary : study.deepStudy || study.summary)
                .split(/\n+/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
            </div>

            {/* QUI (People) */}
            {study.who.length > 0 && (
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7B6244] dark:text-[#CEB28E]">
                  <User className="h-3.5 w-3.5 text-[#3B82A6]" />
                  {lang === 'fr' ? 'Qui' : 'Who'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {study.who.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-[#D89B5B] bg-white px-3 py-1 text-xs font-medium text-[#7A3F0B] dark:border-[#8C6132] dark:bg-[#2A2218] dark:text-[#F0C896]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* OÙ (Places) */}
            {study.where.length > 0 && (
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7B6244] dark:text-[#CEB28E]">
                  <MapPin className="h-3.5 w-3.5 text-[#C4532A]" />
                  {lang === 'fr' ? 'Où' : 'Where'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {study.where.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-[#C9A878] bg-white/80 px-3 py-1 text-xs font-medium text-[#5A4228] dark:border-[#6F5434] dark:bg-[#2A2218] dark:text-[#E5CCA8]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* THÈMES */}
            {study.themes.length > 0 && (
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7B6244] dark:text-[#CEB28E]">
                  <Sparkles className="h-3.5 w-3.5 text-[#9A4D0D]" />
                  {lang === 'fr' ? 'Thèmes' : 'Themes'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {study.themes.map((t) => (
                    <span
                      key={t}
                      className="rounded-lg bg-[#9A4D0D]/10 px-2.5 py-1 text-[11px] font-semibold text-[#7A3F0B] dark:bg-[#9A4D0D]/25 dark:text-[#F0C896]"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* VERSETS CLÉS */}
            {study.keyVerses.length > 0 && (
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7B6244] dark:text-[#CEB28E]">
                  <BookOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  {lang === 'fr' ? 'Versets clés parallèles' : 'Key Cross-References'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {study.keyVerses.map((ref) => (
                    <button
                      key={ref}
                      type="button"
                      onClick={() => onJumpReference?.(ref)}
                      disabled={!onJumpReference}
                      className="cursor-pointer rounded-full border border-[var(--app-accent)]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)] hover:bg-[var(--app-accent-soft)] disabled:cursor-default dark:bg-[#2A2218]"
                    >
                      {ref}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Application & Prayer */}
            {(study.application || study.prayer) && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {study.application && (
                  <div className="rounded-xl border border-[#E5C9A2] bg-white/80 p-3 text-xs leading-relaxed dark:border-[#5D4830] dark:bg-white/5">
                    <p className="mb-1 font-bold uppercase tracking-[0.08em] text-[#9A4D0D] dark:text-[#E5B076]">
                      {lang === 'fr' ? 'Application concrète' : 'Practical Application'}
                    </p>
                    <p>{study.application}</p>
                  </div>
                )}
                {study.prayer && (
                  <div className="rounded-xl border border-[#E5C9A2] bg-white/80 p-3 text-xs leading-relaxed dark:border-[#5D4830] dark:bg-white/5">
                    <p className="mb-1 inline-flex items-center gap-1 font-bold uppercase tracking-[0.08em] text-[#9A4D0D] dark:text-[#E5B076]">
                      <HeartHandshake className="h-3.5 w-3.5" />
                      {lang === 'fr' ? 'Prière' : 'Prayer'}
                    </p>
                    <p className="font-serif italic">{study.prayer}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : null}

        {/* Q&A Follow-up Panel */}
        <div className="border-t border-[#E5C9A2] pt-3 dark:border-[#5D4830]">
          {!qaOpen ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setQaOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#9A4D0D] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#7F3F09]"
              >
                <MessageCircle className="h-4 w-4" />
                {lang === 'fr' ? 'Demander sur ce passage' : 'Ask about this passage'}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {qaHistory.map((item, i) => (
                <div key={i} className="space-y-1.5 text-xs">
                  <div className="ml-auto max-w-[90%] rounded-xl bg-[#9A4D0D] px-3 py-2 text-white">
                    {item.q}
                  </div>
                  <div className="max-w-[95%] rounded-xl border border-[#E5C9A2] bg-white px-3 py-2 leading-relaxed text-[#2C2318] dark:border-[#5D4830] dark:bg-[#2A2218] dark:text-[#F0E6D8]">
                    {item.a}
                  </div>
                </div>
              ))}
              <form onSubmit={handleAsk} className="flex items-center gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={
                    lang === 'fr'
                      ? 'Ex: Que signifie « jour du Seigneur » ici ?'
                      : 'Ask a question about this passage…'
                  }
                  className="min-w-0 flex-1 rounded-full border border-[#D89B5B] bg-white px-3.5 py-2 text-xs text-[#2C2318] focus:outline-none dark:border-[#6F5434] dark:bg-[#2A2218] dark:text-[#F0E6D8]"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !question.trim()}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#9A4D0D] text-white disabled:opacity-50"
                  aria-label="Envoyer"
                >
                  {qaLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </form>
            </div>
          )}
        </div>

        <p className="text-[10px] text-[#7B6244]/80 dark:text-[#B8A28A]/80">
          {lang === 'fr'
            ? 'Pistes d’étude IA conservées hors ligne sur cet appareil — à vérifier toujours à la lumière de la Bible et de la prière.'
            : 'AI study notes cached offline on this device — always weigh against Scripture and prayer.'}
        </p>
      </div>
    </div>
  );
}
