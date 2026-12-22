import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles, X } from 'lucide-react';
import {
  AI_PLAN_THEMES,
  buildCuratedThemePlan,
  normalizeAiPlanResponse,
  type PlanPace,
  type ReadingPlan,
} from '../lib/readingPlans';

interface AiReadingPlanWizardProps {
  open: boolean;
  onClose: () => void;
  onCreated: (plan: ReadingPlan, usedFallback: boolean) => void;
}

const DURATIONS = [
  { value: 7, label: '7 jours', desc: 'Un temps court pour démarrer en paix' },
  { value: 14, label: '14 jours', desc: 'Deux semaines pour ancrer une habitude' },
  { value: 21, label: '21 jours', desc: 'Un parcours transformateur en profondeur' },
  { value: 30, label: '30 jours', desc: 'Un mois complet de marche guidée' },
];

const PACES: { value: PlanPace; label: string; time: string; desc: string }[] = [
  { value: 'gentle', label: 'Doux', time: '~5 min / jour', desc: '1 court passage et une piste simple' },
  { value: 'balanced', label: 'Équilibré', time: '~15 min / jour', desc: '1 chapitre complet à méditer calmement' },
  { value: 'deep', label: 'Approfondi', time: '~25 min / jour', desc: 'Lecture élargie et réflexion enrichie' },
];

const STEP_PROMPTS: Record<number, string> = {
  1: 'Je vais vous poser quelques questions rapides pour bâtir un plan adapté à votre saison.',
  2: 'Précisez ce que vous portez dans votre cœur (ou choisissez une piste ci-dessous).',
  3: 'Choisissez la durée et le rythme qui conviennent réellement à vos journées.',
  4: 'Tout est prêt. Je vais composer votre parcours biblique jour après jour.',
};

export function AiReadingPlanWizard({ open, onClose, onCreated }: AiReadingPlanWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedThemeId, setSelectedThemeId] = useState<string>(AI_PLAN_THEMES[0].id);
  const [focusDetail, setFocusDetail] = useState('');
  const [durationDays, setDurationDays] = useState(14);
  const [pace, setPace] = useState<PlanPace>('balanced');
  const [generating, setGenerating] = useState(false);

  if (!open) return null;

  const activeTheme = AI_PLAN_THEMES.find((t) => t.id === selectedThemeId) || AI_PLAN_THEMES[0];

  const handleClose = () => {
    if (generating) return;
    setStep(1);
    onClose();
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/ai/reading-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          themeLabel: activeTheme.label,
          focusDetail: focusDetail.trim(),
          durationDays,
          pace,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          name?: string;
          description?: string;
          days?: Array<{ day?: number; title?: string; bookName?: string; chapter?: number; note?: string }>;
        };
        const plan = normalizeAiPlanResponse(data, selectedThemeId, focusDetail, durationDays);
        onCreated(plan, false);
        setStep(1);
        setFocusDetail('');
        onClose();
        return;
      }
      // Graceful curated fallback if server AI unavailable
      const fallbackPlan = buildCuratedThemePlan(selectedThemeId, focusDetail, durationDays, pace);
      onCreated(fallbackPlan, true);
      setStep(1);
      setFocusDetail('');
      onClose();
    } catch {
      const fallbackPlan = buildCuratedThemePlan(selectedThemeId, focusDetail, durationDays, pace);
      onCreated(fallbackPlan, true);
      setStep(1);
      setFocusDetail('');
      onClose();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[var(--app-bg)] text-[var(--app-ink)]"
      role="dialog"
      aria-modal="true"
      aria-label="Créer un plan personnalisé assisté par l’IA"
    >
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--app-border)] bg-[var(--app-surface)] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/icon.svg" alt="" className="h-7 w-7 shrink-0 rounded-lg" />
          <span className="truncate text-sm font-semibold text-[var(--app-ink)]">
            École du Saint-Esprit
          </span>
        </div>
        <button
          type="button"
          onClick={handleClose}
          disabled={generating}
          aria-label="Fermer"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-bg)] text-[var(--app-ink-muted)] hover:text-[var(--app-ink)] disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Main Scrollable Content */}
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col overflow-y-auto px-4 py-5 sm:px-6">
        <h1 className="font-serif text-3xl font-semibold text-[var(--app-ink)]">
          Nouveau plan
        </h1>

        {/* 4-segment progress bar (Ethan Bible style) */}
        <div className="mt-3 flex items-center gap-3">
          <div className="grid flex-1 grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= step ? 'bg-[#C46B20]' : 'bg-[var(--app-border)]'
                }`}
              />
            ))}
          </div>
          <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--app-ink-muted)]">
            Étape {step} sur 4
          </span>
        </div>

        {/* Friendly guided speech bubble */}
        <div className="mt-5 flex items-start gap-3">
          <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#C46B20]/30 bg-[#C46B20]/10 text-[#C46B20]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 text-sm leading-relaxed text-[var(--app-ink)] shadow-xs">
            {STEP_PROMPTS[step]}
          </div>
        </div>

        {/* Step Body */}
        <div className="mt-6 flex-1 pb-24">
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-[var(--app-ink-muted)]">
                Sur quoi aimeriez-vous vous concentrer ?
              </p>
              <div className="space-y-2.5">
                {AI_PLAN_THEMES.map((theme) => {
                  const active = theme.id === selectedThemeId;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        setSelectedThemeId(theme.id);
                        setStep(2);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border p-3 text-left transition ${
                        active
                          ? 'border-[#C46B20] bg-[var(--app-surface)] shadow-sm ring-1 ring-[#C46B20]/25'
                          : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                      }`}
                    >
                      <div
                        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-2xl shadow-inner ${theme.gradient}`}
                      >
                        <span aria-hidden="true">{theme.emoji}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[var(--app-ink)]">{theme.label}</p>
                        <p className="mt-0.5 text-xs leading-snug text-[var(--app-ink-muted)]">
                          {theme.subtitle}
                        </p>
                      </div>
                      {active && (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C46B20] text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm font-medium text-[var(--app-ink-muted)]">
                Thème choisi : <strong className="text-[var(--app-ink)]">{activeTheme.label}</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                {activeTheme.focusSuggestions.map((chip) => {
                  const selected = focusDetail === chip;
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setFocusDetail(chip)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        selected
                          ? 'border-[#C46B20] bg-[#C46B20]/10 text-[#C46B20]'
                          : 'border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink)] hover:border-[var(--app-border-strong)]'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--app-ink-muted)]">
                  Votre intention ou situation (optionnel)
                </span>
                <textarea
                  rows={4}
                  value={focusDetail}
                  onChange={(e) => setFocusDetail(e.target.value)}
                  placeholder="Ex: Je traverse une période de choix importants et je veux retrouver la paix dans la Parole…"
                  className="w-full rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3.5 text-sm text-[var(--app-ink)] placeholder:text-[var(--app-ink-muted)] focus:border-[#C46B20] focus:outline-none"
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <p className="text-sm font-medium text-[var(--app-ink-muted)]">
                  Combien de jours souhaitez-vous marcher avec ce plan ?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {DURATIONS.map((d) => {
                    const active = durationDays === d.value;
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => setDurationDays(d.value)}
                        className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-[#C46B20] bg-[#C46B20]/10'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                        }`}
                      >
                        <p className="font-serif text-xl font-semibold text-[var(--app-ink)]">
                          {d.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[var(--app-ink-muted)]">
                          {d.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-medium text-[var(--app-ink-muted)]">
                  Quel rythme quotidien préférez-vous ?
                </p>
                <div className="space-y-2">
                  {PACES.map((p) => {
                    const active = pace === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setPace(p.value)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-[#C46B20] bg-[#C46B20]/10'
                            : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[var(--app-border-strong)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--app-ink)]">
                            {p.label}{' '}
                            <span className="text-xs font-normal text-[var(--app-ink-muted)]">
                              · {p.time}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--app-ink-muted)]">{p.desc}</p>
                        </div>
                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-[#C46B20]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xl ${activeTheme.gradient}`}
                  >
                    <span aria-hidden="true">{activeTheme.emoji}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C46B20]">
                      Récapitulatif
                    </p>
                    <h2 className="truncate font-serif text-xl font-semibold text-[var(--app-ink)]">
                      {activeTheme.label}
                    </h2>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 border-t border-[var(--app-border)] pt-3 text-xs">
                  <div>
                    <dt className="text-[var(--app-ink-muted)]">Durée</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--app-ink)]">{durationDays} jours</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--app-ink-muted)]">Rythme</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--app-ink)]">
                      {PACES.find((p) => p.value === pace)?.label} ({PACES.find((p) => p.value === pace)?.time})
                    </dd>
                  </div>
                  {focusDetail.trim() && (
                    <div className="col-span-2">
                      <dt className="text-[var(--app-ink-muted)]">Intention personnelle</dt>
                      <dd className="mt-0.5 text-[var(--app-ink)]">{focusDetail.trim()}</dd>
                    </div>
                  )}
                </dl>
              </div>
              <p className="text-xs leading-relaxed text-[var(--app-ink-muted)]">
                Chaque jour inclura un lien direct vers le chapitre exact dans votre Bible locale et une piste de réflexion sobre à vérifier dans la Parole. Si vous êtes hors ligne, un parcours biblique adapté est généré automatiquement.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <button
          type="button"
          disabled={step === 1 || generating}
          onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 text-xs font-medium text-[var(--app-ink)] disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>

        {step < 4 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#C46B20] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[#AA5A18]"
          >
            Continuer
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-[#C46B20] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[#AA5A18] disabled:opacity-65"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Création du plan…
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Générer mon plan avec l’IA
              </>
            )}
          </button>
        )}
      </footer>
    </div>
  );
}
