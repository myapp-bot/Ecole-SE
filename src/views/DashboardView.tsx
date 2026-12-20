import { ArrowRight, Bell, BookMarked, BookOpen, Compass, Feather, Flame, Headphones, Heart, MessageSquare, Mic, Sparkles } from 'lucide-react';
import {
  ASSETS,
  computeGratitudeStreak,
  formatFrenchDate,
  getDailyVerse,
  GOAL_CATEGORIES,
  PRAYER_STATUS_LABELS,
} from '../lib/constants';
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
  const verse = getDailyVerse();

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

  const currentReading = [...books]
    .filter((b) => b.progressPercent < 100)
    .sort((a, b) => b.progressPercent - a.progressPercent)[0] || books[0];

  const todayFormatted = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const activeReminders = [
    profile?.reminderPrayerEnabled && { label: 'Prière quotidienne', time: profile.reminderPrayerTime || '07:30' },
    profile?.reminderReadingEnabled && { label: 'Lecture biblique & étude', time: profile.reminderReadingTime || '20:30' },
    profile?.reminderGratitudeEnabled && { label: 'Journal de gratitude', time: profile.reminderGratitudeTime || '21:15' },
  ].filter(Boolean) as { label: string; time: string }[];

  const displayName = profile?.displayName?.split(' ')[0] || 'bienvenue';

  return (
    <div className="space-y-8 pb-10">
      {/* Editorial Hero Banner */}
      <section className="relative rounded-xl overflow-hidden min-h-[260px] flex items-end bg-[#1F242A]">
        <img
          src={ASSETS.heroMorning}
          alt="Table de méditation baignée de lumière matinale"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/48 to-black/15" />
        <div className="relative z-10 w-full p-5 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl min-w-0 text-white">
            <p className="text-xs tracking-[0.14em] uppercase text-white/75 mb-2 capitalize">
              {todayFormatted}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[2.65rem] font-medium leading-[1.12] mb-3 break-words">
              Bonjour, {displayName}.
            </h1>
            <p className="text-sm sm:text-[15px] text-white/88 leading-relaxed max-w-xl">
              {verse.encouragement}
            </p>
          </div>
          <div className="lg:max-w-sm lg:text-right text-white/95">
            <p className="text-xs tracking-[0.12em] uppercase text-[#E2C996] mb-1.5">
              Méditation du jour · {verse.reference}
            </p>
            <p className="font-serif italic text-xl leading-snug">
              « {verse.text} »
            </p>
          </div>
        </div>
      </section>

      {/* 4-Column Quiet Key Figures Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E4DFD6] dark:border-[#2A2F38] divide-y lg:divide-y-0 lg:divide-x divide-[#E4DFD6] dark:divide-[#2A2F38]">
        <div className="py-5 pr-4 lg:px-6 first:pl-0">
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-1">Objectifs en cours</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {activeGoals.length}
            <span className="font-sans text-xs text-[#57534E] dark:text-[#A6A29A] ml-2">
              {avgGoalProgress}% en moyenne
            </span>
          </p>
          {completedGoalsCount > 0 && (
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5 tabular-nums">
              {completedGoalsCount} atteint{completedGoalsCount > 1 ? 's' : ''}
            </p>
          )}
        </div>
        <div className="py-5 pl-4 lg:px-6">
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-1">Régularité gratitude</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {streak}
            <span className="font-sans text-xs text-[#57534E] dark:text-[#A6A29A] ml-2">
              jour{streak > 1 ? 's' : ''} de suite
            </span>
          </p>
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5 tabular-nums">
            {gratitude.length} note{gratitude.length > 1 ? 's' : ''} enregistrée{gratitude.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="py-5 pr-4 lg:px-6">
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-1">Vie de prière</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {activePrayers.length}
            <span className="font-sans text-xs text-[#57534E] dark:text-[#A6A29A] ml-2">
              sujet{activePrayers.length > 1 ? 's' : ''} actif{activePrayers.length > 1 ? 's' : ''}
            </span>
          </p>
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5 tabular-nums">
            {answeredPrayers.length} exaucée{answeredPrayers.length > 1 ? 's' : ''} · {testimonies.length} témoignage{testimonies.length > 1 ? 's' : ''}
          </p>
        </div>
        <div className="py-5 pl-4 lg:px-6">
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-1">Bibliothèque EPUB</p>
          <p className="font-serif text-3xl tabular-nums text-[#1C1917] dark:text-[#F2EFEA]">
            {books.length}
            <span className="font-sans text-xs text-[#57534E] dark:text-[#A6A29A] ml-2">
              livre{books.length > 1 ? 's' : ''}
            </span>
          </p>
          <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5 tabular-nums">
            {dialogues.length} dialogue{dialogues.length > 1 ? 's' : ''} spirituel{dialogues.length > 1 ? 's' : ''}
          </p>
        </div>
      </section>

      {/* Daily Shortcuts */}
      <section>
        <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA] mb-4">
          Raccourcis quotidiens
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('journals', 'gratitude')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <Heart className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Noter une gratitude</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              Reconnaissance et bénédictions du jour
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('journals', 'dialogue')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <Feather className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Dialogue à deux voies</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              Prière, lecture biblique et discernement
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <BookOpen className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Bibliothèque EPUB</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              Lire, annoter et analyser vos livres
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <MessageSquare className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Assistant d’étude</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              Approfondir un texte ou un thème
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('affirmations')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[var(--app-accent)] transition-colors cursor-pointer group"
          >
            <Flame className="w-4 h-4 text-[var(--app-gold)] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Déclarations & Visualisation</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1 tabular-nums">
              {affirmations.length} déclaration{affirmations.length > 1 ? 's' : ''} · Compteur & souffle
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bible')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <BookMarked className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Sainte Bible</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              {bibles.length} version{bibles.length > 1 ? 's' : ''} · Lecture & comparaison
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('meditation')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <Sparkles className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Méditation profonde</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              {meditations.length} session{meditations.length > 1 ? 's' : ''} · Voix en boucle & ambiance
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('preaching')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <Mic className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Atelier de prédication</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              {sermons.length} message{sermons.length > 1 ? 's' : ''} · IA & Mode Chaire
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sermonNotes')}
            className="text-left p-5 rounded-xl bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] hover:border-[#1E3A5F] dark:hover:border-[#7EA6D8] transition-colors cursor-pointer group"
          >
            <Headphones className="w-4 h-4 text-[#8B6D3B] dark:text-[#C4A56E] mb-3" />
            <p className="font-medium text-sm text-[#1C1917] dark:text-[#F2EFEA] flex items-center justify-between">
              <span>Notes de sermons</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-40 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
            </p>
            <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1">
              {sermonNotes.length} enregistrement{sermonNotes.length > 1 ? 's' : ''} audio compressé
            </p>
          </button>
        </div>
      </section>

      {/* Main 2-column summary grid */}
      <div className="grid lg:grid-cols-3 gap-8 items-start">
        {/* Active Goals */}
        <section className="lg:col-span-2 bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <h2 className="font-serif text-2xl text-[#1C1917] dark:text-[#F2EFEA]">
              Progression de vos objectifs
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Tout voir
            </button>
          </div>

          {activeGoals.length === 0 ? (
            <div className="py-8 text-center">
              <Compass className="w-6 h-6 text-[#8B6D3B] dark:text-[#C4A56E] mx-auto mb-3 opacity-80" />
              <p className="text-sm text-[#57534E] dark:text-[#A6A29A] mb-4">
                Aucun objectif spirituel actif pour le moment.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1E3A5F] text-white dark:bg-[#7EA6D8] dark:text-[#111316] hover:opacity-90 transition-opacity cursor-pointer"
              >
                Créer un objectif
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#ECE7DF] dark:divide-[#262B33]">
              {activeGoals.slice(0, 4).map((goal) => {
                const pct = Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
                return (
                  <div key={goal.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-4 mb-1.5">
                      <div>
                        <p className="text-sm font-medium text-[#1C1917] dark:text-[#F2EFEA]">
                          {goal.title}
                        </p>
                        <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5">
                          {GOAL_CATEGORIES[goal.category as GoalCategory] || goal.category}
                          {goal.deadline ? ` · Échéance ${formatFrenchDate(goal.deadline)}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-medium tabular-nums text-[#57534E] dark:text-[#A6A29A] shrink-0">
                        {goal.currentValue}/{goal.targetValue} {goal.unit || ''} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#EFEBE3] dark:bg-[#252A32] overflow-hidden mt-2">
                      <div
                        className="h-full bg-[#1E3A5F] dark:bg-[#7EA6D8] rounded-full transition-all duration-200"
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
            <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6">
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mb-2">Reprendre la lecture</p>
              <h3 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA] leading-snug">
                {currentReading.title}
              </h3>
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-1 mb-4">
                {currentReading.author} · <span className="tabular-nums">{currentReading.progressPercent}%</span> lu
              </p>
              <div className="w-full h-1.5 rounded-full bg-[#EFEBE3] dark:bg-[#252A32] overflow-hidden mb-4">
                <div
                  className="h-full bg-[#8B6D3B] dark:bg-[#C4A56E] rounded-full"
                  style={{ width: `${currentReading.progressPercent}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => onNavigate('library', undefined, currentReading.id)}
                className="text-xs font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
              >
                Ouvrir le lecteur
              </button>
            </section>
          )}

          <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                Rappels quotidiens
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
              >
                Configurer
              </button>
            </div>
            {activeReminders.length === 0 ? (
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A] leading-relaxed">
                Aucun rappel activé. Configurez vos horaires de prière, lecture ou gratitude dans les préférences.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {activeReminders.map((r) => (
                  <li key={r.label} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[#1C1917] dark:text-[#F2EFEA]">
                      <Bell className="w-3.5 h-3.5 text-[#8B6D3B] dark:text-[#C4A56E]" />
                      {r.label}
                    </span>
                    <span className="tabular-nums text-[#57534E] dark:text-[#A6A29A]">{r.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white dark:bg-[#191C21] border border-[#E4DFD6] dark:border-[#2A2F38] rounded-xl p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="font-serif text-xl text-[#1C1917] dark:text-[#F2EFEA]">
                Prières récentes
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('journals', 'prayers')}
                className="text-xs font-medium text-[#1E3A5F] dark:text-[#7EA6D8] hover:underline cursor-pointer"
              >
                Ouvrir
              </button>
            </div>
            {prayers.length === 0 ? (
              <p className="text-xs text-[#57534E] dark:text-[#A6A29A]">
                Ajoutez votre premier sujet de prière pour suivre vos intercessions.
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[#ECE7DF] dark:divide-[#262B33]">
                {prayers.slice(0, 3).map((p) => (
                  <li key={p.id} className="pt-3 first:pt-0">
                    <p className="text-sm text-[#1C1917] dark:text-[#F2EFEA] truncate">{p.title}</p>
                    <p className="text-xs text-[#57534E] dark:text-[#A6A29A] mt-0.5">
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
