import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Cloud,
  Compass,
  Feather,
  Film,
  Flame,
  HardDrive,
  HandHeart,
  Headphones,
  HelpCircle,
  Home,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  Newspaper,
  Repeat,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MotivationVerseBanner } from './components/MotivationVerseBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useLanguage } from './context/LanguageContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import {
  initGlobalBackRouter,
  pushBackHistoryState,
  registerBackListener,
  useBackOverlay,
} from './lib/backNavigation';
import {
  dispatchOpenBibleRef,
  subscribeContentHandoff,
  subscribeOpenBibleRef,
  subscribeSermonTransfer,
  type BibleReturnTarget,
  type HandoffTarget,
} from './lib/handoff';
import { parseBibleReferenceString } from './lib/bibleStudies';
import { isHabitScheduledOnDate, loadHabits } from './lib/goalExtras';
import { getPresetReadingPlans, loadReadingPlanProgress } from './lib/readingPlans';
import { DashboardView } from './views/DashboardView';
import { GoalsView } from './views/GoalsView';
import { HabitsView } from './views/HabitsView';
import { ArticlesView } from './views/ArticlesView';
import { installAiUsageTracker } from './lib/aiUsage';
import { BibleView, type BibleJumpTarget } from './views/BibleView';
import { BibleStudiesView } from './views/BibleStudiesView';
import { ReadingPlansView } from './views/ReadingPlansView';
import { AffirmationsView } from './views/AffirmationsView';
import { PreachingView } from './views/PreachingView';
import { SermonNotesView } from './views/SermonNotesView';
import { IntercessionView } from './views/IntercessionView';
import { MeditationView } from './views/MeditationView';
import { JournalsView } from './views/JournalsView';
import { LibraryView } from './views/LibraryView';
import { MediaLibraryView } from './views/MediaLibraryView';
import { AssistantView } from './views/AssistantView';
import { GuideView } from './views/GuideView';
import { SettingsView } from './views/SettingsView';
import type { AppSection, JournalTab, PrayerRequest, SermonTransferPayload, VerseHandoff } from './lib/types';

type NavGroupKey = 'essential' | 'scripture' | 'spiritual' | 'ministry' | 'resources';

const NAV_GROUPS: {
  group: NavGroupKey;
  items: { id: AppSection; icon: typeof Home }[];
}[] = [
  {
    group: 'essential',
    items: [
      { id: 'dashboard', icon: Home },
      { id: 'goals', icon: Compass },
      { id: 'habits', icon: Repeat },
    ],
  },
  {
    group: 'scripture',
    items: [
      { id: 'bible', icon: BookMarked },
      { id: 'bibleStudies', icon: BookOpenCheck },
      { id: 'readingPlans', icon: CalendarDays },
    ],
  },
  {
    group: 'spiritual',
    items: [
      { id: 'affirmations', icon: Flame },
      { id: 'meditation', icon: Sparkles },
      { id: 'journals', icon: Feather },
    ],
  },
  {
    group: 'ministry',
    items: [
      { id: 'prayers', icon: HandHeart },
      { id: 'preaching', icon: Mic },
    ],
  },
  {
    group: 'resources',
    items: [
      { id: 'library', icon: BookOpen },
      { id: 'sermonNotes', icon: Headphones },
      { id: 'articles', icon: Newspaper },
      { id: 'mediaLibrary', icon: Film },
      { id: 'assistant', icon: MessageSquare },
    ],
  },
];

const MOBILE_TABS: { id: AppSection; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Accueil', icon: Home },
  { id: 'bible', label: 'Bible', icon: BookMarked },
  { id: 'affirmations', label: 'Déclarer', icon: Flame },
  { id: 'journals', label: 'Journaux', icon: Feather },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
];

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Accueil',
  bible: 'Sainte Bible & Strong’s',
  bibleStudies: 'Espace d’Études Bibliques',
  readingPlans: 'Plans de lecture biblique',
  affirmations: 'Déclarations & Visualisation',
  meditation: 'Méditation profonde',
  prayers: 'Prières & Intercession',
  preaching: 'Atelier de prédication',
  sermonNotes: 'Notes de sermon & audio',
  journals: 'Journaux personnels',
  goals: 'Objectifs spirituels',
  habits: 'Habitudes & Pomodoro',
  library: 'Bibliothèque numérique',
  articles: 'Articles chrétiens',
  mediaLibrary: 'Médiathèque locale',
  assistant: 'Assistant d’étude',
  guide: 'Guide d’utilisation',
  settings: 'Préférences, thèmes & sync',
};

function AppShell() {
  const { loadingData, profile, goals, theme, toggleTheme, syncMode, user, cfLicense, toast, showToast } =
    useWorkspace();
  const { t, language } = useLanguage();
  const [section, setSection] = useState<AppSection>('dashboard');
  const [prevSection, setPrevSection] = useState<AppSection>('dashboard');
  const [journalTab, setJournalTab] = useState<JournalTab>('gratitude');
  const [initialBookId, setInitialBookId] = useState<string | null>(null);
  const [pendingVerse, setPendingVerse] = useState<VerseHandoff | null>(null);
  const [pendingSermonTransfer, setPendingSermonTransfer] = useState<SermonTransferPayload | null>(null);
  const [linkedPrayer, setLinkedPrayer] = useState<PrayerRequest | null>(null);
  const [bibleJump, setBibleJump] = useState<BibleJumpTarget | null>(null);
  const [bibleReturnTarget, setBibleReturnTarget] = useState<BibleReturnTarget | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeReminderBanner, setActiveReminderBanner] = useState<{
    id: string;
    label: string;
    message: string;
    actionLabel: string;
    targetSection: AppSection;
    time: string;
  } | null>(null);
  const lastReminderKeyRef = useRef<string>('');
  const bibleBackInterceptorRef = useRef<(() => boolean) | null>(null);
  const sectionRef = useRef<AppSection>('dashboard');
  const journalTabRef = useRef<JournalTab>('gratitude');
  const navStackRef = useRef<Array<{ section: AppSection; journalTab?: JournalTab }>>([
    { section: 'dashboard' },
  ]);

  sectionRef.current = section;
  journalTabRef.current = journalTab;

  // Synchronize global overlays (search modal, mobile menu) with Android Back
  useBackOverlay('app-global-search', searchOpen, 200, () => setSearchOpen(false));
  useBackOverlay('app-mobile-menu', mobileMenuOpen, 190, () => setMobileMenuOpen(false));

  // Fallback registration for BibleView prop-based interceptor
  useEffect(() => {
    return registerBackListener('app-bible-prop-fallback', 30, () => {
      if (sectionRef.current === 'bible' && bibleBackInterceptorRef.current?.()) {
        return true;
      }
      return false;
    });
  }, []);

  // Section-level back navigation through the visited screens stack
  useEffect(() => {
    return registerBackListener('app-section-nav', 10, () => {
      if (navStackRef.current.length > 1) {
        navStackRef.current.pop();
        const target = navStackRef.current[navStackRef.current.length - 1];
        setSection(target.section);
        if (target.journalTab) setJournalTab(target.journalTab);
        return true;
      }
      if (sectionRef.current !== 'dashboard') {
        navStackRef.current = [{ section: 'dashboard' }];
        setSection('dashboard');
        return true;
      }
      return false;
    });
  }, []);

  // Initialize unified Android hardware back button & browser popstate router
  useEffect(() => {
    installAiUsageTracker();
    return initGlobalBackRouter({
      onRootBackAttempt: () => {
        showToast(
          language === 'mg'
            ? 'Tsindrio indray ny Miverina raha hiala.'
            : 'Appuyez encore une fois sur Retour pour quitter.'
        );
      },
      onRootDoubleBackExit: () => {
        try {
          if (window.history.length > 1) {
            window.history.back();
          }
        } catch {
          // ignore
        }
      },
    });
  }, [showToast, language]);

  const pushSectionStep = useCallback((next: AppSection, nextJournalTab?: JournalTab) => {
    const stack = navStackRef.current;
    const top = stack[stack.length - 1];
    if (!top || top.section !== next || (nextJournalTab && top.journalTab !== nextJournalTab)) {
      if (next === 'dashboard') {
        navStackRef.current = [{ section: 'dashboard' }];
      } else {
        stack.push({ section: next, journalTab: nextJournalTab });
        if (stack.length > 30) {
          navStackRef.current = [{ section: 'dashboard' }, ...stack.slice(-24)];
        }
      }
      pushBackHistoryState(`section-${next}`);
    }
  }, []);

  const handleNavigate = useCallback(
    (next: AppSection, nextJournalTab?: JournalTab, bookId?: string) => {
      if (next !== 'bible') {
        setBibleReturnTarget(null);
      }
      setSection((curr) => {
        if (curr !== next) {
          setPrevSection(curr);
        }
        return next;
      });
      pushSectionStep(next, nextJournalTab);
      if (nextJournalTab) setJournalTab(nextJournalTab);
      if (bookId) setInitialBookId(bookId);
      setMobileMenuOpen(false);
    },
    [pushSectionStep]
  );

  const handleSendVerseTo = useCallback(
    (target: HandoffTarget, handoff: VerseHandoff) => {
      setPendingVerse(handoff);
      if (target === 'dialogue' || target === 'instructions') {
        setPrevSection(sectionRef.current);
        setJournalTab(target);
        setSection('journals');
        pushSectionStep('journals', target);
      } else {
        setPrevSection(sectionRef.current);
        setSection(target);
        pushSectionStep(target);
      }
      setMobileMenuOpen(false);
    },
    [pushSectionStep]
  );

  useEffect(() => {
    return subscribeContentHandoff(({ target, payload }) => {
      handleSendVerseTo(target, payload);
    });
  }, [handleSendVerseTo]);

  useEffect(() => {
    return subscribeSermonTransfer((payload) => {
      setPendingSermonTransfer(payload);
      setPrevSection(sectionRef.current);
      setSection('preaching');
      pushSectionStep('preaching');
      setMobileMenuOpen(false);
    });
  }, [pushSectionStep]);

  useEffect(() => {
    return subscribeOpenBibleRef((detail) => {
      const originSection = sectionRef.current;
      const originTab = originSection === 'journals' ? journalTabRef.current : undefined;
      let targetBook = detail.bookNumber;
      let targetChapter = detail.chapter;
      let targetVerse = detail.verse;
      if (!targetBook || !targetChapter) {
        const parsed = parseBibleReferenceString(detail.reference);
        if (parsed) {
          targetBook = parsed.bookNumber;
          targetChapter = parsed.chapter;
          targetVerse = parsed.verseStart;
        }
      }
      if (!targetBook || !targetChapter) {
        showToast(`Référence « ${detail.reference} » introuvable dans le canon biblique.`);
        return;
      }
      if (originSection !== 'bible') {
        const label =
          originSection === 'journals' && originTab
            ? `${t.nav.journals} · ${originTab === 'instructions' ? 'Instructions' : originTab === 'dialogue' ? 'Dialogue' : originTab === 'testimonies' ? 'Témoignages' : 'Gratitude'}`
            : t.nav[originSection] || SECTION_TITLES[originSection] || 'Notes';
        setBibleReturnTarget({ section: originSection, journalTab: originTab, label });
        setPrevSection(originSection);
      }
      setBibleJump({ bookNumber: targetBook, chapter: targetChapter, verse: targetVerse });
      setSection('bible');
      pushSectionStep('bible');
      setMobileMenuOpen(false);
    });
  }, [pushSectionStep, showToast, t.nav]);

  // Cmd/Ctrl+K global search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Gentle local reminder notification & in-app reminder check (reading plan, prayer, gratitude, goals & habits)
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const canNotify =
        typeof Notification !== 'undefined' && Notification.permission === 'granted';
      const mg = language === 'mg';

      const fireNative = (id: string, body: string) => {
        if (!canNotify) return;
        const key = `${dayKey}-${id}-${hhmm}`;
        if (lastReminderKeyRef.current === key) return;
        lastReminderKeyRef.current = key;
        new Notification('École du Saint-Esprit', { body });
      };

      const markShownToday = (storageKey: string): boolean => {
        const seenKey = `${dayKey}-${hhmm}`;
        try {
          if (localStorage.getItem(storageKey) === seenKey) return false;
          localStorage.setItem(storageKey, seenKey);
          return true;
        } catch {
          return true;
        }
      };

      if (profile?.reminderPrayerEnabled && profile.reminderPrayerTime === hhmm) {
        fireNative(
          'prayer',
          mg ? 'Fotoana vavaka isan’andro izao.' : 'C’est l’heure de votre temps de prière quotidien.'
        );
      }

      if (profile?.reminderReadingEnabled && profile.reminderReadingTime === hhmm) {
        const stored = loadReadingPlanProgress();
        const all = [...getPresetReadingPlans(), ...stored.customPlans];
        const active = all.find((p) => p.id === stored.activePlanId) || all[0];
        const planName = active?.name || (mg ? 'fandaharana famakiana' : 'votre plan de lecture');
        if (markShownToday('ese_last_reading_reminder_v1')) {
          setActiveReminderBanner({
            id: `reading-${hhmm}`,
            label: mg ? 'Fampahatsiahivana famakiana' : 'Rappel lecture',
            message: mg
              ? `fotoana famakiana anio : « ${planName} ».`
              : `prenez un moment calme pour votre lecture « ${planName} ».`,
            actionLabel: mg ? 'Hanokatra fandaharana' : 'Ouvrir mon plan',
            targetSection: 'readingPlans',
            time: hhmm,
          });
          fireNative(
            'reading',
            mg
              ? `Fotoana famakiana Baiboly : « ${planName} ».`
              : `C’est l’heure de votre lecture quotidienne : « ${planName} ».`
          );
        }
      }

      if (profile?.reminderGratitudeEnabled && profile.reminderGratitudeTime === hhmm) {
        fireNative(
          'gratitude',
          mg
            ? 'Soraty ao amin’ny diary ny fankasitrahanao anio.'
            : 'Notez une reconnaissance dans votre journal de gratitude.'
        );
      }

      // Habits reminders
      const habits = loadHabits();
      for (const h of habits) {
        const reminderAt = h.scheduledTime || h.reminderTime;
        if (
          h.reminderEnabled !== false &&
          reminderAt === hhmm &&
          isHabitScheduledOnDate(h, dayKey) &&
          !h.checkedDates.includes(dayKey)
        ) {
          if (markShownToday(`ese_last_habit_reminder_${h.id}_v1`)) {
            setActiveReminderBanner({
              id: `habit-${h.id}-${hhmm}`,
              label: mg ? 'Fampahatsiahivana fahazarana' : 'Rappel habitude',
              message: mg
                ? `fotoana ho an’ny « ${h.title} ».`
                : `c’est l’heure de votre habitude « ${h.title} ».`,
              actionLabel: mg ? 'Hamarika vita' : 'Ouvrir Habitudes',
              targetSection: 'habits',
              time: hhmm,
            });
            fireNative('habit-' + h.id, `${mg ? 'Fahazarana' : 'Habitude'} : ${h.title}`);
          }
        }
      }

      // Active goal reminders
      for (const g of goals) {
        if (g.status === 'active' && g.reminderTime === hhmm) {
          if (markShownToday(`ese_last_goal_reminder_${g.id}_v1`)) {
            setActiveReminderBanner({
              id: `goal-${g.id}-${hhmm}`,
              label: mg ? 'Fampahatsiahivana tanjona' : 'Rappel objectif',
              message: mg
                ? `fotoana handrosoana amin’ny « ${g.title} ».`
                : `prenez un instant pour avancer sur « ${g.title} ».`,
              actionLabel: mg ? 'Hijery tanjona' : 'Voir mes objectifs',
              targetSection: 'goals',
              time: hhmm,
            });
            fireNative('goal-' + g.id, `${mg ? 'Tanjona' : 'Objectif'} : ${g.title}`);
          }
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [profile, goals, language]);

  const syncLabel =
    syncMode === 'firebase' && user
      ? 'Firebase connecté'
      : syncMode === 'cloudflare' && cfLicense?.active
        ? `Cloudflare · ${cfLicense.plan || 'Pro'}`
        : t.common.offlineLocal;

  return (
    <div className="app-canvas flex min-h-screen w-full overflow-x-clip">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-[var(--app-border)] bg-[var(--app-surface)] lg:flex">
        <div className="flex h-16 items-center border-b border-[var(--app-border)] px-5">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="flex min-w-0 cursor-pointer items-center gap-2.5 whitespace-nowrap font-serif text-lg font-semibold tracking-tight text-[var(--app-ink)]"
          >
            <img src="/icon.svg" alt="Logo" className="h-7 w-7 shrink-0 rounded-lg shadow-sm" />
            <span className="truncate">{t.appName}</span>
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto p-3.5">
          {NAV_GROUPS.map(({ group, items }) => (
            <div key={group} className="space-y-1">
              <p className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]/75">
                {t.navGroups[group]}
              </p>
              {items.map(({ id, icon: Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavigate(id)}
                    className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
                      active
                        ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                        : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t.nav[id]}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-[var(--app-border)] p-3.5">
          <p className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]/75">
            {t.navGroups.support}
          </p>
          <button
            type="button"
            onClick={() => handleNavigate('guide')}
            className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
              section === 'guide'
                ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]'
            }`}
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>{t.nav.guide}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
              section === 'settings'
                ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>{t.nav.settings}</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className="flex w-full items-center gap-2 rounded-lg px-3.5 py-2 text-[11px] text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)]"
          >
            {syncMode === 'local' ? (
              <HardDrive className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--app-gold)]" />
            )}
            <span className="truncate">{syncLabel}</span>
          </button>
        </div>
      </aside>

      {/* Mobile slide-over menu */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex h-full w-68 max-w-[85vw] flex-col border-r border-[var(--app-border)] bg-[var(--app-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between gap-2 border-b border-[var(--app-border)] px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <img src="/icon.svg" alt="Logo" className="h-7 w-7 shrink-0 rounded-lg shadow-sm" />
                <span className="truncate font-serif text-lg font-semibold text-[var(--app-ink)]">
                  {t.appName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t.common.closeMenu}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--app-ink-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-4 overflow-y-auto p-3">
              {NAV_GROUPS.map(({ group, items }) => (
                <div key={group} className="space-y-1">
                  <p className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]/75">
                    {t.navGroups[group]}
                  </p>
                  {items.map(({ id, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigate(id)}
                      className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 text-sm ${
                        section === id
                          ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                          : 'text-[var(--app-ink-muted)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t.nav[id]}</span>
                    </button>
                  ))}
                </div>
              ))}
              <div className="space-y-1 border-t border-[var(--app-border)] pt-3">
                <p className="px-3 pb-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]/75">
                  {t.navGroups.support}
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigate('guide')}
                  className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 text-sm ${
                    section === 'guide'
                      ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                      : 'text-[var(--app-ink-muted)]'
                  }`}
                >
                  <HelpCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.common.guide}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('settings')}
                  className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-lg px-3.5 text-sm ${
                    section === 'settings'
                      ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                      : 'text-[var(--app-ink-muted)]'
                  }`}
                >
                  <Settings className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.common.settingsThemes}</span>
                </button>
              </div>
            </nav>
            <div className="border-t border-[var(--app-border)] px-4 py-3 text-[11px] text-[var(--app-ink-muted)]">
              {syncLabel}
            </div>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-bg)]/95 px-3 backdrop-blur-sm sm:h-16 sm:gap-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.common.openMenu}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--app-ink-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img src="/icon.svg" alt="" className="h-6 w-6 shrink-0 rounded-md lg:hidden" />
            <span className="truncate text-sm font-medium text-[var(--app-ink)]">
              {t.sectionTitles[section] || SECTION_TITLES[section]}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => handleNavigate('guide')}
              aria-label={t.common.guide}
              title={t.common.guide}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-xs text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] sm:px-3"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.common.search}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.common.lightTheme : t.common.darkTheme}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <OfflineIndicator />

        {activeReminderBanner && (
          <div className="mx-auto mt-3 w-full max-w-[1240px] px-3.5 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5C9A2] bg-[#FCF7ED] px-4 py-2.5 text-xs text-[#2C2318] shadow-xs dark:border-[#5D4830] dark:bg-[#1E1913] dark:text-[#F0E6D8]">
              <p className="min-w-0 flex-1">
                <strong className="font-semibold text-[#9A4D0D] dark:text-[#E5B076]">
                  {activeReminderBanner.label} ({activeReminderBanner.time}) :
                </strong>{' '}
                {activeReminderBanner.message}
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = activeReminderBanner.targetSection;
                    setActiveReminderBanner(null);
                    handleNavigate(target);
                  }}
                  className="cursor-pointer rounded-lg bg-[#9A4D0D] px-3 py-1 font-semibold text-white hover:bg-[#7F3F09]"
                >
                  {activeReminderBanner.actionLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveReminderBanner(null)}
                  aria-label="Fermer le rappel"
                  className="cursor-pointer rounded-md p-1 text-[#7A6144] hover:bg-black/5 dark:text-[#C5B096]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="mx-auto w-full min-w-0 max-w-[1240px] flex-1 overflow-x-clip px-3.5 pt-4 pb-24 sm:px-8 sm:pt-5 lg:pb-10">
          {section !== 'bible' && (
            <div className="mb-4">
              <MotivationVerseBanner onConfigure={() => handleNavigate('settings')} />
            </div>
          )}
          {loadingData && section === 'dashboard' ? (
            <div className="flex items-center justify-center gap-2 py-24 text-sm text-[var(--app-ink-muted)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Synchronisation en cours…</span>
            </div>
          ) : (
            <>
              {section === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
              {section === 'bible' && (
                <BibleView
                  onSendToPreaching={(v) => handleSendVerseTo('preaching', v)}
                  onSendToMeditation={(v) => handleSendVerseTo('meditation', v)}
                  onSendToDialogue={(v) => handleSendVerseTo('dialogue', v)}
                  onSendToAffirmations={(v) => handleSendVerseTo('affirmations', v)}
                  initialJump={bibleJump}
                  onConsumeInitialJump={() => setBibleJump(null)}
                  returnTarget={bibleReturnTarget}
                  onReturnToNote={() => {
                    if (!bibleReturnTarget) return;
                    const dest = bibleReturnTarget;
                    setBibleReturnTarget(null);
                    setSection(dest.section);
                    if (dest.journalTab) setJournalTab(dest.journalTab);
                    pushSectionStep(dest.section, dest.journalTab);
                  }}
                  onBack={() => {
                    if (bibleReturnTarget) {
                      const dest = bibleReturnTarget;
                      setBibleReturnTarget(null);
                      setSection(dest.section);
                      if (dest.journalTab) setJournalTab(dest.journalTab);
                      pushSectionStep(dest.section, dest.journalTab);
                    } else {
                      setSection(prevSection === 'bible' ? 'dashboard' : prevSection);
                    }
                  }}
                  registerBackHandler={(fn) => {
                    bibleBackInterceptorRef.current = fn;
                  }}
                />
              )}
              {section === 'bibleStudies' && (
                <BibleStudiesView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                  onSendToPreaching={(payload) => {
                    setPrevSection('bibleStudies');
                    setPendingVerse(payload);
                    handleNavigate('preaching');
                  }}
                  onOpenBibleRef={(bookNumber, chapter, verse) => {
                    dispatchOpenBibleRef({ bookNumber, chapter, verse, reference: '' });
                  }}
                />
              )}
              {section === 'readingPlans' && (
                <ReadingPlansView
                  onOpenPassage={(bookNumber, chapter, verse) => {
                    setPrevSection('readingPlans');
                    setBibleJump({ bookNumber, chapter, verse });
                    handleNavigate('bible');
                  }}
                />
              )}
              {section === 'affirmations' && (
                <AffirmationsView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                  onNavigateSection={(sec) => handleNavigate(sec)}
                />
              )}
              {section === 'prayers' && (
                <IntercessionView
                  onCreateTestimonyFromPrayer={(prayer) => {
                    setLinkedPrayer(prayer);
                    handleNavigate('journals', 'testimonies');
                  }}
                />
              )}
              {section === 'preaching' && (
                <PreachingView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                  pendingSermonTransfer={pendingSermonTransfer}
                  onConsumePendingSermonTransfer={() => setPendingSermonTransfer(null)}
                />
              )}
              {section === 'sermonNotes' && (
                <SermonNotesView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                />
              )}
              {section === 'meditation' && (
                <MeditationView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                />
              )}
              {section === 'goals' && <GoalsView onNavigate={handleNavigate} />}
              {section === 'habits' && <HabitsView onNavigate={handleNavigate} />}
              {section === 'articles' && <ArticlesView />}
              {section === 'journals' && (
                <JournalsView
                  activeTab={journalTab}
                  onChangeTab={setJournalTab}
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                  linkedPrayer={linkedPrayer}
                  onClearLinkedPrayer={() => setLinkedPrayer(null)}
                />
              )}
              {section === 'library' && (
                <LibraryView
                  initialBookId={initialBookId}
                  onConsumeInitialBook={() => setInitialBookId(null)}
                  onSendToPreaching={(payload) => {
                    setPrevSection('library');
                    setPendingVerse(payload);
                    handleNavigate('preaching');
                  }}
                />
              )}
              {section === 'mediaLibrary' && <MediaLibraryView />}
              {section === 'assistant' && <AssistantView />}
              {section === 'guide' && <GuideView onNavigate={handleNavigate} />}
              {section === 'settings' && <SettingsView onOpenGuide={() => handleNavigate('guide')} />}
            </>
          )}
        </main>
      </div>

      {/* Mobile compact bottom tab bar with safe-area */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--app-border)] bg-[var(--app-surface)] pb-[env(safe-area-inset-bottom)] lg:hidden">
        {MOBILE_TABS.map(({ id, icon: Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNavigate(id)}
              className={`flex h-14 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] ${
                active ? 'font-medium text-[var(--app-accent)]' : 'text-[var(--app-ink-muted)]'
              }`}
            >
              <Icon className="h-4.5 w-4.5" />
              <span className="max-w-full truncate px-1">{t.mobileTabs[id as keyof typeof t.mobileTabs]}</span>
            </button>
          );
        })}
      </nav>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigate}
      />

      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-20 z-50 max-w-[calc(100vw-2rem)] rounded-lg bg-[var(--app-ink)] px-4 py-2.5 text-xs font-medium text-[var(--app-bg)] shadow-lg lg:right-6 lg:bottom-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceProvider>
        <AppShell />
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}
