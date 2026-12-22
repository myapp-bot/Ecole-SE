import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CalendarDays,
  Cloud,
  Compass,
  Feather,
  Film,
  Flame,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Loader2,
  Menu,
  MessageSquare,
  Mic,
  Moon,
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
import { getPresetReadingPlans, loadReadingPlanProgress } from './lib/readingPlans';
import { DashboardView } from './views/DashboardView';
import { GoalsView } from './views/GoalsView';
import { BibleView, type BibleJumpTarget } from './views/BibleView';
import { ReadingPlansView } from './views/ReadingPlansView';
import { AffirmationsView } from './views/AffirmationsView';
import { PreachingView } from './views/PreachingView';
import { SermonNotesView } from './views/SermonNotesView';
import { MeditationView } from './views/MeditationView';
import { JournalsView } from './views/JournalsView';
import { LibraryView } from './views/LibraryView';
import { MediaLibraryView } from './views/MediaLibraryView';
import { AssistantView } from './views/AssistantView';
import { GuideView } from './views/GuideView';
import { SettingsView } from './views/SettingsView';
import type { AppSection, JournalTab, VerseHandoff } from './lib/types';

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Accueil', icon: Home },
  { id: 'bible', label: 'Bible', icon: BookMarked },
  { id: 'readingPlans', label: 'Plans de lecture', icon: CalendarDays },
  { id: 'affirmations', label: 'Déclarations', icon: Flame },
  { id: 'meditation', label: 'Méditation', icon: Sparkles },
  { id: 'preaching', label: 'Prédication', icon: Mic },
  { id: 'sermonNotes', label: 'Notes de sermon', icon: Headphones },
  { id: 'journals', label: 'Journaux', icon: Feather },
  { id: 'goals', label: 'Objectifs', icon: Compass },
  { id: 'library', label: 'Bibliothèque', icon: BookOpen },
  { id: 'mediaLibrary', label: 'Médiathèque', icon: Film },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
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
  readingPlans: 'Plans de lecture biblique',
  affirmations: 'Déclarations & Visualisation',
  meditation: 'Méditation profonde',
  preaching: 'Atelier de prédication',
  sermonNotes: 'Notes de sermon & audio',
  journals: 'Journaux personnels',
  goals: 'Objectifs spirituels',
  library: 'Bibliothèque EPUB',
  mediaLibrary: 'Médiathèque locale',
  assistant: 'Assistant d’étude',
  guide: 'Guide d’utilisation',
  settings: 'Préférences, thèmes & sync',
};

function AppShell() {
  const { loadingData, profile, theme, toggleTheme, syncMode, user, cfLicense, toast } =
    useWorkspace();
  const { t } = useLanguage();
  const [section, setSection] = useState<AppSection>('dashboard');
  const [prevSection, setPrevSection] = useState<AppSection>('dashboard');
  const [journalTab, setJournalTab] = useState<JournalTab>('gratitude');
  const [initialBookId, setInitialBookId] = useState<string | null>(null);
  const [pendingVerse, setPendingVerse] = useState<VerseHandoff | null>(null);
  const [bibleJump, setBibleJump] = useState<BibleJumpTarget | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [readingReminderBanner, setReadingReminderBanner] = useState<{
    planName: string;
    time: string;
  } | null>(null);
  const lastReminderKeyRef = useRef<string>('');
  const bibleBackInterceptorRef = useRef<(() => boolean) | null>(null);
  const mobileMenuOpenRef = useRef(false);
  const searchOpenRef = useRef(false);
  const sectionRef = useRef<AppSection>('dashboard');
  const ignorePopRef = useRef(false);

  mobileMenuOpenRef.current = mobileMenuOpen;
  searchOpenRef.current = searchOpen;
  sectionRef.current = section;

  const pushHistory = useCallback((next: AppSection, nextJournalTab?: JournalTab) => {
    try {
      window.history.pushState(
        { eseApp: true, section: next, journalTab: nextJournalTab },
        ''
      );
    } catch {
      // ignore
    }
  }, []);

  // Seed initial history entry so Android Back button navigates inside the app
  useEffect(() => {
    try {
      if (!window.history.state?.eseApp) {
        window.history.replaceState({ eseApp: true, section: 'dashboard' }, '');
      }
    } catch {
      // ignore
    }
    const onPopState = (ev: PopStateEvent) => {
      if (ignorePopRef.current) {
        ignorePopRef.current = false;
        return;
      }
      // 1. Close global overlays first
      if (searchOpenRef.current) {
        setSearchOpen(false);
        pushHistory(sectionRef.current);
        return;
      }
      if (mobileMenuOpenRef.current) {
        setMobileMenuOpen(false);
        pushHistory(sectionRef.current);
        return;
      }
      // 2. Let BibleView intercept (modals / sub-tabs / selection)
      if (sectionRef.current === 'bible' && bibleBackInterceptorRef.current?.()) {
        pushHistory('bible');
        return;
      }
      // 3. Otherwise step back to the previous app section in history
      const state = ev.state as { eseApp?: boolean; section?: AppSection; journalTab?: JournalTab } | null;
      if (state?.eseApp && state.section) {
        setSection(state.section);
        if (state.journalTab) setJournalTab(state.journalTab);
      } else if (sectionRef.current !== 'dashboard') {
        setSection('dashboard');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [pushHistory]);

  const handleNavigate = useCallback(
    (next: AppSection, nextJournalTab?: JournalTab, bookId?: string) => {
      setSection((curr) => {
        if (curr !== next) {
          setPrevSection(curr);
          pushHistory(next, nextJournalTab);
        }
        return next;
      });
      if (nextJournalTab) setJournalTab(nextJournalTab);
      if (bookId) setInitialBookId(bookId);
      setMobileMenuOpen(false);
    },
    [pushHistory]
  );

  const handleSendVerseTo = useCallback(
    (
      target: 'preaching' | 'meditation' | 'dialogue' | 'affirmations',
      handoff: VerseHandoff
    ) => {
      setPendingVerse(handoff);
      if (target === 'dialogue') {
        setPrevSection(sectionRef.current);
        setJournalTab('dialogue');
        setSection('journals');
        pushHistory('journals', 'dialogue');
      } else {
        setPrevSection(sectionRef.current);
        setSection(target);
        pushHistory(target);
      }
      setMobileMenuOpen(false);
    },
    [pushHistory]
  );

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

  // Gentle local reminder notification & in-app reading reminder check
  useEffect(() => {
    if (!profile) return;
    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayKey = now.toISOString().slice(0, 10);
      const canNotify =
        typeof Notification !== 'undefined' && Notification.permission === 'granted';

      const fireNative = (id: string, body: string) => {
        if (!canNotify) return;
        const key = `${dayKey}-${id}-${hhmm}`;
        if (lastReminderKeyRef.current === key) return;
        lastReminderKeyRef.current = key;
        new Notification('École du Saint-Esprit', { body });
      };

      if (profile.reminderPrayerEnabled && profile.reminderPrayerTime === hhmm) {
        fireNative('prayer', 'C’est l’heure de votre temps de prière quotidien.');
      }
      if (profile.reminderReadingEnabled && profile.reminderReadingTime === hhmm) {
        const stored = loadReadingPlanProgress();
        const all = [...getPresetReadingPlans(), ...stored.customPlans];
        const active = all.find((p) => p.id === stored.activePlanId) || all[0];
        const planName = active?.name || 'votre plan de lecture';
        const seenKey = `${dayKey}-${hhmm}`;
        let alreadyShown = false;
        try {
          alreadyShown = localStorage.getItem('ese_last_reading_reminder_v1') === seenKey;
          if (!alreadyShown) {
            localStorage.setItem('ese_last_reading_reminder_v1', seenKey);
          }
        } catch {
          // ignore
        }
        if (!alreadyShown) {
          setReadingReminderBanner({ planName, time: hhmm });
          fireNative(
            'reading',
            `C’est l’heure de votre lecture quotidienne : « ${planName} ».`
          );
        }
      }
      if (profile.reminderGratitudeEnabled && profile.reminderGratitudeTime === hhmm) {
        fireNative('gratitude', 'Notez une reconnaissance dans votre journal de gratitude.');
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [profile]);

  const syncLabel =
    syncMode === 'firebase' && user
      ? 'Firebase connecté'
      : syncMode === 'cloudflare' && cfLicense?.active
        ? `Cloudflare · ${cfLicense.plan || 'Pro'}`
        : 'Hors ligne (local)';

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

        <nav className="flex-1 space-y-1 overflow-y-auto p-4">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm transition-colors ${
                  active
                    ? 'bg-[var(--app-accent-soft)] font-medium text-[var(--app-accent)]'
                    : 'text-[var(--app-ink-muted)] hover:bg-[var(--app-surface-muted)] hover:text-[var(--app-ink)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-1 border-t border-[var(--app-border)] p-4">
          <button
            type="button"
            onClick={() => handleNavigate('guide')}
            className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm transition-colors ${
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
            className={`flex w-full shrink-0 cursor-pointer items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm transition-colors ${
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
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {NAV_ITEMS.map(({ id, icon: Icon }) => (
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

        {readingReminderBanner && (
          <div className="mx-auto mt-3 w-full max-w-[1240px] px-3.5 sm:px-8">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5C9A2] bg-[#FCF7ED] px-4 py-2.5 text-xs text-[#2C2318] shadow-xs dark:border-[#5D4830] dark:bg-[#1E1913] dark:text-[#F0E6D8]">
              <p className="min-w-0 flex-1">
                <strong className="font-semibold text-[#9A4D0D] dark:text-[#E5B076]">
                  Rappel {readingReminderBanner.time} :
                </strong>{' '}
                prenez un moment calme pour votre lecture « {readingReminderBanner.planName} ».
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReadingReminderBanner(null);
                    handleNavigate('readingPlans');
                  }}
                  className="cursor-pointer rounded-lg bg-[#9A4D0D] px-3 py-1 font-semibold text-white hover:bg-[#7F3F09]"
                >
                  Ouvrir mon plan
                </button>
                <button
                  type="button"
                  onClick={() => setReadingReminderBanner(null)}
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
                  onBack={() => setSection(prevSection === 'bible' ? 'dashboard' : prevSection)}
                  registerBackHandler={(fn) => {
                    bibleBackInterceptorRef.current = fn;
                  }}
                />
              )}
              {section === 'readingPlans' && (
                <ReadingPlansView
                  onOpenPassage={(bookNumber, chapter, verse) => {
                    setPrevSection('readingPlans');
                    setBibleJump({ bookNumber, chapter, verse });
                    setSection('bible');
                    pushHistory('bible');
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
              {section === 'preaching' && (
                <PreachingView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                />
              )}
              {section === 'sermonNotes' && <SermonNotesView />}
              {section === 'meditation' && (
                <MeditationView
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                />
              )}
              {section === 'goals' && <GoalsView />}
              {section === 'journals' && (
                <JournalsView
                  activeTab={journalTab}
                  onChangeTab={setJournalTab}
                  pendingVerse={pendingVerse}
                  onConsumePendingVerse={() => setPendingVerse(null)}
                />
              )}
              {section === 'library' && (
                <LibraryView
                  initialBookId={initialBookId}
                  onConsumeInitialBook={() => setInitialBookId(null)}
                />
              )}
              {section === 'mediaLibrary' && <MediaLibraryView />}
              {section === 'assistant' && <AssistantView />}
              {section === 'guide' && <GuideView onNavigate={(sec) => handleNavigate(sec)} />}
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
