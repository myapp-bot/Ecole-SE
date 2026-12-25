import { useEffect, useMemo, useState } from 'react';
import { BarChart3, RotateCcw } from 'lucide-react';
import {
  clearAiUsageEntries,
  computeAiUsageSummary,
  loadAiUsageEntries,
  subscribeAiUsage,
  type AiUsageEntry,
} from '../lib/aiUsage';

function formatUsd(amount: number): string {
  if (amount <= 0) return '0,00 $';
  if (amount < 0.01) return '< 0,01 $';
  return `${amount.toFixed(2).replace('.', ',')} $`;
}

export function AiUsageStatsCard() {
  const [entries, setEntries] = useState<AiUsageEntry[]>(() => loadAiUsageEntries());

  useEffect(() => {
    return subscribeAiUsage(() => setEntries(loadAiUsageEntries()));
  }, []);

  const stats = useMemo(() => computeAiUsageSummary(entries), [entries]);

  return (
    <section className="app-surface space-y-4 rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BarChart3 className="mt-1 h-5 w-5 shrink-0 text-[var(--app-accent)]" />
          <div>
            <h2 className="font-serif text-2xl text-[var(--app-ink)]">
              Statistiques d’utilisation IA
            </h2>
            <p className="text-xs text-[var(--app-ink-muted)]">
              Suivi local de vos appels IA et estimation indicative du coût en Pay-as-you-go (Gemini Helium).
            </p>
          </div>
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={() => clearAiUsageEntries()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--app-border)] px-3 py-1.5 text-xs font-medium text-[var(--app-ink-muted)] hover:border-rose-400 hover:text-rose-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <p className="text-[11px] text-[var(--app-ink-muted)]">Aujourd’hui</p>
          <p className="mt-0.5 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {stats.todayCalls}
          </p>
          <p className="text-[10px] text-[var(--app-ink-muted)]">requête{stats.todayCalls > 1 ? 's' : ''}</p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <p className="text-[11px] text-[var(--app-ink-muted)]">Ce mois-ci</p>
          <p className="mt-0.5 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {stats.monthCalls}
          </p>
          <p className="text-[10px] text-[var(--app-gold)] tabular-nums">
            ≈ {formatUsd(stats.monthCost)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <p className="text-[11px] text-[var(--app-ink-muted)]">Tokens estimés</p>
          <p className="mt-0.5 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {Math.round((stats.totalInputTokens + stats.totalOutputTokens) / 1000)}k
          </p>
          <p className="text-[10px] text-[var(--app-ink-muted)] tabular-nums">
            {stats.totalInputTokens.toLocaleString('fr-FR')} E · {stats.totalOutputTokens.toLocaleString('fr-FR')} S
          </p>
        </div>
        <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3">
          <p className="text-[11px] text-[var(--app-ink-muted)]">Total cumulé</p>
          <p className="mt-0.5 font-serif text-2xl font-semibold tabular-nums text-[var(--app-ink)]">
            {formatUsd(stats.totalCost)}
          </p>
          <p className="text-[10px] text-[var(--app-ink-muted)] tabular-nums">
            {stats.totalCalls} appel{stats.totalCalls > 1 ? 's' : ''}
            {stats.totalErrors > 0 ? ` · ${stats.totalErrors} err.` : ''}
          </p>
        </div>
      </div>

      {stats.features.length > 0 ? (
        <div className="space-y-1.5 border-t border-[var(--app-border)] pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--app-ink-muted)]">
            Répartition par fonction
          </p>
          <div className="space-y-1">
            {stats.features.map((f) => (
              <div
                key={f.label}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--app-bg)] px-3 py-2 text-xs"
              >
                <span className="min-w-0 truncate font-medium text-[var(--app-ink)]">
                  {f.label}
                </span>
                <span className="shrink-0 tabular-nums text-[var(--app-ink-muted)]">
                  {f.calls}× · {Math.round(f.tokens / 1000 * 10) / 10}k tok · {formatUsd(f.cost)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-4 py-3 text-xs text-[var(--app-ink-muted)]">
          Aucun appel IA enregistré sur cet appareil pour le moment. Les statistiques se rempliront automatiquement dès votre prochaine utilisation.
        </p>
      )}
    </section>
  );
}
