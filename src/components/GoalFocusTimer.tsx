import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  Music,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AmbientSoundEngine } from '../lib/audio';
import { AMBIENT_SOUNDS, todayIso } from '../lib/constants';
import { notifyLocalExtrasMutated } from '../lib/extrasEvents';
import type { HabitItem } from '../lib/goalExtras';
import type { AmbientSoundId, SpiritualGoal } from '../lib/types';

export interface GoalFocusSession {
  id: string;
  goalId: string;
  goalTitle: string;
  habitId?: string;
  habitTitle?: string;
  mode: 'pomodoro' | 'session';
  durationMinutes: number;
  date: string; // YYYY-MM-DD
  completedAt: string; // ISO
  note?: string;
}

const SESSIONS_KEY = 'ese_goal_sessions_v1';

export function loadGoalSessions(): GoalFocusSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GoalFocusSession[]) : [];
  } catch {
    return [];
  }
}

export function saveGoalSessions(list: GoalFocusSession[]): void {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(list.slice(0, 200)));
    notifyLocalExtrasMutated();
  } catch {
    // ignore quota
  }
}

export function computeFocusStreak(sessions: GoalFocusSession[]): number {
  const days = new Set(sessions.map((s) => s.date).filter(Boolean));
  if (days.size === 0) return 0;
  let streak = 0;
  const cursor = new Date();
  if (!days.has(todayIso())) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (days.has(key)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    // ignore audio block
  }
}

function formatTimer(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const POMODORO_PRESETS = [
  { id: '25-5', label: '25 / 5', focus: 25, rest: 5 },
  { id: '50-10', label: '50 / 10', focus: 50, rest: 10 },
  { id: '15-3', label: '15 / 3', focus: 15, rest: 3 },
];

interface GoalFocusTimerProps {
  goals: SpiritualGoal[];
  habits?: HabitItem[];
  sessions: GoalFocusSession[];
  initialGoalId?: string;
  initialHabitId?: string;
  onSessionCompleted: (session: GoalFocusSession, autoTrack: boolean) => void;
  onDeleteSession: (id: string) => void;
  onClose?: () => void;
}

export function GoalFocusTimer({
  goals,
  habits = [],
  sessions,
  initialGoalId,
  initialHabitId,
  onSessionCompleted,
  onDeleteSession,
  onClose,
}: GoalFocusTimerProps) {
  const [mode, setMode] = useState<'pomodoro' | 'session'>('pomodoro');
  const [presetId, setPresetId] = useState('25-5');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [autoIncrement, setAutoIncrement] = useState(true);
  const [note, setNote] = useState('');
  const [ambientTrack, setAmbientTrack] = useState<AmbientSoundId>(() => {
    try {
      return (localStorage.getItem('ese_pomodoro_ambient_v1') as AmbientSoundId) || 'none';
    } catch {
      return 'none';
    }
  });
  const [ambientVolume, setAmbientVolume] = useState<number>(() => {
    try {
      const val = Number(localStorage.getItem('ese_pomodoro_ambient_vol_v1'));
      return Number.isFinite(val) && val >= 0 && val <= 1 ? val : 0.35;
    } catch {
      return 0.35;
    }
  });
  const [customAudioName, setCustomAudioName] = useState<string>('');
  const [customAudioUrl, setCustomAudioUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  const [selectedHabitId, setSelectedHabitId] = useState<string>(
    initialHabitId || habits[0]?.id || ''
  );
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    initialGoalId || ''
  );

  const phaseTotalRef = useRef(focusMinutes * 60);
  const ambientEngineRef = useRef<AmbientSoundEngine | null>(null);
  const customAudioRef = useRef<HTMLAudioElement | null>(null);
  const customFileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up object URL & ambient engine on unmount
  useEffect(() => {
    return () => {
      ambientEngineRef.current?.stop();
      if (customAudioRef.current) {
        customAudioRef.current.pause();
      }
      if (customAudioUrl) {
        URL.revokeObjectURL(customAudioUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist ambient preference
  useEffect(() => {
    try {
      if (ambientTrack !== 'custom') {
        localStorage.setItem('ese_pomodoro_ambient_v1', ambientTrack);
      }
      localStorage.setItem('ese_pomodoro_ambient_vol_v1', String(ambientVolume));
    } catch {
      // ignore
    }
  }, [ambientTrack, ambientVolume]);

  // Sync ambient audio playback with timer running state (or manual preview)
  useEffect(() => {
    const shouldPlay = (running || previewPlaying) && ambientTrack !== 'none';
    if (!ambientEngineRef.current) {
      ambientEngineRef.current = new AmbientSoundEngine();
    }
    if (shouldPlay && ambientTrack === 'custom' && customAudioUrl) {
      ambientEngineRef.current.stop();
      if (!customAudioRef.current) {
        customAudioRef.current = new Audio(customAudioUrl);
        customAudioRef.current.loop = true;
      } else if (customAudioRef.current.src !== customAudioUrl) {
        customAudioRef.current.src = customAudioUrl;
      }
      customAudioRef.current.volume = ambientVolume;
      customAudioRef.current.play().catch(() => {});
    } else if (shouldPlay && ambientTrack !== 'custom') {
      if (customAudioRef.current) {
        customAudioRef.current.pause();
      }
      ambientEngineRef.current.start(ambientTrack, ambientVolume);
    } else {
      ambientEngineRef.current.stop();
      if (customAudioRef.current) {
        customAudioRef.current.pause();
      }
    }
  }, [running, previewPlaying, ambientTrack, ambientVolume, customAudioUrl]);

  const handlePickCustomAudio = (file: File | null) => {
    if (!file) return;
    if (customAudioUrl) URL.revokeObjectURL(customAudioUrl);
    const nextUrl = URL.createObjectURL(file);
    setCustomAudioUrl(nextUrl);
    setCustomAudioName(file.name);
    setAmbientTrack('custom');
  };

  useEffect(() => {
    if (initialGoalId !== undefined) {
      setSelectedGoalId(initialGoalId);
    }
  }, [initialGoalId]);

  useEffect(() => {
    if (initialHabitId !== undefined) {
      setSelectedHabitId(initialHabitId);
      const h = habits.find((x) => x.id === initialHabitId);
      if (h?.linkedGoalId) {
        setSelectedGoalId(h.linkedGoalId);
      }
    }
  }, [initialHabitId, habits]);

  const activeHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) || null,
    [habits, selectedHabitId]
  );

  const activeGoal = useMemo(() => {
    const gid = selectedGoalId || activeHabit?.linkedGoalId || '';
    return goals.find((g) => g.id === gid) || null;
  }, [goals, selectedGoalId, activeHabit]);

  const applyPreset = (id: string) => {
    const p = POMODORO_PRESETS.find((x) => x.id === id);
    if (!p) return;
    setRunning(false);
    setPresetId(p.id);
    setFocusMinutes(p.focus);
    setBreakMinutes(p.rest);
    setPhase('focus');
    phaseTotalRef.current = p.focus * 60;
    setSecondsLeft(p.focus * 60);
  };

  const handleSwitchMode = (nextMode: 'pomodoro' | 'session') => {
    setRunning(false);
    setMode(nextMode);
    if (nextMode === 'pomodoro') {
      setPhase('focus');
      phaseTotalRef.current = focusMinutes * 60;
      setSecondsLeft(focusMinutes * 60);
    } else {
      setElapsedSec(0);
    }
  };

  const completeCurrentSession = (mins: number) => {
    const durationMinutes = Math.max(1, Math.round(mins));
    const entry: GoalFocusSession = {
      id: `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      goalId: activeGoal?.id || '',
      goalTitle: activeHabit?.title || activeGoal?.title || 'Session d’habitude',
      habitId: activeHabit?.id,
      habitTitle: activeHabit?.title,
      mode,
      durationMinutes,
      date: todayIso(),
      completedAt: new Date().toISOString(),
      note: note.trim() || undefined,
    };
    onSessionCompleted(entry, Boolean(autoIncrement && (activeHabit || activeGoal)));
    setNote('');
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (mode === 'session') {
        setElapsedSec((prev) => prev + 1);
      } else {
        setSecondsLeft((prev) => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  useEffect(() => {
    if (!running || mode !== 'pomodoro' || secondsLeft > 0) return;
    if (soundEnabled) playGentleChime();
    if (phase === 'focus') {
      completeCurrentSession(focusMinutes);
      setPhase('break');
      phaseTotalRef.current = breakMinutes * 60;
      setSecondsLeft(breakMinutes * 60);
    } else {
      setRunning(false);
      setPhase('focus');
      phaseTotalRef.current = focusMinutes * 60;
      setSecondsLeft(focusMinutes * 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mode, secondsLeft, phase, focusMinutes, breakMinutes, soundEnabled]);

  const handleReset = () => {
    setRunning(false);
    if (mode === 'pomodoro') {
      phaseTotalRef.current = (phase === 'focus' ? focusMinutes : breakMinutes) * 60;
      setSecondsLeft(phaseTotalRef.current);
    } else {
      setElapsedSec(0);
    }
  };

  const handleFinishEarly = () => {
    setRunning(false);
    if (mode === 'session') {
      if (elapsedSec < 30) return;
      completeCurrentSession(elapsedSec / 60);
      setElapsedSec(0);
    } else if (phase === 'focus') {
      const workedSec = Math.max(0, phaseTotalRef.current - secondsLeft);
      if (workedSec >= 60) {
        completeCurrentSession(workedSec / 60);
      }
      phaseTotalRef.current = focusMinutes * 60;
      setSecondsLeft(focusMinutes * 60);
    }
  };

  const today = todayIso();
  const todaySessions = sessions.filter((s) => s.date === today);
  const todayMinutes = todaySessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const streak = computeFocusStreak(sessions);

  const progress =
    mode === 'pomodoro'
      ? Math.min(1, Math.max(0, 1 - secondsLeft / Math.max(1, phaseTotalRef.current)))
      : Math.min(1, (elapsedSec % 3600) / 3600);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-5 w-5 text-[var(--app-accent)]" />
          <div>
            <h2 className="font-serif text-xl font-semibold text-[var(--app-ink)]">
              Pomodoro & Sessions d’habitudes
            </h2>
            <p className="text-[11px] text-[var(--app-ink-muted)]">
              Concentrez-vous sur une habitude avec musique ou ambiance de fond et validez votre série.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Couper la clochette' : 'Activer la clochette'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le minuteur"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher & Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-[var(--app-border)] bg-[var(--app-surface-muted)] p-1 text-xs">
          <button
            type="button"
            onClick={() => handleSwitchMode('pomodoro')}
            className={`cursor-pointer rounded-md px-3 py-1 font-semibold ${
              mode === 'pomodoro'
                ? 'bg-[var(--app-surface)] text-[var(--app-ink)]'
                : 'text-[var(--app-ink-muted)]'
            }`}
          >
            Pomodoro
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('session')}
            className={`cursor-pointer rounded-md px-3 py-1 font-semibold ${
              mode === 'session'
                ? 'bg-[var(--app-surface)] text-[var(--app-ink)]'
                : 'text-[var(--app-ink-muted)]'
            }`}
          >
            Session libre
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium tabular-nums text-[var(--app-ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            {todayMinutes} min aujourd’hui
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {todaySessions.length} session{todaySessions.length > 1 ? 's' : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-[var(--app-gold)]" />
            Série {streak} j
          </span>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        {/* Circular Timer Ring */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-4">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 136 136">
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                className="text-[var(--app-border)]"
              />
              <circle
                cx="68"
                cy="68"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className={`transition-all duration-300 ${
                  mode === 'pomodoro' && phase === 'break'
                    ? 'text-emerald-600'
                    : 'text-[var(--app-accent)]'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--app-ink-muted)]">
                {mode === 'session'
                  ? 'Chrono'
                  : phase === 'focus'
                    ? 'Focus'
                    : 'Pause'}
              </span>
              <span className="font-mono text-2xl font-bold tabular-nums text-[var(--app-ink)]">
                {formatTimer(mode === 'pomodoro' ? secondsLeft : elapsedSec)}
              </span>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((v) => !v)}
              className="app-accent-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-semibold"
            >
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> Démarrer
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Réinitialiser"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFinishEarly}
              title="Terminer et enregistrer la session"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] text-emerald-700 hover:border-emerald-600 dark:text-emerald-400"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Settings & Linked Goal */}
        <div className="flex flex-col justify-between gap-3">
          <div className="space-y-3">
            {mode === 'pomodoro' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[var(--app-ink-muted)]">Rythme :</span>
                {POMODORO_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                      presetId === p.id
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)]'
                    }`}
                  >
                    {p.label} min
                  </button>
                ))}
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--app-ink-muted)]">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={focusMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(120, Number(e.target.value) || 25));
                      setPresetId('custom');
                      setFocusMinutes(val);
                      if (!running && phase === 'focus') {
                        phaseTotalRef.current = val * 60;
                        setSecondsLeft(val * 60);
                      }
                    }}
                    aria-label="Minutes de concentration"
                    className="w-12 rounded border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 text-center tabular-nums text-[var(--app-ink)]"
                  />
                  <span>/</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={breakMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                      setPresetId('custom');
                      setBreakMinutes(val);
                      if (!running && phase === 'break') {
                        phaseTotalRef.current = val * 60;
                        setSecondsLeft(val * 60);
                      }
                    }}
                    aria-label="Minutes de pause"
                    className="w-11 rounded border border-[var(--app-border)] bg-[var(--app-bg)] px-1.5 py-0.5 text-center tabular-nums text-[var(--app-ink)]"
                  />
                </div>
              </div>
            )}

            {habits.length > 0 && (
              <label className="block space-y-1 text-xs">
                <span className="text-[var(--app-ink-muted)]">Habitude pratiquée</span>
                <select
                  value={selectedHabitId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedHabitId(nextId);
                    const matched = habits.find((x) => x.id === nextId);
                    if (matched?.linkedGoalId) {
                      setSelectedGoalId(matched.linkedGoalId);
                    }
                  }}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
                >
                  <option value="">— Session libre (sans habitude liée) —</option>
                  {habits.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--app-ink-muted)]">Objectif lié (facultatif)</span>
              <select
                value={selectedGoalId}
                onChange={(e) => setSelectedGoalId(e.target.value)}
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
              >
                <option value="">— Aucun objectif lié —</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.currentValue}/{g.targetValue} {g.unit || ''})
                  </option>
                ))}
              </select>
            </label>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
              placeholder="Note courte (ex : Psaume 51, intercession famille…)"
              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)]"
            />

            {(activeHabit || activeGoal) && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--app-ink-muted)]">
                <input
                  type="checkbox"
                  checked={autoIncrement}
                  onChange={(e) => setAutoIncrement(e.target.checked)}
                  className="accent-[var(--app-accent)]"
                />
                <span>
                  {activeHabit
                    ? `Cocher « ${activeHabit.title} » aujourd’hui${activeGoal ? ` (+1 sur « ${activeGoal.title} »)` : ''}`
                    : `Avancer « ${activeGoal?.title} » de +1 à la fin de la session`}
                </span>
              </label>
            )}

            {/* Background Music / Ambient Soundscape */}
            <div className="space-y-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-ink)]">
                  <Music className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  Musique / Ambiance de fond
                </span>
                {ambientTrack !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setPreviewPlaying((v) => !v)}
                    className="cursor-pointer rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-accent)] hover:border-[var(--app-accent)]"
                  >
                    {previewPlaying || running ? 'Couper l’écoute' : 'Tester le son'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {AMBIENT_SOUNDS.filter((s) => s.id !== 'custom').map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setAmbientTrack(s.id)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                      ambientTrack === s.id
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => customFileInputRef.current?.click()}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                    ambientTrack === 'custom'
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)]'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  {customAudioName ? customAudioName.slice(0, 18) : 'Audio local'}
                </button>
                <input
                  ref={customFileInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handlePickCustomAudio(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </div>

              {ambientTrack !== 'none' && (
                <div className="flex items-center gap-2 pt-0.5 text-[11px] text-[var(--app-ink-muted)]">
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={ambientVolume}
                    onChange={(e) => setAmbientVolume(Number(e.target.value))}
                    aria-label="Volume de l’ambiance"
                    className="h-1.5 flex-1 accent-[var(--app-accent)]"
                  />
                  <span className="w-8 text-right tabular-nums">
                    {Math.round(ambientVolume * 100)}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {sessions.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--app-border)] pt-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--app-ink-muted)]">
                Dernières sessions enregistrées
              </p>
              <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                {sessions.slice(0, 6).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--app-bg)] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--app-ink)]">
                        {s.durationMinutes} min
                      </span>{' '}
                      <span className="text-[var(--app-ink-muted)]">
                        · {s.mode === 'pomodoro' ? 'Pomodoro' : 'Session'} · {s.goalTitle}
                        {s.note ? ` — ${s.note}` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(s.id)}
                      aria-label="Supprimer la session"
                      className="shrink-0 cursor-pointer text-[var(--app-ink-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
