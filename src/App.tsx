import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Feather,
  Headphones,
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
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AuthScreen } from './views/AuthScreen';
import { DashboardView } from './views/DashboardView';
import { GoalsView } from './views/GoalsView';
import { BibleView } from './views/BibleView';
import { PreachingView } from './views/PreachingView';
import { SermonNotesView } from './views/SermonNotesView';
import { MeditationView } from './views/MeditationView';
import { JournalsView } from './views/JournalsView';
import { LibraryView } from './views/LibraryView';
import { AssistantView } from './views/AssistantView';
import { SettingsView } from './views/SettingsView';
import type { AppSection, JournalTab, VerseHandoff } from './lib/types';

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Accueil', icon: Home },
  { id: 'bible', label: 'Bible', icon: BookMarked },
  { id: 'meditation', label: 'Méditation', icon: Sparkles },
  { id: 'preaching', label: 'Prédication', icon: Mic },
  { id: 'sermonNotes', label: 'Notes audio', icon: Headphones },
  { id: 'journals', label: 'Journaux', icon: Feather },
  { id: 'goals', label: 'Objectifs', icon: Compass },
  { id: 'library', label: 'Bibliothèque', icon: BookOpen },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
];

const MOBILE_TABS: { id: AppSection; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: 'Accueil', icon: Home },
  { id: 'bible', label: 'Bible', icon: BookMarked },
  { id: 'meditation', label: 'Méditation', icon: Sparkles },
  { id: 'journals', label: 'Journaux', icon: Feather },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
];

const SECTION_TITLES: Record<AppSection, string> = {
  dashboard: 'Accueil',
  bible: 'Sainte Bible & comparaison',
  meditation: 'Méditation profonde',
  preaching: 'Atelier de prédication',
  sermonNotes: 'Notes de sermons & audio',
  goals: 'Objectifs spirituels',
  journals: 'Journaux personnels',
  library: 'Bibliothèque EPUB',
  assistant: 'Assistant d’étude',
  settings: 'Préférences & confidentialité',
};

function AppShell() {
  const { authReady, user, loadingData, profile, theme, toggleTheme, toast } = useWorkspace();
  const [section, setSection] = useState<AppSection>('dashboard');
  const [journalTab, setJournalTab] = useState<JournalTab>('gratitude');
  const [initialBookId, setInitialBookId] = useState<string | null>(null);
  const [pendingVerse, setPendingVerse] = useState<VerseHandoff | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const lastReminderKeyRef = useRef<string>('');

  const handleNavigate = useCallback(
    (next: AppSection, nextJournalTab?: JournalTab, bookId?: string) => {
      setSection(next);
      if (nextJournalTab) setJournalTab(nextJournalTab);
      if (bookId) setInitialBookId(bookId);
      setMobileMenuOpen(false);
    },
    []
  );

  const handleSendVerseTo = useCallback((target: 'preaching' | 'meditation' | 'dialogue', handoff: VerseHandoff) => {
    setPendingVerse(handoff);
    if (target === 'dialogue') {
      setJournalTab('dialogue');
      setSection('journals');
    } else {
      setSection(target);
    }
    setMobileMenuOpen(false);
  }, []);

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

  // Gentle local reminder notification check (only when app is open and user granted permission)
  useEffect(() => {
    if (!profile || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    const timer = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayKey = now.toISOString().slice(0, 10);
      const fire = (id: string, body: string) => {
        const key = `${dayKey}-${id}-${hhmm}`;
        if (lastReminderKeyRef.current === key) return;
        lastReminderKeyRef.current = key;
        new Notification('École du Saint-Esprit', { body });
      };

      if (profile.reminderPrayerEnabled && profile.reminderPrayerTime === hhmm) {
        fire('prayer', 'C’est l’heure de votre temps de prière quotidien.');
      }
      if (profile.reminderReadingEnabled && profile.reminderReadingTime === hhmm) {
        fire('reading', 'Prenez un moment calme pour votre lecture biblique ou votre étude.');
      }
      if (profile.reminderGratitudeEnabled && profile.reminderGratitudeTime === hhmm) {
        fire('gratitude', 'Notez une reconnaissance dans votre journal de gratitude.');
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [profile]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5] dark:bg-[#111316]">
        <Loader2 className="w-5 h-5 animate-spin text-[#1E3A5F] dark:text-[#7EA6D8]" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-[#FBF9F5] dark:bg-[#111316] text-[#1C1917] dark:text-[#F2EFEA] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-[248px] shrink-0 border-r border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#16191D] sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-[#E4DFD6] dark:border-[#2A2F38]">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="font-serif text-xl font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            École du Saint-Esprit
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                    : 'text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA] hover:bg-[#F5F2EC] dark:hover:bg-[#1E2228]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E4DFD6] dark:border-[#2A2F38] space-y-1">
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              section === 'settings'
                ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                : 'text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA] hover:bg-[#F5F2EC] dark:hover:bg-[#1E2228]'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Réglages</span>
          </button>
        </div>
      </aside>

      {/* Mobile slide-over menu */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/45"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 h-full bg-white dark:bg-[#16191D] border-r border-[#E4DFD6] dark:border-[#2A2F38] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#E4DFD6] dark:border-[#2A2F38]">
              <span className="font-serif text-lg font-semibold whitespace-nowrap">
                École du Saint-Esprit
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu"
                className="p-1.5 text-[#57534E] dark:text-[#A6A29A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm cursor-pointer ${
                    section === id
                      ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                      : 'text-[#57534E] dark:text-[#A6A29A]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleNavigate('settings')}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm cursor-pointer ${
                  section === 'settings'
                    ? 'bg-[#1E3A5F]/10 text-[#1E3A5F] dark:bg-[#7EA6D8]/15 dark:text-[#7EA6D8] font-medium'
                    : 'text-[#57534E] dark:text-[#A6A29A]'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Réglages</span>
              </button>
            </nav>
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 sm:h-16 px-4 sm:px-8 border-b border-[#E4DFD6] dark:border-[#2A2F38] bg-[#FBF9F5]/95 dark:bg-[#111316]/95 backdrop-blur-sm sticky top-0 z-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="lg:hidden p-2 rounded-lg text-[#57534E] dark:text-[#A6A29A] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA] truncate">
              {SECTION_TITLES[section]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21] text-xs text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rechercher</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="p-2 rounded-lg border border-[#E4DFD6] dark:border-[#2A2F38] bg-white dark:bg-[#191C21] text-[#57534E] dark:text-[#A6A29A] hover:text-[#1C1917] dark:hover:text-[#F2EFEA] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <OfflineIndicator />

        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-8 pt-6 pb-20 lg:pb-8">
          {loadingData && section === 'dashboard' ? (
            <div className="py-24 flex items-center justify-center gap-2 text-sm text-[#57534E] dark:text-[#A6A29A]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Chargement de votre espace personnel…</span>
            </div>
          ) : (
            <>
              {section === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
              {section === 'bible' && (
                <BibleView
                  onSendToPreaching={(v) => handleSendVerseTo('preaching', v)}
                  onSendToMeditation={(v) => handleSendVerseTo('meditation', v)}
                  onSendToDialogue={(v) => handleSendVerseTo('dialogue', v)}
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
              {section === 'assistant' && <AssistantView />}
              {section === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Mobile compact bottom tab bar (<= 15% viewport height) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 h-14 z-30 bg-white dark:bg-[#16191D] border-t border-[#E4DFD6] dark:border-[#2A2F38] grid grid-cols-5">
        {MOBILE_TABS.map(({ id, label, icon: Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNavigate(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] cursor-pointer ${
                active
                  ? 'text-[#1E3A5F] dark:text-[#7EA6D8] font-medium'
                  : 'text-[#57534E] dark:text-[#A6A29A]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{label}</span>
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
          className="fixed bottom-16 lg:bottom-6 right-6 z-50 px-4 py-2.5 rounded-lg bg-[#1C1917] text-[#FBF9F5] dark:bg-[#F2EFEA] dark:text-[#111316] text-xs font-medium shadow-lg"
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
