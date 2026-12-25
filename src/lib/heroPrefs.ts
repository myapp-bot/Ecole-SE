import { useCallback, useEffect, useState } from 'react';
import { notifyLocalExtrasMutated } from './extrasEvents';

export interface HeroBannerPrefs {
  showText: boolean;
  showGreeting: boolean;
  showEncouragement: boolean;
  showVerse: boolean;
  greetingOverride: string;
  subtitleOverride: string;
  verseTextOverride: string;
  verseRefOverride: string;
}

const HERO_TEXT_PREFS_KEY = 'ese_hero_text_prefs_v1';
const HERO_TEXT_EVENT = 'ese-hero-text-updated';

export const DEFAULT_HERO_TEXT_PREFS: HeroBannerPrefs = {
  showText: true,
  showGreeting: true,
  showEncouragement: true,
  showVerse: true,
  greetingOverride: '',
  subtitleOverride: '',
  verseTextOverride: '',
  verseRefOverride: '',
};

export function loadHeroBannerPrefs(): HeroBannerPrefs {
  try {
    const raw = localStorage.getItem(HERO_TEXT_PREFS_KEY);
    if (!raw) return DEFAULT_HERO_TEXT_PREFS;
    const parsed = JSON.parse(raw) as Partial<HeroBannerPrefs>;
    return {
      showText: typeof parsed.showText === 'boolean' ? parsed.showText : true,
      showGreeting: typeof parsed.showGreeting === 'boolean' ? parsed.showGreeting : true,
      showEncouragement:
        typeof parsed.showEncouragement === 'boolean' ? parsed.showEncouragement : true,
      showVerse: typeof parsed.showVerse === 'boolean' ? parsed.showVerse : true,
      greetingOverride:
        typeof parsed.greetingOverride === 'string' ? parsed.greetingOverride.slice(0, 120) : '',
      subtitleOverride:
        typeof parsed.subtitleOverride === 'string' ? parsed.subtitleOverride.slice(0, 300) : '',
      verseTextOverride:
        typeof parsed.verseTextOverride === 'string' ? parsed.verseTextOverride.slice(0, 400) : '',
      verseRefOverride:
        typeof parsed.verseRefOverride === 'string' ? parsed.verseRefOverride.slice(0, 100) : '',
    };
  } catch {
    return DEFAULT_HERO_TEXT_PREFS;
  }
}

export function saveHeroBannerPrefs(next: HeroBannerPrefs): void {
  try {
    localStorage.setItem(HERO_TEXT_PREFS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(HERO_TEXT_EVENT));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

export function useHeroBannerPrefs(): [
  HeroBannerPrefs,
  (patch: Partial<HeroBannerPrefs>) => void,
  () => void,
] {
  const [prefs, setPrefs] = useState<HeroBannerPrefs>(() => loadHeroBannerPrefs());

  useEffect(() => {
    const sync = () => setPrefs(loadHeroBannerPrefs());
    window.addEventListener(HERO_TEXT_EVENT, sync);
    return () => window.removeEventListener(HERO_TEXT_EVENT, sync);
  }, []);

  const update = useCallback((patch: Partial<HeroBannerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveHeroBannerPrefs(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setPrefs(DEFAULT_HERO_TEXT_PREFS);
    saveHeroBannerPrefs(DEFAULT_HERO_TEXT_PREFS);
  }, []);

  return [prefs, update, reset];
}
