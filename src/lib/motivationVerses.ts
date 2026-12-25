import { useCallback, useEffect, useState } from 'react';
import { DAILY_VERSES } from './constants';
import { notifyLocalExtrasMutated } from './extrasEvents';

export interface MotivationVerseItem {
  id: string;
  reference: string;
  text: string;
}

export interface MotivationBannerPrefs {
  enabled: boolean;
  mode: 'rotate' | 'marquee';
  intervalSec: number;
  verses: MotivationVerseItem[];
}

const STORAGE_KEY = 'ese_motivation_banner_v1';
const EVENT_NAME = 'ese_motivation_banner_changed';

export function getDefaultMotivationVerses(): MotivationVerseItem[] {
  return DAILY_VERSES.slice(0, 6).map((v, idx) => ({
    id: `default-${idx}`,
    reference: v.reference,
    text: v.text,
  }));
}

export function loadMotivationBannerPrefs(): MotivationBannerPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MotivationBannerPrefs>;
      const verses = Array.isArray(parsed.verses)
        ? parsed.verses.filter((v) => v && typeof v.text === 'string' && v.text.trim())
        : getDefaultMotivationVerses();
      return {
        enabled: parsed.enabled !== false,
        mode: parsed.mode === 'marquee' ? 'marquee' : 'rotate',
        intervalSec:
          typeof parsed.intervalSec === 'number' && parsed.intervalSec >= 4 && parsed.intervalSec <= 60
            ? parsed.intervalSec
            : 10,
        verses: verses.length > 0 ? verses : getDefaultMotivationVerses(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    enabled: true,
    mode: 'rotate',
    intervalSec: 10,
    verses: getDefaultMotivationVerses(),
  };
}

export function saveMotivationBannerPrefs(next: MotivationBannerPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
    notifyLocalExtrasMutated();
  } catch {
    // ignore storage errors
  }
}

export function useMotivationBannerPrefs(): [
  MotivationBannerPrefs,
  (next: MotivationBannerPrefs) => void,
] {
  const [prefs, setPrefs] = useState<MotivationBannerPrefs>(loadMotivationBannerPrefs);

  useEffect(() => {
    const onChange = () => setPrefs(loadMotivationBannerPrefs());
    window.addEventListener(EVENT_NAME, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(EVENT_NAME, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const update = useCallback((next: MotivationBannerPrefs) => {
    setPrefs(next);
    saveMotivationBannerPrefs(next);
  }, []);

  return [prefs, update];
}
