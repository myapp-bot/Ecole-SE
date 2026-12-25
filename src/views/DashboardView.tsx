import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  Bell,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Compass,
  Eye,
  EyeOff,
  Feather,
  Flame,
  Headphones,
  Heart,
  ImagePlus,
  MessageSquare,
  Mic,
  Pencil,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ASSETS,
  computeGratitudeStreak,
  formatFrenchDate,
  getDailyVerse,
  GOAL_CATEGORIES,
  PRAYER_STATUS_LABELS,
} from '../lib/constants';
import {
  compressImageFile,
  dashboardHeroImageKey,
  deleteVisualImage,
  loadVisualImage,
  saveVisualImage,
} from '../lib/visualMedia';
import { useHeroBannerPrefs } from '../lib/heroPrefs';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppSection, GoalCategory, JournalTab } from '../lib/types';

interface DashboardViewProps {
  onNavigate: (section: AppSection, journalTab?: JournalTab, bookId?: string) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const {
    profile,
    goals,
    gratitude,
    prayers,
    testimonies,
    books,
    dialogues,
    bibles,
    sermons,
    sermonNotes,
    meditations,
    affirmations,
  } = useWorkspace();
  const { language, t } = useLanguage();
  const verse = getDailyVerse();
  const [heroUrl, setHeroUrl] = useState<string | null>(null);
  const [heroBusy, setHeroBusy] = useState(false);
  const [editingHeroText, setEditingHeroText] = useState(false);
  const [heroTextPrefs, updateHeroTextPrefs, resetHeroTextPrefs] = useHeroBannerPrefs();
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    loadVisualImage(dashboardHeroImageKey()).then((stored) => {
      if (!active || !stored) return;
      objectUrl = URL.createObjectURL(stored.blob);
      setHeroUrl(objectUrl);
    });
    const onHeroChanged = () => {
      loadVisualImage(dashboardHeroImageKey()).then((stored) => {
        if (!active) return;
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
        if (stored) {
          objectUrl = URL.createObjectURL(stored.blob);
          setHeroUrl(objectUrl);
        } else {
          setHeroUrl(null);
        }
      });
    };
    window.addEventListener('ese-hero-bg-updated', onHeroChanged);
    return () => {
      active = false;
      window.removeEventListener('ese-hero-bg-updated', onHeroChanged);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  const handleHeroUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setHeroBusy(true);
    try {
      const compressed = await compressImageFile(file, 1600, 0.82);
      await saveVisualImage(dashboardHeroImageKey(), compressed);
      window.dispatchEvent(new Event('ese-hero-bg-updated'));
    } catch {
      // ignore invalid images
    } finally {
      setHeroBusy(false);
    }
  };

  const handleHeroReset = async () => {
    setHeroBusy(true);
    try {
      await deleteVisualImage(dashboardHeroImageKey());
      window.dispatchEvent(new Event('ese-hero-bg-updated'));
    } finally {
      setHeroBusy(false);
    }
  };

  const activeGoals = goals.filter((g) => g.status === 'active');
  const completedGoalsCount = goals.filter((g) => g.status === 'completed').length;
  const activePrayers = prayers.filter((p) => p.status !== 'answered');
  const answeredPrayers = prayers.filter((p) => p.status === 'answered');
  const streak = computeGratitudeStreak(gratitude.map((g) => g.date));
  const avgGoalProgress =
    activeGoals.length > 0
      ? Math.round(
          activeGoals.reduce((sum, g) => sum + Math.min(100, (g.currentValue / g.targetValue) * 100), 0) /
            activeGoals.length
        )
      : 0;

  const currentReading =
    [...books]
      .filter((b) => b.progressPercent < 100)
      .sort((a, b) => b.progressPercent - a.progressPercent)[0] || books[0];

  const todayFormatted = new Date().toLocaleDateString(language === 'mg' ? 'mg-MG' : 'fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const activeReminders = [
    profile?.reminderPrayerEnabled && {
      label: t.dashboard.prayerLabel,
      time: profile.reminderPrayerTime || '07:30',
    },
    profile?.reminderReadingEnabled && {
      label: t.dashboard.readingLabel,
      time: profile.reminderReadingTime || '20:30',
    },
    profile?.reminderGratitudeEnabled && {
      label: t.dashboard.gratitudeLabel,
      time: profile.reminderGratitudeTime || '21:15',
    },
  ].filter(Boolean) as { label: string; time: string }[];

  const displayName = profile?.displayName?.split(' ')[0] || (language === 'mg' ? 'tonga soa' : 'bienvenue');
  const greetingText = heroTextPrefs.greetingOverride.trim()
    ? heroTextPrefs.greetingOverride
    : `${t.dashboard.greetingPrefix}, ${displayName}.`;
  const subtitleText = heroTextPrefs.subtitleOverride.trim() || verse.encouragement;
  const verseText = heroTextPrefs.verseTextOverride.trim() || verse.text;
  const verseRef = heroTextPrefs.verseRefOverride.trim() || verse.reference;

  return (
    <div className="space-y-8 pb-10">
      {/* Editorial Hero Banner */}
      <section className="group relative flex min-h-[260px] items-end overflow-hidden rounded-xl bg-[#1F242A]">
        <img
          src={heroUrl || ASSETS.heroMorning}
          alt="Table de méditation baignée de lumière matinale"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className={`absolute inset-0 transition-opacity ${
            heroTextPrefs.showText
              ? 'bg-gradient-to-t from-black/82 via-black/48 to-black/15'
              : 'bg-gradient-to-t from-black/25 via-transparent to-black/15'
          }`}
        />
        <input
          ref={heroInputRef}
          type="file"
          accept="image/*"
          onChange={handleHeroUpload}
          className="hidden"
          aria-label={t.dashboard.changeBg}
        />

        {/* Hero Toolbar (Top-Right) */}
        <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 opacity-90 transition-opacity sm:opacity-80 sm:group-hover:opacity-100">
          <button
            type="button"
            onClick={() => updateHeroTextPrefs({ showText: !heroTextPrefs.showText })}
            title={heroTextPrefs.showText ? t.dashboard.hideText : t.dashboard.showText}
            aria-label={heroTextPrefs.showText ? t.dashboard.hideText : t.dashboard.showText}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-black/45 px-2.5 text-[11px] font-medium text-white/95 backdrop-blur-sm hover:bg-black/65"
          >
            {heroTextPrefs.showText ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">
              {heroTextPrefs.showText ? t.common.hide : t.common.show}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEditingHeroText((v) => !v)}
            title={t.dashboard.customizeText}
            aria-label={t.dashboard.customizeText}
            className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium backdrop-blur-sm ${
              editingHeroText
                ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)]'
                : 'bg-black/45 text-white/95 hover:bg-black/65'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.dashboard.customizeText}</span>
          </button>

          {heroUrl && (
            <button
              type="button"
              disabled={heroBusy}
              onClick={handleHeroReset}
              title={t.dashboard.resetBg}
              aria-label={t.dashboard.resetBg}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-black/45 text-white/90 backdrop-blur-sm hover:bg-black/65 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            disabled={heroBusy}
            onClick={() => heroInputRef.current?.click()}
            title={t.dashboard.changeBg}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-black/45 px-2.5 text-[11px] font-medium text-white/95 backdrop-blur-sm hover:bg-black/65 disabled:opacity-50"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{heroBusy ? '…' : t.dashboard.changeBg}</span>
          </button>
        </div>

        {/* Hero Overlay Text */}
        {heroTextPrefs.showText && (
          <div className="relative z-10 flex w-full flex-col justify-between gap-6 p-5 pt-14 sm:p-8 lg:flex-row lg:items-end lg:p-10">
            <div className="min-w-0 max-w-2xl text-white">
              <p className="mb-2 text-xs uppercase tracking-[0.14em] text-white/75 capitalize">
                {todayFormatted}
              </p>
              {heroTextPrefs.showGreeting && (
                <h1 className="mb-3 break-words font-serif text-3xl font-medium leading-[1.12] sm:text-4xl lg:text-[2.65rem]">
                  {greetingText}
                </h1>
              )}
              {heroTextPrefs.showEncouragement && (
                <p className="max-w-xl text-sm leading-relaxed text-white/88 sm:text-[15px]">
                  {subtitleText}
                </p>
              )}
            </div>
            {heroTextPrefs.showVerse && (
              <div className="text-white/95 lg:max-w-sm lg:text-right">
                <p className="mb-1.5 text-xs uppercase tracking-[0.12em] text-[#E2C996]">
                  {t.dashboard.dailyMeditation} · {verseRef}
                </p>
                <p className="font-serif text-xl italic leading-snug">« {verseText} »</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Inline Hero Text Customizer Panel */}
      {editingHeroText && (
        <section className="app-surface space-y-4 rounded-xl p-5 text-xs shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-medium text-[var(--app-ink)]">
              {t.heroPrefs.panelTitle}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetHeroTextPrefs}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--app-border)] px-2.5 text-[11px] font-medium text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t.heroPrefs.resetText}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingHeroText(false)}
                aria-label={t.common.closeMenu}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 border-b border-[var(--app-border)] pb-3">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[var(--app-ink)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showText}
                onChange={(e) => updateHeroTextPrefs({ showText: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showOverlayText}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showGreeting}
                onChange={(e) => updateHeroTextPrefs({ showGreeting: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showGreetingToggle}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showEncouragement}
                onChange={(e) => updateHeroTextPrefs({ showEncouragement: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showEncouragementToggle}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--app-ink-muted)]">
              <input
                type="checkbox"
                checked={heroTextPrefs.showVerse}
                onChange={(e) => updateHeroTextPrefs({ showVerse: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span>{t.heroPrefs.showVerseToggle}</span>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.greetingLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.greetingOverride}
                onChange={(e) => updateHeroTextPrefs({ greetingOverride: e.target.value })}
                placeholder={t.heroPrefs.greetingPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.verseRefLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.verseRefOverride}
                onChange={(e) => updateHeroTextPrefs({ verseRefOverride: e.target.value })}
                placeholder={t.heroPrefs.verseRefPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.subtitleLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.subtitleOverride}
                onChange={(e) => updateHeroTextPrefs({ subtitleOverride: e.target.value })}
                placeholder={t.heroPrefs.subtitlePlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-[var(--app-ink-muted)]">
                {t.heroPrefs.verseTextLabel}
              </label>
              <input
                type="text"
                value={heroTextPrefs.verseTextOverride}
                onChange={(e) => updateHeroTextPrefs({ verseTextOverride: e.target.value })}
                placeholder={t.heroPrefs.verseTextPlaceholder}
                className="min-h-[38px] w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-ink)]"
              />
            </div>
          </div>
        </section>
      )}

      {/* 4-Column Quiet Key Figures Strip */}
      <section className="grid grid-cols-2 divide-y divide-[#E4DFD6] border-y border-[#E4DFD6] lg:grid-cols-4 lg:divide-x lg:divide-y-0 dark:divide-[#2A2F38] dark:border-[#2A2F38]">
        <div className="py-5 pr-4 first:pl-0 lg:px-6">
          <p className="mb-1 text-xs text-[#57534E] dark:text-[#A6A29A]">{t.dashboard.activeGoals}</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {activeGoals.length}
            <span className="ml-2 font-sans text-xs text-[#57534E] dark:text-[#A6A29A]">
              {avgGoalProgress}% {t.dashboard.avgShort}
            </span>
          </p>
          {completedGoalsCount > 0 && (
            <p className="mt-0.5 text-xs tabular-nums text-[#57534E] dark:text-[#A6A29A]">
              {completedGoalsCount} {t.dashboard.reached}
            </p>
          )}
        </div>
        <div className="py-5 pl-4 lg:px-6">
          <p className="mb-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
            {t.dashboard.gratitudeStreak}
          </p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {streak}
            <span className="ml-2 font-sans text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.daysStreak}
            </span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[#57534E] dark:text-[#A6A29A]">
            {gratitude.length} {t.dashboard.notesSaved}
          </p>
        </div>
        <div className="py-5 pr-4 lg:px-6">
          <p className="mb-1 text-xs text-[#57534E] dark:text-[#A6A29A]">{t.dashboard.prayerLife}</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {activePrayers.length}
            <span className="ml-2 font-sans text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.activeSubjects}
            </span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[#57534E] dark:text-[#A6A29A]">
            {answeredPrayers.length} {t.dashboard.answered} · {testimonies.length} {t.dashboard.testimonies}
          </p>
        </div>
        <div className="py-5 pl-4 lg:px-6">
          <p className="mb-1 text-xs text-[#57534E] dark:text-[#A6A29A]">{t.dashboard.libraryTitle}</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {books.length}
            <span className="ml-2 font-sans text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.booksLabel}
            </span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[#57534E] dark:text-[#A6A29A]">
            {dialogues.length} {t.dashboard.dialoguesLabel}
          </p>
        </div>
      </section>

      {/* Daily Shortcuts */}
      <section>
        <h2 className="mb-4 font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
          {t.dashboard.dailyShortcuts}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('bibleStudies')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <BookOpenCheck className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutBibleStudy}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.shortcutBibleStudyDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bible')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <BookMarked className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutBible}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {bibles.length} · {t.dashboard.shortcutBibleDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <BookOpen className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutLibrary}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.shortcutLibraryDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('journals', 'gratitude')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <Heart className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutGratitude}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.shortcutGratitudeDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('journals', 'dialogue')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <Feather className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutDialogue}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.shortcutDialogueDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('affirmations')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[var(--app-accent)] dark:border-[#2A2F38] dark:bg-[#191C21]"
          >
            <Flame className="mb-3 h-4 w-4 text-[var(--app-gold)]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutAffirmations}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs tabular-nums text-[#57534E] dark:text-[#A6A29A]">
              {affirmations.length} {t.dashboard.shortcutAffirmationsDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('meditation')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <Sparkles className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutMeditation}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {meditations.length} · {t.dashboard.shortcutMeditationDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('preaching')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <Mic className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutPreaching}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {sermons.length} · {t.dashboard.shortcutPreachingDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sermonNotes')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <Headphones className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutSermonNotes}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {sermonNotes.length} · {t.dashboard.shortcutSermonNotesDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="group cursor-pointer rounded-xl border border-[#E4DFD6] bg-white p-5 text-left transition-colors hover:border-[#1E3A5F] dark:border-[#2A2F38] dark:bg-[#191C21] dark:hover:border-[#7EA6D8]"
          >
            <MessageSquare className="mb-3 h-4 w-4 text-[#8B6D3B] dark:text-[#C4A56E]" />
            <p className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
              <span>{t.dashboard.shortcutAssistant}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
            </p>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A6A29A]">
              {t.dashboard.shortcutAssistantDesc}
            </p>
          </button>
        </div>
      </section>

      {/* Main 2-column summary grid */}
      <div className="grid items-start gap-8 lg:grid-cols-3">
        {/* Active Goals */}
        <section className="rounded-xl border border-[#E4DFD6] bg-white p-6 lg:col-span-2 dark:border-[#2A2F38] dark:bg-[#191C21]">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              {t.dashboard.goalsProgress}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="shrink-0 cursor-pointer whitespace-nowrap text-xs font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
            >
              {t.dashboard.viewAll}
            </button>
          </div>

          {activeGoals.length === 0 ? (
            <div className="py-8 text-center">
              <Compass className="mx-auto mb-3 h-6 w-6 text-[#8B6D3B] opacity-80 dark:text-[#C4A56E]" />
              <p className="mb-4 text-sm text-[#57534E] dark:text-[#A6A29A]">
                {t.dashboard.noActiveGoals}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="cursor-pointer rounded-lg bg-[#1E3A5F] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#7EA6D8] dark:text-[#111316]"
              >
                {t.dashboard.createGoal}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECE7DF] dark:divide-[#262B33]">
              {activeGoals.slice(0, 4).map((goal) => {
                const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
                return (
                  <div key={goal.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="mb-1.5 flex items-baseline justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
                          {goal.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#A6A29A]">
                          {GOAL_CATEGORIES[goal.category as GoalCategory] || goal.category}
                          {goal.deadline ? ` · ${t.dashboard.dueLabel} ${formatFrenchDate(goal.deadline)}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium tabular-nums text-[#57534E] dark:text-[#A6A29A]">
                        {goal.currentValue}/{goal.targetValue} {goal.unit || ''} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBE3] dark:bg-[#252A32]">
                      <div
                        className="h-full rounded-full bg-[#1E3A5F] transition-all duration-200 dark:bg-[#7EA6D8]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right column: Continue reading + Reminders + Recent prayers */}
        <div className="space-y-6">
          {currentReading && (
            <section className="rounded-xl border border-[#E4DFD6] bg-white p-6 dark:border-[#2A2F38] dark:bg-[#191C21]">
              <p className="mb-2 text-xs text-[#57534E] dark:text-[#A6A29A]">
                {t.dashboard.resumeReading}
              </p>
              <h3 className="font-serif text-xl leading-snug text-[#1C1917] dark:text-[#F2EFEA]">
                {currentReading.title}
              </h3>
              <p className="mt-1 mb-4 text-xs text-[#57534E] dark:text-[#A6A29A]">
                {currentReading.author} ·{' '}
                <span className="tabular-nums">{currentReading.progressPercent}%</span>{' '}
                {t.dashboard.readPct}
              </p>
              <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEBE3] dark:bg-[#252A32]">
                <div
                  className="h-full rounded-full bg-[#8B6D3B] dark:bg-[#C4A56E]"
                  style={{ width: `${currentReading.progressPercent}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('library', undefined, currentReading.id)}
                className="cursor-pointer text-xs font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
              >
                {t.dashboard.openReader}
              </button>
            </section>
          )}

          <section className="rounded-xl border border-[#E4DFD6] bg-white p-6 dark:border-[#2A2F38] dark:bg-[#191C21]">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                {t.dashboard.dailyReminders}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="cursor-pointer text-xs font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
              >
                {t.dashboard.configure}
              </button>
            </div>
            {activeReminders.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A6A29A]">
                {t.dashboard.noReminders}
              </p>
            ) : (
              <ul className="space-y-2.5">
                {activeReminders.map((r) => (
                  <li key={r.label} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[#1C1917] dark:text-[#F2EFEA]">
                      <Bell className="h-3.5 w-3.5 text-[#8B6D3B] dark:text-[#C4A56E]" />
                      {r.label}
                    </span>
                    <span className="tabular-nums text-[#57534E] dark:text-[#A6A29A]">{r.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-[#E4DFD6] bg-white p-6 dark:border-[#2A2F38] dark:bg-[#191C21]">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                {t.dashboard.recentPrayers}
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('prayers')}
                className="cursor-pointer text-xs font-medium text-[#1E3A5F] hover:underline dark:text-[#7EA6D8]"
              >
                {t.dashboard.open}
              </button>
            </div>
            {prayers.length === 0 ? (
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">{t.dashboard.noPrayers}</p>
            ) : (
              <ul className="divide-y divide-[#ECE7DF] space-y-3 dark:divide-[#262B33]">
                {prayers.slice(0, 3).map((p) => (
                  <li key={p.id} className="pt-3 first:pt-0">
                    <p className="truncate text-sm text-[#1C1917] dark:text-[#F2EFEA]">{p.title}</p>
                    <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#A6A29A]">
                      {p.category} · {PRAYER_STATUS_LABELS[p.status]}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
