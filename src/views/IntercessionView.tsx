import { HandHeart, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { PrayersTab } from './journals/PrayersTab';
import type { PrayerRequest } from '../lib/types';

interface IntercessionViewProps {
  onCreateTestimonyFromPrayer: (prayer: PrayerRequest) => void;
}

export function IntercessionView({ onCreateTestimonyFromPrayer }: IntercessionViewProps) {
  const { prayers } = useWorkspace();
  const { language } = useLanguage();
  const mg = language === 'mg';

  const activeCount = prayers.filter((p) => p.status === 'active').length;
  const waitingCount = prayers.filter((p) => p.status === 'waiting').length;
  const answeredCount = prayers.filter((p) => p.status === 'answered').length;

  return (
    <div className="space-y-6 pb-10">
      <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.14em] uppercase text-[var(--app-gold)]">
              <HandHeart className="h-3.5 w-3.5" />
              <span>{mg ? 'Fanompoana · Fanelanelanana' : 'Ministère · Intercession'}</span>
            </p>
            <h1 className="font-serif text-3xl text-[var(--app-ink)] sm:text-4xl">
              {mg ? 'Vavaka & Fanelanelanana' : 'Prières & Intercession'}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--app-ink-muted)]">
              {mg
                ? 'Arindrao eto ny lohahevitra hivavahana sy ny fanelanelanana ho an’ny fianakaviana, ny fiangonana ary ny firenena. Rehefa voavaly dia ahazoana manoratra fijoroana vavolombelona mivantana.'
                : 'Portez vos sujets de prière personnels et d’intercession pour votre entourage, l’Église et votre appel. Chaque prière exaucée peut être transformée en témoignage écrit.'}
            </p>
          </div>

          <div className="grid shrink-0 grid-cols-3 divide-x divide-[var(--app-border)] rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] text-center">
            <div className="px-4 py-2.5">
              <p className="font-serif text-2xl tabular-nums text-[var(--app-ink)]">{activeCount}</p>
              <p className="text-[11px] text-[var(--app-ink-muted)]">{mg ? 'Mandeha' : 'Actives'}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="font-serif text-2xl tabular-nums text-[var(--app-ink)]">{waitingCount}</p>
              <p className="text-[11px] text-[var(--app-ink-muted)]">{mg ? 'Miandry' : 'En attente'}</p>
            </div>
            <div className="px-4 py-2.5">
              <p className="inline-flex items-center gap-1 font-serif text-2xl tabular-nums text-emerald-700 dark:text-emerald-400">
                {answeredCount}
                <Sparkles className="h-3.5 w-3.5" />
              </p>
              <p className="text-[11px] text-[var(--app-ink-muted)]">{mg ? 'Voavaly' : 'Exaucées'}</p>
            </div>
          </div>
        </div>
      </div>

      <PrayersTab onCreateTestimonyFromPrayer={onCreateTestimonyFromPrayer} />
    </div>
  );
}
