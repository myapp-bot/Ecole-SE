import { todayIso } from './constants';

export interface AiUsageEntry {
  id: string;
  endpoint: string;
  featureLabel: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  ok: boolean;
}

const STORAGE_KEY = 'ese_ai_usage_stats_v1';
const CHANGE_EVENT = 'ese:ai-usage-updated';
const MAX_ENTRIES = 500;

// Indicative Gemini Helium Pay-as-you-go rates ($ per 1M tokens)
const INPUT_RATE_PER_1M = 1.5;
const OUTPUT_RATE_PER_1M = 7.5;

const ENDPOINT_LABELS: Record<string, string> = {
  '/api/ai/chat': 'Assistant d’étude',
  '/api/ai/bible-study': 'Étude biblique / Plan',
  '/api/ai/meditation-guide': 'Guide de méditation',
  '/api/ai/concordance': 'Concordance biblique',
  '/api/ai/dialogue-assist': 'Dialogue à deux voies',
  '/api/ai/analyze-book': 'Analyse de livre',
  '/api/ai/sermon-note-summary': 'Synthèse de sermon',
  '/api/ai/sermon-assist': 'Atelier de prédication',
};

function estimateTokens(chars: number): number {
  return Math.max(1, Math.round(chars / 4));
}

function resolveEndpointInfo(rawUrl: string): { endpoint: string; label: string } | null {
  try {
    const idx = rawUrl.indexOf('/api/ai/');
    if (idx === -1) return null;
    const clean = rawUrl.slice(idx).split('?')[0];
    return {
      endpoint: clean,
      label: ENDPOINT_LABELS[clean] || clean.replace('/api/ai/', ''),
    };
  } catch {
    return null;
  }
}

export function loadAiUsageEntries(): AiUsageEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AiUsageEntry[]) : [];
  } catch {
    return [];
  }
}

function saveAiUsageEntries(list: AiUsageEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_ENTRIES)));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function recordAiUsage(params: {
  endpoint: string;
  featureLabel: string;
  inputChars: number;
  outputChars: number;
  ok: boolean;
}): void {
  const inputTokens = estimateTokens(params.inputChars);
  const outputTokens = params.ok ? estimateTokens(params.outputChars) : 0;
  const estimatedCostUsd =
    (inputTokens / 1_000_000) * INPUT_RATE_PER_1M +
    (outputTokens / 1_000_000) * OUTPUT_RATE_PER_1M;

  const entry: AiUsageEntry = {
    id: `aiu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    endpoint: params.endpoint,
    featureLabel: params.featureLabel,
    date: todayIso(),
    timestamp: new Date().toISOString(),
    inputTokens,
    outputTokens,
    estimatedCostUsd,
    ok: params.ok,
  };

  const curr = loadAiUsageEntries();
  saveAiUsageEntries([entry, ...curr]);
}

export function clearAiUsageEntries(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function subscribeAiUsage(handler: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

let trackerInstalled = false;

/**
 * Installs a lightweight fetch wrapper that passively counts `/api/ai/*` calls
 * for personal usage & estimated cost statistics without altering requests.
 */
export function installAiUsageTracker(): void {
  if (typeof window === 'undefined' || trackerInstalled || typeof window.fetch !== 'function') {
    return;
  }
  trackerInstalled = true;
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const info = resolveEndpointInfo(rawUrl);

    if (!info) {
      return nativeFetch(input, init);
    }

    const inputChars =
      typeof init?.body === 'string' ? init.body.length : 0;

    try {
      const res = await nativeFetch(input, init);
      const clone = res.clone();
      clone
        .text()
        .then((text) => {
          recordAiUsage({
            endpoint: info.endpoint,
            featureLabel: info.label,
            inputChars,
            outputChars: text.length,
            ok: res.ok,
          });
        })
        .catch(() => {
          recordAiUsage({
            endpoint: info.endpoint,
            featureLabel: info.label,
            inputChars,
            outputChars: 0,
            ok: res.ok,
          });
        });
      return res;
    } catch (err) {
      recordAiUsage({
        endpoint: info.endpoint,
        featureLabel: info.label,
        inputChars,
        outputChars: 0,
        ok: false,
      });
      throw err;
    }
  };
}

export function computeAiUsageSummary(entries: AiUsageEntry[]) {
  const today = todayIso();
  const monthPrefix = today.slice(0, 7);

  let todayCalls = 0;
  let monthCalls = 0;
  let monthCost = 0;
  let totalCalls = entries.length;
  let totalErrors = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCost = 0;

  const byFeature = new Map<string, { label: string; calls: number; tokens: number; cost: number }>();

  for (const e of entries) {
    if (!e.ok) totalErrors += 1;
    if (e.date === today) todayCalls += 1;
    if (e.date.startsWith(monthPrefix)) {
      monthCalls += 1;
      monthCost += e.estimatedCostUsd;
    }
    totalInputTokens += e.inputTokens;
    totalOutputTokens += e.outputTokens;
    totalCost += e.estimatedCostUsd;

    const existing = byFeature.get(e.endpoint) || {
      label: e.featureLabel,
      calls: 0,
      tokens: 0,
      cost: 0,
    };
    existing.calls += 1;
    existing.tokens += e.inputTokens + e.outputTokens;
    existing.cost += e.estimatedCostUsd;
    byFeature.set(e.endpoint, existing);
  }

  return {
    todayCalls,
    monthCalls,
    monthCost,
    totalCalls,
    totalErrors,
    totalInputTokens,
    totalOutputTokens,
    totalCost,
    features: Array.from(byFeature.values()).sort((a, b) => b.calls - a.calls),
  };
}
