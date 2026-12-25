import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  HeartHandshake,
  Lightbulb,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { apiUrl, formatClientAiError } from '../lib/api';
import { AiContentActions } from './AiContentActions';
import { SpeakButton } from './SpeakButton';

export interface StudyTitleExplanation {
  title: string;
  explanation: string;
}

export interface StudyCharacter {
  name: string;
  role: string;
  description: string;
}

export interface StudyTimelineItem {
  label: string;
  description: string;
}

export interface StudyPlace {
  name: string;
  description: string;
}

export interface StudyRelatedPassage {
  reference: string;
  bookName: string;
  chapter: number;
  verse: number;
  note: string;
}

export interface StudyReflectionQuestion {
  question: string;
  hint?: string;
}

export interface BibleStudyData {
  summary: string;
  deepStudy: string;
  whatYouMightMiss?: StudyTitleExplanation[];
  teachings?: StudyTitleExplanation[];
  characters?: StudyCharacter[];
  timeline?: StudyTimelineItem[];
  places?: StudyPlace[];
  relatedPassages?: StudyRelatedPassage[];
  liveIt?: string[];
  prayerFocus?: string;
  personalWord?: string;
  reflectionQuestions?: StudyReflectionQuestion[];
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
  planTheme?: string;
  planFocus?: string;
  defaultMode?: 'summary' | 'deep';
  onJumpReference?: (ref: string) => void;
  onJumpTarget?: (bookName: string, chapter: number, verse: number, label?: string) => void;
  onStudyLoaded?: (study: BibleStudyData | null, lang: 'fr' | 'mg' | 'en') => void;
  compact?: boolean;
}

const CACHE_KEY = 'ese_bible_study_cache_v2';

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
    const keys = Object.keys(map);
    if (keys.length > 30) {
      keys
        .sort((a, b) => (map[a].generatedAt || 0) - (map[b].generatedAt || 0))
        .slice(0, keys.length - 30)
        .forEach((k) => delete map[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function formatStudyMarkdown(
  study: BibleStudyData,
  reference: string,
  qaHistory: { q: string; a: string }[]
): string {
  const parts: string[] = [`# ${reference}`];
  if (study.summary) parts.push('', study.summary);
  if (study.deepStudy) parts.push('', '## Étude approfondie', study.deepStudy);
  if (study.whatYouMightMiss?.length) {
    parts.push(
      '',
      '## Éclairages précieux',
      ...study.whatYouMightMiss.map((i) => `- **${i.title}** : ${i.explanation}`)
    );
  }
  if (study.teachings?.length) {
    parts.push(
      '',
      '## Enseignements clés',
      ...study.teachings.map((i) => `- **${i.title}** : ${i.explanation}`)
    );
  }
  if (study.characters?.length) {
    parts.push(
      '',
      '## Personnages',
      ...study.characters.map(
        (c) => `- **${c.name}**${c.role ? ` (${c.role})` : ''} : ${c.description}`
      )
    );
  }
  if (study.timeline?.length) {
    parts.push(
      '',
      '## Chronologie',
      ...study.timeline.map((t, i) => `${i + 1}. **${t.label}** — ${t.description}`)
    );
  }
  if (study.places?.length) {
    parts.push('', '## Lieux', ...study.places.map((p) => `- **${p.name}** : ${p.description}`));
  }
  if (study.relatedPassages?.length) {
    parts.push(
      '',
      '## Passages liés',
      ...study.relatedPassages.map((r) => `- **${r.reference}** : ${r.note}`)
    );
  }
  if (study.themes?.length) parts.push('', `**Thèmes :** ${study.themes.join(', ')}`);
  if (study.keyVerses?.length) parts.push(`**Versets parallèles :** ${study.keyVerses.join(', ')}`);
  if (study.liveIt?.length) {
    parts.push('', '## Applications pratiques', ...study.liveIt.map((l) => `- ${l}`));
  } else if (study.application) {
    parts.push('', '## Application', study.application);
  }
  if (study.prayer) parts.push('', '## Prière', study.prayer);
  if (qaHistory.length > 0) {
    parts.push(
      '',
      '## Questions & Réponses',
      ...qaHistory.flatMap((qa) => [`**Q :** ${qa.q}`, `**R :** ${qa.a}`, ''])
    );
  }
  return parts.join('\n').trim();
}

export function BibleStudySheet({
  reference,
  passageText = '',
  stepNumber = 2,
  planTheme = '',
  planFocus = '',
  defaultMode = 'summary',
  onJumpReference,
  onJumpTarget,
  onStudyLoaded,
  compact = false,
}: BibleStudySheetProps) {
  const { language: appLang } = useLanguage();
  const [lang, setLang] = useState<'fr' | 'mg' | 'en'>(appLang === 'mg' ? 'mg' : 'fr');
  const [mode, setMode] = useState<'summary' | 'deep'>(defaultMode);
  const [study, setStudy] = useState<BibleStudyData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Follow-up Q&A ("Demander sur ce passage")
  const [qaOpen, setQaOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [copiedQaIdx, setCopiedQaIdx] = useState<number | null>(null);
  const reqIdRef = useRef(0);

  const themeSlug = planTheme.trim().toLowerCase().slice(0, 40);
  const cacheKey = `${reference.trim().toLowerCase()}__${lang}${themeSlug ? `__${themeSlug}` : ''}`;

  const emitLoaded = useCallback(
    (data: BibleStudyData | null) => {
      onStudyLoaded?.(data, lang);
    },
    [onStudyLoaded, lang]
  );

  const fetchStudy = useCallback(
    async (force = false) => {
      if (!reference.trim()) return;
      if (!force) {
        const cached = readCache(cacheKey);
        if (cached) {
          setStudy(cached);
          emitLoaded(cached);
          setError('');
          return;
        }
      }

      const reqId = ++reqIdRef.current;
      const targetKey = cacheKey;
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
            planTheme: planTheme || undefined,
            planFocus: planFocus || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Impossible de générer l’étude.');
        }
        const next: BibleStudyData = {
          summary: data.summary || '',
          deepStudy: data.deepStudy || '',
          whatYouMightMiss: Array.isArray(data.whatYouMightMiss) ? data.whatYouMightMiss : [],
          teachings: Array.isArray(data.teachings) ? data.teachings : [],
          characters: Array.isArray(data.characters) ? data.characters : [],
          timeline: Array.isArray(data.timeline) ? data.timeline : [],
          places: Array.isArray(data.places) ? data.places : [],
          relatedPassages: Array.isArray(data.relatedPassages) ? data.relatedPassages : [],
          liveIt: Array.isArray(data.liveIt) ? data.liveIt : [],
          prayerFocus: data.prayerFocus || data.prayer || '',
          personalWord: data.personalWord || '',
          reflectionQuestions: Array.isArray(data.reflectionQuestions)
            ? data.reflectionQuestions
            : [],
          who: Array.isArray(data.who) ? data.who : [],
          where: Array.isArray(data.where) ? data.where : [],
          themes: Array.isArray(data.themes) ? data.themes : [],
          keyVerses: Array.isArray(data.keyVerses) ? data.keyVerses : [],
          application: data.application || '',
          prayer: data.prayer || '',
        };
        writeCache(targetKey, next);
        if (reqId === reqIdRef.current) {
          setStudy(next);
          emitLoaded(next);
        }
      } catch (err) {
        if (reqId === reqIdRef.current) {
          setError(formatClientAiError(err, lang));
        }
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [reference, passageText, mode, lang, planTheme, planFocus, cacheKey, emitLoaded]
  );

  useEffect(() => {
    const cached = readCache(cacheKey);
    if (cached) {
      setStudy(cached);
      emitLoaded(cached);
      setError('');
    } else {
      setStudy(null);
      emitLoaded(null);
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
          a: formatClientAiError(err, lang),
        },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  const canJump = Boolean(onJumpTarget || onJumpReference);

  const handleOpenRelated = (rp: StudyRelatedPassage) => {
    if (onJumpTarget) {
      onJumpTarget(rp.bookName, rp.chapter, rp.verse, rp.reference);
    } else if (onJumpReference) {
      onJumpReference(rp.reference);
    }
  };

  const hasDeepSections = Boolean(
    study &&
      ((study.whatYouMightMiss && study.whatYouMightMiss.length > 0) ||
        (study.teachings && study.teachings.length > 0) ||
        (study.characters && study.characters.length > 0) ||
        (study.timeline && study.timeline.length > 0) ||
        (study.places && study.places.length > 0) ||
        (study.relatedPassages && study.relatedPassages.length > 0) ||
        (study.liveIt && study.liveIt.length > 0))
  );

  const labels = {
    stepTitle:
      lang === 'fr'
        ? 'Comprendre ce passage'
        : lang === 'mg'
          ? 'Fahatakarana ity andalan-teny ity'
          : 'Understand this passage',
    refresh: lang === 'fr' ? 'Actualiser' : lang === 'mg' ? 'Havaozina' : 'Refresh',
    subtitle:
      lang === 'fr'
        ? `Résumé, éclairages, personnages, chronologie et passages liés (${reference}).`
        : lang === 'mg'
          ? `Famintinana, fanazavana, olona, filaharana ary andininy mifandraika (${reference}).`
          : `Summary, insights, characters, timeline & cross-references (${reference}).`,
    summary: lang === 'fr' ? 'Résumé' : lang === 'mg' ? 'Famintinana' : 'Summary',
    deep: lang === 'fr' ? 'Étude approfondie' : lang === 'mg' ? 'Fandalinana lalina' : 'Deep Study',
    miss:
      lang === 'fr'
        ? 'Ce que vous pourriez manquer'
        : lang === 'mg'
          ? 'Zavatra mety tsy ho voamarika'
          : 'What you might miss',
    teachings:
      lang === 'fr'
        ? 'Ce que ce chapitre enseigne'
        : lang === 'mg'
          ? 'Ny fampianaran’ity toko ity'
          : 'What this chapter teaches',
    characters: lang === 'fr' ? 'Personnages' : lang === 'mg' ? 'Olona voatonona' : 'Characters',
    timeline: lang === 'fr' ? 'Chronologie' : lang === 'mg' ? 'Filaharan-javatra' : 'Timeline',
    places: lang === 'fr' ? 'Lieux' : lang === 'mg' ? 'Toerana' : 'Places',
    related:
      lang === 'fr'
        ? 'Passages liés'
        : lang === 'mg'
          ? 'Andininy mifandraika'
          : 'Related passages',
    liveIt: lang === 'fr' ? 'Le vivre' : lang === 'mg' ? 'Fampiharana' : 'Live it',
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
              {labels.stepTitle}
            </h3>
            <button
              type="button"
              onClick={() => fetchStudy(true)}
              disabled={loading}
              title={labels.refresh}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1 text-[10px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              {labels.refresh}
            </button>
          </div>
          <p className="text-xs text-[var(--app-ink-muted)]">{labels.subtitle}</p>
        </div>
      </div>

      {/* Warm Editorial Study Card */}
      <div
        className={`relative min-w-0 space-y-4 rounded-2xl border border-[#E5C9A2] bg-[#FCF7ED] text-[#2C2318] shadow-xs dark:border-[#5D4830] dark:bg-[#1E1913] dark:text-[#F0E6D8] ${
          compact ? 'p-3.5' : 'p-4 sm:p-5'
        }`}
      >
        {/* Language & Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-black/5 p-0.5 text-xs dark:bg-white/10">
            {(['fr', 'mg', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`cursor-pointer rounded-full px-3 py-1 font-semibold transition ${
                  lang === code
                    ? 'bg-white text-[#9A4D0D] shadow-xs dark:bg-[#2F261C] dark:text-[#E5B076]'
                    : 'text-[#6B5A45] dark:text-[#BBA78E]'
                }`}
              >
                {code === 'fr' ? 'Français' : code === 'mg' ? 'Malagasy' : 'English'}
              </button>
            ))}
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
              {labels.summary}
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
              {labels.deep}
            </button>
          </div>

          {study && (
            <SpeakButton
              text={mode === 'summary' ? study.summary : study.deepStudy || study.summary}
              language={lang}
              label={lang === 'fr' ? 'Écouter' : lang === 'mg' ? 'Henoy' : 'Listen'}
              stopLabel={lang === 'fr' ? 'Arrêter' : lang === 'mg' ? 'Ajanony' : 'Stop'}
              className="ml-auto"
            />
          )}
        </div>

        {/* Loading / Error / Study Content */}
        {loading && !study ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-[#7A6144] dark:text-[#C5B096]">
            <Loader2 className="h-5 w-5 animate-spin text-[#9A4D0D]" />
            <span>
              {lang === 'fr'
                ? 'Préparation de l’étude approfondie et mise en cache hors ligne…'
                : lang === 'mg'
                  ? 'Fanomanana ny fandalinana lalina sy fitahirizana tsy mila aterineto…'
                  : 'Preparing deep study guide and caching offline…'}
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
          <div className="space-y-5">
            {/* Lead Summary / Deep Overview */}
            <div className="space-y-2.5 text-[14.5px] leading-[1.7] text-[#2C2318] dark:text-[#EFE5D7]">
              {(mode === 'summary' ? study.summary : study.deepStudy || study.summary)
                .split(/\n+/)
                .filter(Boolean)
                .map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
            </div>

            {/* DEEP MODE: Full structured Ethan-style parcours */}
            {mode === 'deep' && hasDeepSections ? (
              <div className="space-y-5 border-t border-[#E5C9A2] pt-4 dark:border-[#5D4830]">
                {/* Ce que vous pourriez manquer */}
                {study.whatYouMightMiss && study.whatYouMightMiss.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#9A4D0D] dark:text-[#E5B076]">
                      <Sparkles className="h-3.5 w-3.5" />
                      {labels.miss}
                    </h4>
                    <div className="space-y-2.5">
                      {study.whatYouMightMiss.map((item, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[#E5C9A2] bg-white/85 p-3 dark:border-[#5D4830] dark:bg-white/5"
                        >
                          <p className="text-xs font-bold text-[#6E3608] dark:text-[#F0C896]">
                            {item.title}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A2F22] dark:text-[#E7DAC8]">
                            {item.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Ce que ce chapitre enseigne */}
                {study.teachings && study.teachings.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#9A4D0D] dark:text-[#E5B076]">
                      <Lightbulb className="h-3.5 w-3.5" />
                      {labels.teachings}
                    </h4>
                    <div className="space-y-2.5">
                      {study.teachings.map((item, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[#E5C9A2] bg-white/85 p-3 dark:border-[#5D4830] dark:bg-white/5"
                        >
                          <p className="text-xs font-bold text-[#2C2318] dark:text-[#F5EBDC]">
                            {item.title}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A2F22] dark:text-[#E7DAC8]">
                            {item.explanation}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Personnages */}
                {study.characters && study.characters.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#3B6D8C] dark:text-[#8DC4E6]">
                      <User className="h-3.5 w-3.5" />
                      {labels.characters}
                    </h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {study.characters.map((ch, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[#D4E2EB] bg-white/90 p-3 dark:border-[#394D5C] dark:bg-white/5"
                        >
                          <p className="text-xs font-bold text-[#1E3A5F] dark:text-[#BCE0F5]">
                            {ch.name}{' '}
                            {ch.role && (
                              <span className="font-normal text-[#6B5A45] dark:text-[#BCA992]">
                                — {ch.role}
                              </span>
                            )}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A2F22] dark:text-[#E7DAC8]">
                            {ch.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Chronologie */}
                {study.timeline && study.timeline.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#7B6244] dark:text-[#CEB28E]">
                      <Clock className="h-3.5 w-3.5" />
                      {labels.timeline}
                    </h4>
                    <ol className="space-y-2 border-l-2 border-[#DEC49E] pl-3.5 dark:border-[#5D4830]">
                      {study.timeline.map((step, i) => (
                        <li key={i} className="relative space-y-0.5">
                          <span className="absolute -left-[19px] top-1.5 h-2 w-2 rounded-full bg-[#9A4D0D]" />
                          <p className="text-xs font-bold text-[#2C2318] dark:text-[#F5EBDC]">
                            {step.label}
                          </p>
                          <p className="text-xs leading-relaxed text-[#4B3D2C] dark:text-[#DECBB3]">
                            {step.description}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}

                {/* Lieux */}
                {study.places && study.places.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#C4532A] dark:text-[#F09A7A]">
                      <MapPin className="h-3.5 w-3.5" />
                      {labels.places}
                    </h4>
                    <div className="space-y-2">
                      {study.places.map((pl, i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-[#E5C9A2] bg-white/85 p-3 dark:border-[#5D4830] dark:bg-white/5"
                        >
                          <p className="text-xs font-bold text-[#7A3519] dark:text-[#F4B49B]">
                            {pl.name}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A2F22] dark:text-[#E7DAC8]">
                            {pl.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Passages liés (clickable into the Bible!) */}
                {study.relatedPassages && study.relatedPassages.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[var(--app-accent)]">
                      <Link2 className="h-3.5 w-3.5" />
                      {labels.related}
                    </h4>
                    <div className="space-y-2">
                      {study.relatedPassages.map((rp, i) => (
                        <button
                          key={`${rp.reference}-${i}`}
                          type="button"
                          disabled={!canJump}
                          onClick={() => handleOpenRelated(rp)}
                          className="block w-full cursor-pointer rounded-xl border border-[var(--app-accent)]/30 bg-white/90 p-3 text-left transition hover:border-[var(--app-accent)] disabled:cursor-default dark:bg-white/5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[var(--app-accent)]">
                              {rp.reference}
                            </span>
                            {canJump && (
                              <span className="text-[10px] font-medium text-[#9A4D0D] dark:text-[#E5B076]">
                                {lang === 'fr' ? 'Ouvrir →' : lang === 'mg' ? 'Sokafy →' : 'Open →'}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A2F22] dark:text-[#E7DAC8]">
                            {rp.note}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Le vivre */}
                {study.liveIt && study.liveIt.length > 0 && (
                  <section className="space-y-2.5">
                    <h4 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
                      <Target className="h-3.5 w-3.5" />
                      {labels.liveIt}
                    </h4>
                    <ul className="space-y-2 rounded-xl border border-emerald-600/25 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-[#1F3A2A] dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-100">
                      {study.liveIt.map((act, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            ) : (
              /* SUMMARY MODE (concise overview + quick pills) */
              <>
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
                          disabled={!canJump}
                          className="cursor-pointer rounded-full border border-[var(--app-accent)]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)] hover:bg-[var(--app-accent-soft)] disabled:cursor-default dark:bg-[#2A2218]"
                        >
                          {ref}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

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
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <p className="inline-flex items-center gap-1 font-bold uppercase tracking-[0.08em] text-[#9A4D0D] dark:text-[#E5B076]">
                            <HeartHandshake className="h-3.5 w-3.5" />
                            {lang === 'fr' ? 'Prière' : 'Prayer'}
                          </p>
                          <SpeakButton text={study.prayer} language={lang} />
                        </div>
                        <p className="font-serif italic">{study.prayer}</p>
                      </div>
                    )}
                  </div>
                )}

                {hasDeepSections && (
                  <button
                    type="button"
                    onClick={() => setMode('deep')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#9A4D0D]/12 px-3 py-1.5 text-xs font-semibold text-[#9A4D0D] hover:bg-[#9A4D0D]/20 dark:bg-[#9A4D0D]/25 dark:text-[#F0C896]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {lang === 'fr'
                      ? 'Voir l’étude approfondie complète (éclairages, chronologie, passages liés…)'
                      : lang === 'mg'
                        ? 'Hijery ny fandalinana lalina feno'
                        : 'Open full deep study (insights, timeline, related passages…)'}
                  </button>
                )}
              </>
            )}
          </div>
        ) : null}

        {study && (
          <AiContentActions
            compact
            title={`Étude · ${reference}`}
            sourceLabel="Étude biblique IA"
            content={formatStudyMarkdown(study, reference, qaHistory)}
          />
        )}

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
                  <div className="max-w-[95%] space-y-2 rounded-xl border border-[#E5C9A2] bg-white px-3 py-2 leading-relaxed text-[#2C2318] dark:border-[#5D4830] dark:bg-[#2A2218] dark:text-[#F0E6D8]">
                    <p className="whitespace-pre-line">{item.a}</p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(`${item.q}\n\n${item.a}`);
                            setCopiedQaIdx(i);
                            window.setTimeout(() => setCopiedQaIdx(null), 1600);
                          } catch {
                            // ignore
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E5C9A2] px-2 py-0.5 text-[10.5px] font-medium text-[#7A3F0B] hover:bg-[#FCF7ED] dark:border-[#5D4830] dark:text-[#E5B076] dark:hover:bg-white/5"
                      >
                        {copiedQaIdx === i ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedQaIdx === i ? 'Copié' : 'Copier'}</span>
                      </button>
                    </div>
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
                  {qaLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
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
