import { useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Compass,
  Crown,
  Dumbbell,
  Feather,
  Flame,
  Footprints,
  HandHeart,
  Heart,
  Leaf,
  Mic,
  Moon,
  Mountain,
  Music,
  Shield,
  Smile,
  Sparkles,
  Star,
  Sun,
  Sunrise,
  Target,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface IconOption {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const GOAL_HABIT_ICONS: IconOption[] = [
  { id: 'Target', label: 'Cible', icon: Target },
  { id: 'Flame', label: 'Persévérance', icon: Flame },
  { id: 'BookOpen', label: 'Lecture', icon: BookOpen },
  { id: 'BookMarked', label: 'Bible', icon: BookMarked },
  { id: 'HandHeart', label: 'Prière', icon: HandHeart },
  { id: 'Heart', label: 'Cœur', icon: Heart },
  { id: 'Sparkles', label: 'Foi', icon: Sparkles },
  { id: 'Crown', label: 'Victoire', icon: Crown },
  { id: 'Trophy', label: 'Réussite', icon: Trophy },
  { id: 'Award', label: 'Récompense', icon: Award },
  { id: 'Compass', label: 'Direction', icon: Compass },
  { id: 'Clock', label: 'Temps', icon: Clock },
  { id: 'Timer', label: 'Focus', icon: Timer },
  { id: 'CalendarDays', label: 'Régularité', icon: CalendarDays },
  { id: 'CheckCircle2', label: 'Validation', icon: CheckCircle2 },
  { id: 'Sun', label: 'Matin', icon: Sun },
  { id: 'Sunrise', label: 'Aube', icon: Sunrise },
  { id: 'Moon', label: 'Soir', icon: Moon },
  { id: 'Music', label: 'Louange', icon: Music },
  { id: 'Feather', label: 'Écriture', icon: Feather },
  { id: 'Mic', label: 'Partage', icon: Mic },
  { id: 'Shield', label: 'Protection', icon: Shield },
  { id: 'Star', label: 'Essentiel', icon: Star },
  { id: 'Zap', label: 'Énergie', icon: Zap },
  { id: 'Footprints', label: 'Marche', icon: Footprints },
  { id: 'Mountain', label: 'Sommet', icon: Mountain },
  { id: 'Leaf', label: 'Croissance', icon: Leaf },
  { id: 'Dumbbell', label: 'Santé', icon: Dumbbell },
  { id: 'Coffee', label: 'Routine', icon: Coffee },
  { id: 'Smile', label: 'Joie', icon: Smile },
];

const ICON_MAP = new Map<string, IconOption>(GOAL_HABIT_ICONS.map((opt) => [opt.id, opt]));

export function getGoalHabitIconComponent(iconId?: string, fallback: string = 'Target'): LucideIcon {
  if (iconId && ICON_MAP.has(iconId)) {
    return ICON_MAP.get(iconId)!.icon;
  }
  return ICON_MAP.get(fallback)?.icon || Target;
}

interface IconPickerProps {
  value?: string;
  defaultIcon?: string;
  onChange: (iconId: string) => void;
  label?: string;
}

export function IconPicker({
  value,
  defaultIcon = 'Target',
  onChange,
  label = 'Icône',
}: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const currentId = value || defaultIcon;
  const currentOpt = ICON_MAP.get(currentId) || ICON_MAP.get(defaultIcon) || GOAL_HABIT_ICONS[0];
  const ActiveIcon = currentOpt.icon;

  return (
    <div className="min-w-0 space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs text-[var(--app-ink)] transition hover:border-[var(--app-accent)]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
            <ActiveIcon className="h-3.5 w-3.5" />
          </span>
          <span className="truncate font-medium">
            {label} : {currentOpt.label}
          </span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-ink-muted)]" />
        )}
      </button>

      {open && (
        <div className="grid grid-cols-6 gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-2.5 sm:grid-cols-10">
          {GOAL_HABIT_ICONS.map((opt) => {
            const IconComp = opt.icon;
            const selected = currentId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.label}
                aria-label={opt.label}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`flex h-9 w-full cursor-pointer items-center justify-center rounded-lg border transition ${
                  selected
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent)] text-white'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-muted)] hover:border-[var(--app-accent)] hover:text-[var(--app-ink)]'
                }`}
              >
                <IconComp className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
