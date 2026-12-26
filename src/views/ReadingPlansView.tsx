import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Cloud,
  Eye,
  EyeOff,
  Flame,
  HeartHandshake,
  Loader2,
  MessageSquareText,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { AiReadingPlanWizard } from '../components/AiReadingPlanWizard';
import { BibleAudioBar } from '../components/BibleAudioBar';
import { BibleStudySheet, type BibleStudyData } from '../components/BibleStudySheet';
import { SpeakButton } from '../components/SpeakButton';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiUrl } from '../lib/api';
import { useBackOverlay } from '../lib/backNavigation';
import {
  CANONICAL_BOOKS,
  loadBibleData,
  resolveBookNumberByName,
} from '../lib/bible';
import {
  buildCustomReadingPlan,
  computeReadingStreak,
  getBookMaxChapter,
  getPresetReadingPlans,
  loadReadingPlanProgress,
  saveReadingPlanProgress,
  togglePlanDay,
  type ReadingPlan,
  type ReadingPlanDay,
  type ReadingPlanProgress,
} from '../lib/readingPlans';
import {
  buildNoteKey,
  canSyncReadingPlans,
  deleteReadingPlanInCloud,
  mergeReadingPlanProgress,
  pullReadingPlansFromCloud,
  pushReadingPlanNote,
  pushReadingPlanState,
  type SavedAnswerFeedback,
} from '../lib/readingPlanSync';
import type { ParsedBibleVerse } from '../lib/types';

const HIDE_COMPLETED_KEY = 'ese_hide_completed_plans_v1';
const DAY_NOTES_KEY = 'ese_reading_plan_notes_v1';
const DAY_ANSWERS_KEY = 'ese_reading_plan_answers_v1';
const DAY_FEEDBACK_KEY = 'ese_reading_plan_feedback_v1';

function loadJsonMap<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function saveJsonMap<T>(key: string, map: Record<string, T>): void {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore
  }
}

interface ReadingPlansViewProps {
  onOpenPassage: (bookNumber: number, chapter: number, verse?: number) => void;
}

export function ReadingPlansView({ onOpenPassage }: ReadingPlansViewProps) {
  const { bibles, profile, user, syncMode, updateProfileSettings, showToast } = useWorkspace();
  const presets = useMemo(() => getPresetReadingPlans(), []);
  const [progress, setProgress] = useState<ReadingPlanProgress>(() => loadReadingPlanProgress());
  const [showAiWizard, setShowAiWizard] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customBooks, setCustomBooks] = useState<number[]>([500]); // Jean
  const [customBookSearch, setCustomBookSearch] = useState('');
  const [customDays, setCustomDays] = useState(21);
  const [planViewFilter, setPlanViewFilter] = useState<'all' | 'active'>('all');
  const [otherPlansCollapsed, setOtherPlansCollapsed] = useState(false);
  const [viewFilter, setViewFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const syncedUidRef = useRef<string | null>(null);
  const [hideCompleted, setHideCompleted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HIDE_COMPLETED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [studyDay, setStudyDay] = useState<ReadingPlanDay | null>(null);
  const [previewVerses, setPreviewVerses] = useState<ParsedBibleVerse[]>([]);
  const [previewBookName, setPreviewBookName] = useState('');
  const [previewLang, setPreviewLang] = useState<string>('fr');
  const [previewAudioOpen, setPreviewAudioOpen] = useState(false);
  const [speakingVerse, setSpeakingVerse] = useState<number | null>(null);
  const [dayNotes, setDayNotes] = useState<Record<string, string>>(() =>
    loadJsonMap<string>(DAY_NOTES_KEY)
  );
  const [dayAnswers, setDayAnswers] = useState<Record<string, string[]>>(() =>
    loadJsonMap<string[]>(DAY_ANSWERS_KEY)
  );
  const [dayFeedbacks, setDayFeedbacks] = useState<Record<string, SavedAnswerFeedback>>(() =>
    loadJsonMap<SavedAnswerFeedback>(DAY_FEEDBACK_KEY)
  );
  const [activeStudyData, setActiveStudyData] = useState<BibleStudyData | null>(null);
  const [activeStudyLang, setActiveStudyLang] = useState<'fr' | 'mg' | 'en'>('fr');
  const [checkingAnswers, setCheckingAnswers] = useState(false);

  useBackOverlay('plans-ai-wizard', showAiWizard, 75, () => setShowAiWizard(false));
  useBackOverlay('plans-custom-modal', showCustomModal, 70, () => setShowCustomModal(false));
  useBackOverlay('plans-study-day', Boolean(studyDay), 65, () => {
    setPreviewAudioOpen(false);
    setStudyDay(null);
  });

  const cloudReady = syncMode === 'firebase' && canSyncReadingPlans(user?.uid);

  const syncPullAndMerge = async (manual = false) => {
    if (!cloudReady || !user?.uid) return;
    setSyncingCloud(true);
    try {
      const cloud = await pullReadingPlansFromCloud(user.uid);
      if (cloud) {
        setProgress((prev) => {
          const merged = mergeReadingPlanProgress(prev, cloud);
          saveReadingPlanProgress(merged);
          return merged;
        });
        setDayNotes((prev) => {
          const merged = { ...cloud.notes, ...prev };
          saveJsonMap(DAY_NOTES_KEY, merged);
          return merged;
        });
        setDayAnswers((prev) => {
          const merged = { ...cloud.answers, ...prev };
          saveJsonMap(DAY_ANSWERS_KEY, merged);
          return merged;
        });
        setDayFeedbacks((prev) => {
          const merged = { ...cloud.feedbacks, ...prev };
          saveJsonMap(DAY_FEEDBACK_KEY, merged);
          return merged;
        });
        if (manual) {
          showToast('Plans, notes et progression synchronisés.');
        }
      }
    } finally {
      setSyncingCloud(false);
    }
  };

  useEffect(() => {
    if (!cloudReady || !user?.uid) return;
    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;
    void syncPullAndMerge(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudReady, user?.uid]);

  const allPlans = useMemo(
    () => [...presets, ...progress.customPlans],
    [presets, progress.customPlans]
  );

  const completedPlanIds = useMemo(() => {
    const s = new Set<string>();
    for (const p of allPlans) {
      const done = (progress.completedDaysByPlan[p.id] || []).length;
      if (done >= p.durationDays && p.durationDays > 0) s.add(p.id);
    }
    return s;
  }, [allPlans, progress.completedDaysByPlan]);

  const displayedPlans = useMemo(() => {
    const base = hideCompleted ? allPlans.filter((p) => !completedPlanIds.has(p.id)) : allPlans;
    if (planViewFilter === 'active') {
      const onlyActive = base.filter((p) => p.id === progress.activePlanId);
      return onlyActive.length > 0 ? onlyActive : allPlans.filter((p) => p.id === progress.activePlanId);
    }
    return base;
  }, [allPlans, hideCompleted, completedPlanIds, planViewFilter, progress.activePlanId]);

  const otherPlansCount = useMemo(
    () => displayedPlans.filter((p) => p.id !== progress.activePlanId).length,
    [displayedPlans, progress.activePlanId]
  );

  const filteredCustomBooks = useMemo(() => {
    const q = customBookSearch.trim().toLowerCase();
    if (!q) return CANONICAL_BOOKS;
    return CANONICAL_BOOKS.filter((b) => b.longName.toLowerCase().includes(q));
  }, [customBookSearch]);

  const selectedCustomChaptersTotal = useMemo(
    () => customBooks.reduce((sum, bn) => sum + getBookMaxChapter(bn), 0),
    [customBooks]
  );

  const toggleCustomBook = (bookNumber: number) => {
    setCustomBooks((prev) => {
      if (prev.includes(bookNumber)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== bookNumber);
      }
      return [...prev, bookNumber].sort((a, b) => a - b);
    });
  };

  const toggleHideCompleted = () => {
    setHideCompleted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_COMPLETED_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const openStudyForDay = async (dayObj: ReadingPlanDay) => {
    setStudyDay(dayObj);
    setActiveStudyData(null);
    setPreviewVerses([]);
    setPreviewAudioOpen(false);
    setSpeakingVerse(null);
    const first = dayObj.passages[0];
    if (!first) return;
    setPreviewBookName(first.label.replace(/\s+\d+$/, ''));
    const favBible = bibles.find((b) => b.isFavorite) || bibles[0];
    if (!favBible) return;
    setPreviewLang(favBible.language || 'fr');
    try {
      const loaded = await loadBibleData(favBible.id);
      if (loaded) {
        const bk = loaded.books.find((b) => b.bookNumber === first.bookNumber);
        if (bk) setPreviewBookName(bk.longName);
        const verses = loaded.verses.filter(
          (v) => v.bookNumber === first.bookNumber && v.chapter === first.chapter
        );
        setPreviewVerses(verses);
      }
    } catch {
      // keep preview empty gracefully
    }
  };

  const noteKeyFor = (planId: string, day: number) => buildNoteKey(planId, day);

  const handleUpdateDayNote = (planId: string, day: number, value: string) => {
    const key = noteKeyFor(planId, day);
    setDayNotes((prev) => {
      const next = { ...prev, [key]: value };
      saveJsonMap(DAY_NOTES_KEY, next);
      return next;
    });
  };

  const handleUpdateAnswer = (planId: string, day: number, qIdx: number, value: string) => {
    const key = noteKeyFor(planId, day);
    setDayAnswers((prev) => {
      const current = [...(prev[key] || [])];
      current[qIdx] = value;
      const next = { ...prev, [key]: current };
      saveJsonMap(DAY_ANSWERS_KEY, next);
      return next;
    });
  };

  const persistDayEntryToCloud = (planId: string, day: number) => {
    if (!cloudReady || !user?.uid) return;
    const key = noteKeyFor(planId, day);
    const fb = dayFeedbacks[key];
    void pushReadingPlanNote(user.uid, planId, day, {
      note: dayNotes[key] ?? '',
      answers: dayAnswers[key] ?? [],
      feedbacks: fb?.feedbacks ?? [],
      encouragement: fb?.encouragement ?? '',
    });
  };

  const handleJumpByRefString = (refStr: string) => {
    const m = refStr.trim().match(/^([1-3]?\s?[A-Za-zÀ-ÿ\s]+?)\s+(\d+)(?:[:.,\s]+(\d+))?/);
    if (m) {
      const bn = resolveBookNumberByName(m[1].trim(), -1);
      if (bn < 1000) {
        setPreviewAudioOpen(false);
        setStudyDay(null);
        onOpenPassage(bn, Math.max(1, Number(m[2]) || 1), Math.max(1, Number(m[3]) || 1));
        return;
      }
    }
    showToast(`Référence « ${refStr} » non reconnue automatiquement.`);
  };

  const handleJumpByTarget = (bookName: string, chapterNum: number, verseNum: number) => {
    const bn = resolveBookNumberByName(bookName, -1);
    if (bn < 1000) {
      setPreviewAudioOpen(false);
      setStudyDay(null);
      onOpenPassage(bn, chapterNum, verseNum);
    } else {
      handleJumpByRefString(`${bookName} ${chapterNum}:${verseNum}`);
    }
  };

  const handleVerifyAnswers = async () => {
    if (!studyDay || !activeStudyData?.reflectionQuestions?.length || checkingAnswers) return;
    const key = noteKeyFor(activePlan.id, studyDay.day);
    const answers = dayAnswers[key] || [];
    const qs = activeStudyData.reflectionQuestions;
    setCheckingAnswers(true);
    try {
      const res = await fetch(apiUrl('/api/ai/bible-study'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: studyDay.passages.map((p) => p.label).join(', ') || studyDay.title,
          passageText: previewVerses.map((v) => `${v.verse} ${v.text}`).join(' ').slice(0, 5000),
          language: activeStudyLang,
          planTheme: activePlan.name,
          reviewAnswers: qs.map((q, idx) => ({
            question: q.question,
            answer: (answers[idx] || '').trim(),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Impossible de vérifier les réponses.');
      const fb: SavedAnswerFeedback = {
        feedbacks: Array.isArray(data.feedbacks) ? data.feedbacks : [],
        encouragement: String(data.encouragement || ''),
      };
      setDayFeedbacks((prev) => {
        const next = { ...prev, [key]: fb };
        saveJsonMap(DAY_FEEDBACK_KEY, next);
        return next;
      });
      if (cloudReady && user?.uid) {
        void pushReadingPlanNote(user.uid, activePlan.id, studyDay.day, {
          note: dayNotes[key] ?? '',
          answers: answers.map((a) => String(a ?? '')),
          feedbacks: fb.feedbacks,
          encouragement: fb.encouragement,
        });
      }
      showToast('Vos réponses ont été relues avec bienveillance.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Connexion requise pour vérifier vos réponses.'
      );
    } finally {
      setCheckingAnswers(false);
    }
  };

  const activePlan = useMemo(
    () => allPlans.find((p) => p.id === progress.activePlanId) || allPlans[0],
    [allPlans, progress.activePlanId]
  );

  const completedSet = useMemo(
    () => new Set(progress.completedDaysByPlan[activePlan.id] || []),
    [progress.completedDaysByPlan, activePlan.id]
  );

  const streak = useMemo(() => computeReadingStreak(progress.checkDates), [progress.checkDates]);
  const completedCount = completedSet.size;
  const pct = Math.round((completedCount / Math.max(1, activePlan.durationDays)) * 100);
  const chaptersRead = useMemo(() => {
    let total = 0;
    for (const d of activePlan.days) {
      if (completedSet.has(d.day)) total += d.passages.length;
    }
    return total;
  }, [activePlan.days, completedSet]);

  const nextUnreadDay = useMemo(
    () => activePlan.days.find((d) => !completedSet.has(d.day)) || activePlan.days[0],
    [activePlan.days, completedSet]
  );

  const visibleDays = useMemo(() => {
    const filtered = activePlan.days.filter((d) => {
      if (viewFilter === 'done') return completedSet.has(d.day);
      if (viewFilter === 'todo') return !completedSet.has(d.day);
      return true;
    });
    return filtered.slice(0, 90);
  }, [activePlan.days, completedSet, viewFilter]);

  const selectPlan = (planId: string) => {
    const next = { ...progress, activePlanId: planId };
    setProgress(next);
    saveReadingPlanProgress(next);
    const chosen = allPlans.find((p) => p.id === planId);
    if (cloudReady && user?.uid && chosen) {
      void pushReadingPlanState(
        user.uid,
        chosen,
        true,
        next.completedDaysByPlan[chosen.id] || [],
        next.checkDates
      );
    }
  };

  const handleToggleDay = (day: number) => {
    setProgress((prev) => {
      const next = togglePlanDay(prev, activePlan.id, day);
      if (cloudReady && user?.uid) {
        void pushReadingPlanState(
          user.uid,
          activePlan,
          next.activePlanId === activePlan.id,
          next.completedDaysByPlan[activePlan.id] || [],
          next.checkDates
        );
      }
      return next;
    });
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (customBooks.length === 0) return;
    const newPlan = buildCustomReadingPlan(customName, customBooks, customDays);
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: newPlan.id,
      customPlans: [...progress.customPlans, newPlan],
    };
    setProgress(next);
    saveReadingPlanProgress(next);
    if (cloudReady && user?.uid) {
      void pushReadingPlanState(user.uid, newPlan, true, [], next.checkDates);
    }
    setCustomName('');
    setCustomBookSearch('');
    setShowCustomModal(false);
  };

  const handleDeleteCustom = (planId: string) => {
    const remaining = progress.customPlans.filter((p) => p.id !== planId);
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: progress.activePlanId === planId ? presets[0].id : progress.activePlanId,
      customPlans: remaining,
    };
    setProgress(next);
    saveReadingPlanProgress(next);
    if (cloudReady && user?.uid) {
      void deleteReadingPlanInCloud(user.uid, planId);
    }
  };

  const handleAiPlanCreated = (newPlan: ReadingPlan, usedFallback: boolean) => {
    const next: ReadingPlanProgress = {
      ...progress,
      activePlanId: newPlan.id,
      customPlans: [newPlan, ...progress.customPlans],
    };
    setProgress(next);
    saveReadingPlanProgress(next);
    if (cloudReady && user?.uid) {
      void pushReadingPlanState(user.uid, newPlan, true, [], next.checkDates);
    }
    showToast(
      usedFallback
        ? `Plan « ${newPlan.name} » créé (sélection biblique hors ligne).`
        : `Plan IA « ${newPlan.name} » créé avec succès.`
    );
  };

  const handleRequestNotifPermission = async () => {
    if (typeof Notification === 'undefined') {
      showToast('Rappel affiché dans l’application (notifications système non disponibles).');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === 'granted') {
      showToast('Notifications quotidiennes activées.');
    }
  };

  return (
    <div className="min-w-0 max-w-full space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--app-gold)]">
            Discipline & constance
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[var(--app-ink)] sm:text-4xl">
            Plans de lecture biblique
          </h1>
          <p className="mt-1 text-xs text-[var(--app-ink-muted)] sm:text-sm">
            Suivez votre parcours jour après jour avec ouverture directe dans la Bible et série de fidélité.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {cloudReady && (
            <button
              type="button"
              disabled={syncingCloud}
              onClick={() => void syncPullAndMerge(true)}
              title="Synchroniser avec le cloud"
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)] disabled:opacity-60"
            >
              {syncingCloud ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--app-accent)]" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-[var(--app-accent)]" />
              )}
              <span className="hidden sm:inline">Sync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAiWizard(true)}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#C46B20] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#AA5A18]"
          >
            <Sparkles className="h-4 w-4" />
            Plan assisté IA
          </button>
          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3.5 text-xs font-medium text-[var(--app-ink)] hover:border-[var(--app-border-strong)]"
          >
            <Plus className="h-4 w-4" />
            Par livre
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Trophy className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Progression
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {pct}%
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
            <div className="h-full rounded-full bg-[var(--app-accent)] transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série active
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {streak} j
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Jours consécutifs</p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Jours accomplis
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {completedCount}/{activePlan.durationDays}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Sur ce plan</p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[11px] font-medium text-[var(--app-ink-muted)]">
            <BookOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            Chapitres lus
          </div>
          <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {chaptersRead}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--app-ink-muted)]">Validés</p>
        </div>
      </div>

      {/* Daily Reading Plan Reminder */}
      {profile && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <Bell className="h-4 w-4 shrink-0 text-[var(--app-gold)]" />
            <div className="min-w-0">
              <p className="font-semibold text-[var(--app-ink)]">
                Rappel quotidien du plan actif
              </p>
              <p className="truncate text-[11px] text-[var(--app-ink-muted)]">
                {profile.reminderReadingEnabled
                  ? `Activé chaque jour à ${profile.reminderReadingTime || '20:30'} pour « ${activePlan.name} »`
                  : 'Recevez un rappel doux chaque jour à l’heure qui vous convient.'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <input
              type="time"
              aria-label="Heure du rappel quotidien"
              value={profile.reminderReadingTime || '20:30'}
              onChange={(e) => {
                void updateProfileSettings({
                  reminderReadingTime: e.target.value || '20:30',
                });
              }}
              className="h-8 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 text-xs tabular-nums text-[var(--app-ink)]"
            />
            <button
              type="button"
              onClick={() => {
                const nextEnabled = !profile.reminderReadingEnabled;
                void updateProfileSettings({ reminderReadingEnabled: nextEnabled });
                showToast(
                  nextEnabled
                    ? `Rappel quotidien activé à ${profile.reminderReadingTime || '20:30'}.`
                    : 'Rappel quotidien désactivé.'
                );
              }}
              className={`h-8 cursor-pointer rounded-lg px-3 text-[11px] font-semibold transition ${
                profile.reminderReadingEnabled
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink)] hover:border-[var(--app-accent)]'
              }`}
            >
              {profile.reminderReadingEnabled ? 'Activé' : 'Activer'}
            </button>
            {profile.reminderReadingEnabled && notifPerm === 'default' && (
              <button
                type="button"
                onClick={() => void handleRequestNotifPermission()}
                className="h-8 cursor-pointer rounded-lg border border-[var(--app-gold)]/50 bg-[var(--app-gold)]/10 px-2.5 text-[11px] font-medium text-[var(--app-ink)]"
              >
                Autoriser notif.
              </button>
            )}
          </div>
        </div>
      )}

      {/* Plan Selector Header + Active Filter + Collapse Other Plans + Hide Completed */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
            Mes parcours ({displayedPlans.length}/{allPlans.length})
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setPlanViewFilter('all');
                  setOtherPlansCollapsed(false);
                }}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 font-medium transition ${
                  planViewFilter === 'all'
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                }`}
              >
                Tous
              </button>
              <button
                type="button"
                onClick={() => setPlanViewFilter('active')}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 font-medium transition ${
                  planViewFilter === 'active'
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                    : 'text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                }`}
              >
                Plan actif
              </button>
            </div>
            {planViewFilter === 'all' && otherPlansCount > 0 && (
              <button
                type="button"
                onClick={() => setOtherPlansCollapsed((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                {otherPlansCollapsed ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    Voir autres ({otherPlansCount})
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    Réduire autres
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={toggleHideCompleted}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                hideCompleted
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)]'
              }`}
            >
              {hideCompleted ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {hideCompleted
                ? `Voir terminés (${completedPlanIds.size})`
                : `Masquer terminés${completedPlanIds.size > 0 ? ` (${completedPlanIds.size})` : ''}`}
            </button>
          </div>
        </div>

        {displayedPlans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-xs text-[var(--app-ink-muted)]">
            Tous vos plans affichés sont terminés ! Cliquez sur « Voir terminés » ou créez un nouveau plan IA.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(otherPlansCollapsed && planViewFilter === 'all'
              ? displayedPlans.filter((p) => p.id === activePlan.id)
              : displayedPlans
            ).map((p) => {
              const isSelected = p.id === activePlan.id;
              const done = (progress.completedDaysByPlan[p.id] || []).length;
              const pPct = Math.round((done / Math.max(1, p.durationDays)) * 100);
              const isFinished = done >= p.durationDays;
              return (
                <div
                  key={p.id}
                  onClick={() => selectPlan(p.id)}
                  className={`min-w-0 cursor-pointer rounded-xl border p-3.5 transition ${
                    isSelected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]/30'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {isSelected && (
                        <span className="mb-1 inline-block rounded-full bg-[var(--app-accent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--app-accent-fg)]">
                          Actif
                        </span>
                      )}
                      <p className="truncate font-serif text-base font-semibold text-[var(--app-ink)]">
                        {p.name}
                      </p>
                    </div>
                    {p.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCustom(p.id);
                        }}
                        className="shrink-0 cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                        aria-label="Supprimer le plan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--app-ink-muted)]">
                    {p.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-[var(--app-ink)]">
                    <span>
                      {done}/{p.durationDays} jours{isFinished ? ' ✓' : ''}
                    </span>
                    <span className={isFinished ? 'text-emerald-600' : 'text-[var(--app-gold)]'}>
                      {pPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Today's Recommended Reading */}
      {nextUnreadDay && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--app-gold)]/40 bg-[var(--app-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-gold)]">
              Prochaine lecture recommandée · Jour {nextUnreadDay.day}
            </p>
            <h2 className="mt-0.5 truncate font-serif text-2xl font-semibold text-[var(--app-ink)]">
              {nextUnreadDay.title}
            </h2>
            {nextUnreadDay.note && (
              <p className="mt-1 text-xs leading-relaxed text-[var(--app-ink-muted)]">
                {nextUnreadDay.note}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openStudyForDay(nextUnreadDay)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#9A4D0D] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#7F3F09]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Étudier ce jour
            </button>
            {nextUnreadDay.passages[0] && (
              <button
                type="button"
                onClick={() =>
                  onOpenPassage(
                    nextUnreadDay.passages[0].bookNumber,
                    nextUnreadDay.passages[0].chapter
                  )
                }
                className="app-accent-btn inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-medium"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Lire
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleDay(nextUnreadDay.day)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3.5 text-xs font-medium text-[var(--app-ink)]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Marquer lu
            </button>
          </div>
        </div>
      )}

      {/* Checklist Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1 text-xs">
          {([
            ['all', 'Tous'],
            ['todo', 'À lire'],
            ['done', 'Lus'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewFilter(id)}
              className={`cursor-pointer rounded-md px-3 py-1 font-medium ${
                viewFilter === id
                  ? 'bg-[var(--app-surface)] text-[var(--app-ink)]'
                  : 'text-[var(--app-ink-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-[var(--app-ink-muted)]">
          Affichage des {visibleDays.length} premiers jours
        </span>
      </div>

      {/* Day-by-Day Checklist */}
      <div className="divide-y divide-[var(--app-border)] overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)]">
        {visibleDays.map((d) => {
          const isDone = completedSet.has(d.day);
          return (
            <div
              key={d.day}
              className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                isDone ? 'opacity-65' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => handleToggleDay(d.day)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
              >
                {isDone ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-[var(--app-border-strong)]" />
                )}
                <div className="min-w-0">
                  <p className={`text-sm font-medium text-[var(--app-ink)] ${isDone ? 'line-through' : ''}`}>
                    <span className="mr-1.5 text-xs font-semibold tabular-nums text-[var(--app-gold)]">
                      J{d.day}
                    </span>
                    {d.title}
                  </p>
                  {d.note && (
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-ink-muted)]">
                      {d.note}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-8 sm:pl-0">
                <button
                  type="button"
                  onClick={() => openStudyForDay(d)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#9A4D0D]/12 px-2.5 py-1 text-[11px] font-semibold text-[#9A4D0D] hover:bg-[#9A4D0D]/22 dark:bg-[#9A4D0D]/25 dark:text-[#F0C896]"
                >
                  <Sparkles className="h-3 w-3" />
                  Étude
                </button>
                {d.passages.slice(0, 3).map((psg) => (
                  <button
                    key={`${d.day}-${psg.bookNumber}-${psg.chapter}`}
                    type="button"
                    onClick={() => onOpenPassage(psg.bookNumber, psg.chapter)}
                    className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                  >
                    {psg.label}
                  </button>
                ))}
                {d.passages.length > 3 && (
                  <span className="self-center text-[11px] text-[var(--app-ink-muted)]">
                    +{d.passages.length - 3}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Plan Modal (Multi-Book Selector) */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <form
            onSubmit={handleCreateCustom}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--app-border)] px-5 py-4">
              <div>
                <h3 className="font-serif text-2xl font-semibold text-[var(--app-ink)]">
                  Créer un plan personnalisé
                </h3>
                <p className="text-[11px] text-[var(--app-ink-muted)]">
                  Choisissez un ou plusieurs livres bibliques à inclure.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="cursor-pointer rounded-lg p-1 text-[var(--app-ink-muted)] hover:bg-[var(--app-bg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="space-y-4">
                <label className="block text-xs">
                  <span className="text-[var(--app-ink-muted)]">Nom du plan</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ex: Évangiles en 30 jours"
                    className="mt-1 min-h-[40px] w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-ink)]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="text-[var(--app-ink-muted)]">
                    Durée (jours) — {selectedCustomChaptersTotal} chapitres sélectionnés (≈{' '}
                    {Math.max(1, Math.ceil(selectedCustomChaptersTotal / Math.max(1, customDays)))}{' '}
                    chap./jour)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={366}
                    value={customDays}
                    onChange={(e) => setCustomDays(Math.max(1, Math.min(366, Number(e.target.value) || 7)))}
                    className="mt-1 min-h-[40px] w-full min-w-0 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm tabular-nums text-[var(--app-ink)]"
                  />
                </label>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--app-ink)]">
                      Livres inclus ({customBooks.length})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setCustomBooks([470, 480, 490, 500])}
                        className="cursor-pointer rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                      >
                        Évangiles
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomBooks(CANONICAL_BOOKS.filter((b) => b.bookNumber < 470).map((b) => b.bookNumber))}
                        className="cursor-pointer rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                      >
                        Ancien Test.
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomBooks(CANONICAL_BOOKS.filter((b) => b.bookNumber >= 470).map((b) => b.bookNumber))}
                        className="cursor-pointer rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink)] hover:border-[var(--app-accent)]"
                      >
                        Nouveau Test.
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomBooks([500])}
                        className="cursor-pointer rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
                      >
                        Réinit.
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-ink-muted)]" />
                    <input
                      type="text"
                      value={customBookSearch}
                      onChange={(e) => setCustomBookSearch(e.target.value)}
                      placeholder="Rechercher un livre…"
                      className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] py-1.5 pl-8 pr-3 text-xs text-[var(--app-ink)]"
                    />
                  </div>

                  <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-2 sm:grid-cols-3">
                    {filteredCustomBooks.map((b) => {
                      const checked = customBooks.includes(b.bookNumber);
                      const chCount = getBookMaxChapter(b.bookNumber);
                      return (
                        <button
                          key={b.bookNumber}
                          type="button"
                          onClick={() => toggleCustomBook(b.bookNumber)}
                          className={`flex min-w-0 cursor-pointer items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                            checked
                              ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                              : 'border-transparent bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-border)]'
                          }`}
                        >
                          <span className="truncate">{b.longName}</span>
                          <span className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--app-ink-muted)]">
                            {chCount}
                            {checked && <Check className="h-3 w-3 text-[var(--app-accent)]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--app-border)] px-5 py-3">
              <span className="text-[11px] text-[var(--app-ink-muted)]">
                {customBooks.length} livre{customBooks.length > 1 ? 's' : ''} · {selectedCustomChaptersTotal} chap.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="cursor-pointer rounded-lg border border-[var(--app-border)] px-4 py-2 text-xs font-medium"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="app-accent-btn cursor-pointer rounded-lg px-4 py-2 text-xs font-medium"
                >
                  Créer le plan
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      {/* Ethan Bible–style 3-Step Daily Study Modal */}
      {studyDay && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          onClick={() => {
            setPreviewAudioOpen(false);
            setStudyDay(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[var(--app-border)] bg-[var(--app-bg)] shadow-2xl sm:rounded-3xl"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A4D0D] dark:text-[#E5B076]">
                  {activePlan.name} · Jour {studyDay.day}/{activePlan.durationDays}
                </p>
                <h2 className="mt-0.5 truncate font-serif text-xl font-bold text-[var(--app-ink)]">
                  {studyDay.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewAudioOpen(false);
                  setStudyDay(null);
                }}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--app-border)] text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable 3-step Body */}
            <div className="min-w-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-5">
              {/* STEP 1: Read the Passage */}
              <section className="space-y-2.5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
                    1
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
                        Lire le passage
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {previewVerses.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPreviewAudioOpen((v) => !v)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                              previewAudioOpen
                                ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                                : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)]'
                            }`}
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                            Audio FR
                          </button>
                        )}
                        {studyDay.passages[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              const p = studyDay.passages[0];
                              setPreviewAudioOpen(false);
                              setStudyDay(null);
                              onOpenPassage(p.bookNumber, p.chapter);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)]"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Ouvrir dans la Bible
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      {studyDay.passages.map((p) => p.label).join(' · ')}
                    </p>
                  </div>
                </div>

                {previewAudioOpen && previewVerses.length > 0 && (
                  <BibleAudioBar
                    open={previewAudioOpen}
                    onClose={() => setPreviewAudioOpen(false)}
                    bookName={previewBookName || 'Passage'}
                    chapter={studyDay.passages[0]?.chapter || 1}
                    language={previewLang}
                    verses={previewVerses}
                    onActiveVerseChange={setSpeakingVerse}
                  />
                )}

                <div className="max-h-56 overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 text-sm leading-relaxed text-[var(--app-ink)]">
                  {previewVerses.length > 0 ? (
                    previewVerses.slice(0, 20).map((v) => (
                      <p
                        key={v.verse}
                        id={`verse-${v.verse}`}
                        className={`rounded px-1 py-0.5 ${
                          speakingVerse === v.verse
                            ? 'bg-[#FDE68A]/70 dark:bg-[#92400E]/40'
                            : ''
                        }`}
                      >
                        <span className="mr-1.5 font-sans text-xs font-bold tabular-nums text-[#9A4D0D]">
                          {v.verse}
                        </span>
                        {v.text}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-[var(--app-ink-muted)]">
                      {studyDay.note || 'Ouvrez ce passage dans votre Bible locale pour lire le chapitre complet.'}
                    </p>
                  )}
                  {previewVerses.length > 20 && (
                    <p className="mt-2 text-center text-[11px] text-[var(--app-ink-muted)]">
                      … ({previewVerses.length - 20} versets suivants dans la Bible complète)
                    </p>
                  )}
                </div>
              </section>

              {/* STEP 2: Understand this Passage (Full structured deep study) */}
              <BibleStudySheet
                reference={studyDay.passages.map((p) => p.label).join(', ') || studyDay.title}
                passageText={previewVerses.map((v) => `${v.verse} ${v.text}`).join(' ')}
                planTheme={activePlan.name}
                planFocus={activePlan.description}
                defaultMode="deep"
                stepNumber={2}
                onJumpReference={handleJumpByRefString}
                onJumpTarget={handleJumpByTarget}
                onStudyLoaded={(data, studyLang) => {
                  setActiveStudyData(data);
                  setActiveStudyLang(studyLang);
                }}
                compact
              />

              {/* STEP 3: Prayer Focus & Personal Word */}
              {(activeStudyData?.prayerFocus || activeStudyData?.personalWord) && (
                <section className="space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
                      3
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
                        Prière & méditation
                      </h3>
                      <p className="text-xs text-[var(--app-ink-muted)]">
                        Emportez ce jour dans votre propre vie.
                      </p>
                    </div>
                  </div>

                  {activeStudyData.prayerFocus && (
                    <div className="rounded-2xl border border-[#E5C9A2] bg-[#FCF7ED] p-4 dark:border-[#5D4830] dark:bg-[#1E1913]">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A4D0D] dark:text-[#E5B076]">
                          <HeartHandshake className="h-3.5 w-3.5" />
                          Prière du jour
                        </p>
                        <SpeakButton
                          text={activeStudyData.prayerFocus}
                          language={activeStudyLang}
                        />
                      </div>
                      <p className="font-serif text-[15px] italic leading-relaxed text-[#2C2318] dark:text-[#F0E6D8]">
                        {activeStudyData.prayerFocus}
                      </p>
                    </div>
                  )}

                  {activeStudyData.personalWord && (
                    <div className="rounded-2xl border border-[var(--app-accent)]/30 bg-[var(--app-surface)] p-4">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--app-accent)]">
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Une parole d’encouragement pour vous
                        </p>
                        <SpeakButton
                          text={activeStudyData.personalWord}
                          language={activeStudyLang}
                        />
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--app-ink)]">
                        {activeStudyData.personalWord}
                      </p>
                      <p className="mt-2 text-[10px] text-[var(--app-ink-muted)]">
                        Encouragement d’étude proposé par l’IA — à soumettre toujours à la prière et à la Parole.
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* STEP 4: Reflect with guided questions & progress */}
              {(() => {
                const key = noteKeyFor(activePlan.id, studyDay.day);
                const questions = activeStudyData?.reflectionQuestions || [];
                const answers = dayAnswers[key] || [];
                const answeredCount = questions.filter((_, i) => (answers[i] || '').trim().length > 0).length;
                const allAnswered = questions.length === 0 || answeredCount >= questions.length;
                const progressPct =
                  questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 100;
                const savedFb = dayFeedbacks[key];
                const isDone = completedSet.has(studyDay.day);

                return (
                  <section className="space-y-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#9A4D0D] text-sm font-bold text-white shadow-xs">
                        {activeStudyData?.prayerFocus || activeStudyData?.personalWord ? 4 : 3}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-lg font-bold text-[var(--app-ink)] sm:text-xl">
                          Réfléchir
                        </h3>
                        <p className="text-xs text-[var(--app-ink-muted)]">
                          {questions.length > 0
                            ? 'Répondez avec vos propres mots — vous pouvez ensuite demander une relecture bienveillante (conservé hors ligne).'
                            : 'Notez ce qui vous a touché aujourd’hui (conservé hors ligne sur cet appareil).'}
                        </p>
                      </div>
                    </div>

                    {questions.length > 0 && (
                      <div className="space-y-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[var(--app-ink)]">
                            Questions de réflexion ({answeredCount}/{questions.length})
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              allAnswered ? 'text-emerald-600' : 'text-[#9A4D0D] dark:text-[#E5B076]'
                            }`}
                          >
                            {progressPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-muted)]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              allAnswered ? 'bg-emerald-600' : 'bg-[#9A4D0D]'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>

                        <div className="space-y-3">
                          {questions.map((qObj, idx) => (
                            <div key={idx} className="space-y-1.5">
                              <p className="text-xs font-semibold leading-snug text-[var(--app-ink)]">
                                {idx + 1}. {qObj.question}
                              </p>
                              {qObj.hint && (
                                <p className="text-[11px] italic text-[var(--app-ink-muted)]">
                                  Indice : {qObj.hint}
                                </p>
                              )}
                              <textarea
                                rows={2}
                                value={answers[idx] || ''}
                                onChange={(e) =>
                                  handleUpdateAnswer(activePlan.id, studyDay.day, idx, e.target.value)
                                }
                                onBlur={() => persistDayEntryToCloud(activePlan.id, studyDay.day)}
                                placeholder="Votre réponse…"
                                className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-2.5 text-xs text-[var(--app-ink)] focus:border-[#9A4D0D] focus:outline-none"
                              />
                              {savedFb?.feedbacks?.[idx] && (
                                <p className="rounded-lg bg-[#FCF7ED] px-3 py-2 text-[11px] leading-relaxed text-[#5C3A10] dark:bg-[#2A2218] dark:text-[#F0C896]">
                                  {savedFb.feedbacks[idx]}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        {savedFb?.encouragement && (
                          <div className="rounded-xl border border-emerald-600/25 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900 dark:bg-emerald-950/25 dark:text-emerald-200">
                            {savedFb.encouragement}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={checkingAnswers || answeredCount === 0}
                            onClick={handleVerifyAnswers}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#9A4D0D]/40 bg-[#9A4D0D]/10 px-3 py-1.5 text-[11px] font-semibold text-[#9A4D0D] hover:bg-[#9A4D0D]/20 disabled:opacity-50 dark:text-[#F0C896]"
                          >
                            {checkingAnswers ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5" />
                            )}
                            Vérifier mes réponses
                          </button>
                          <span className="text-[11px] text-[var(--app-ink-muted)]">
                            {allAnswered
                              ? 'Prêt à terminer !'
                              : 'Répondez à toutes les questions pour terminer cette journée.'}
                          </span>
                        </div>
                      </div>
                    )}

                    <label className="block space-y-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-ink-muted)]">
                        <PenLine className="h-3.5 w-3.5" />
                        Notes libres supplémentaires
                      </span>
                      <textarea
                        rows={2}
                        value={dayNotes[key] || ''}
                        onChange={(e) =>
                          handleUpdateDayNote(activePlan.id, studyDay.day, e.target.value)
                        }
                        onBlur={() => persistDayEntryToCloud(activePlan.id, studyDay.day)}
                        placeholder="Un mot, une promesse ou un pas concret pour aujourd’hui…"
                        className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-xs text-[var(--app-ink)] focus:border-[#9A4D0D] focus:outline-none"
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!isDone && !allAnswered}
                        onClick={() => {
                          const wasDone = completedSet.has(studyDay.day);
                          handleToggleDay(studyDay.day);
                          showToast(
                            wasDone
                              ? `Jour ${studyDay.day} marqué à lire.`
                              : `Jour ${studyDay.day} validé ! Continuez ainsi.`
                          );
                        }}
                        className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full px-5 text-xs font-semibold shadow-xs disabled:cursor-not-allowed disabled:opacity-50 ${
                          isDone
                            ? 'border border-emerald-600/40 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#9A4D0D] text-white hover:bg-[#7F3F09]'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {isDone ? 'Lecture validée ✓' : 'Marquer terminé'}
                      </button>
                    </div>
                  </section>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 4-step AI Wizard (Ethan Bible style) */}
      <AiReadingPlanWizard
        open={showAiWizard}
        onClose={() => setShowAiWizard(false)}
        onCreated={handleAiPlanCreated}
      />
    </div>
  );
}
