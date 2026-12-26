import { getSelectedAiModel } from './aiModel';

/**
 * Resolves API URLs cleanly for web/PWA (relative `/api/*`) and bundled Capacitor APK
 * builds (where `VITE_API_BASE_URL` points to the hosted server).
 */
export function apiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';
  if (!path.startsWith('/')) return `${base}/${path}`;
  return `${base}${path}`;
}

export async function fetchAi(path: string, init?: RequestInit): Promise<Response> {
  const model = getSelectedAiModel();
  const headers = new Headers(init?.headers || {});
  headers.set('x-gemini-model', model);
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }

  let body = init?.body;
  if (body && typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      if (typeof parsed === 'object' && parsed !== null && !parsed.model) {
        parsed.model = model;
        body = JSON.stringify(parsed);
      }
    } catch {}
  }

  return fetch(apiUrl(path), {
    ...init,
    headers,
    body,
  });
}

export function formatClientAiError(err: unknown, lang: 'fr' | 'mg' | 'en' = 'fr'): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('network request failed')
  ) {
    if (lang === 'mg') {
      return 'Tsy afaka mifandray amin’ny mpizara IA (tsy misy aterineto, na matory ny mpizara, na tratra ny fetran’ny API maimaim-poana). Andramo indray rehefa afaka kelikely.';
    }
    if (lang === 'en') {
      return 'Unable to reach the AI server (offline, server unavailable, or free-tier rate limit reached). Please try again shortly.';
    }
    return 'Connexion au serveur IA impossible (mode hors ligne, serveur indisponible ou limite d’appels atteinte sur le niveau gratuit). Réessayez dans un instant.';
  }
  if (lower.includes('429') || lower.includes('limite') || lower.includes('resource_exhausted')) {
    if (lang === 'mg') {
      return 'Tratra ny fetran’ny fangatahana IA amin’ny tolotra maimaim-poana. Miandrasa kely dia andramo indray na ovay ny modely IA.';
    }
    if (lang === 'en') {
      return 'Gemini API free-tier rate limit reached. Please wait a moment or switch AI model.';
    }
    return 'La limite de débit de l’API Gemini (niveau gratuit) est atteinte. Patientez quelques instants ou changez de modèle IA dans le sélecteur ci-dessus.';
  }
  return (
    raw ||
    (lang === 'mg'
      ? 'Nisy olana teo am-pamakiana ny valiny.'
      : lang === 'en'
        ? 'Error receiving AI response.'
        : 'Erreur lors de la réponse IA.')
  );
}
