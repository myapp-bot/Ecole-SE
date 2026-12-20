import { useEffect, useState } from 'react';

export type TypoFontFamily = 'lora' | 'cormorant' | 'manrope' | 'system';
export type TypoLineHeight = 'compact' | 'comfort' | 'airy';
export type TypoTextAlign = 'left' | 'justify';
export type TypoContentWidth = 'narrow' | 'standard' | 'wide';

export interface TypographyPrefs {
  fontFamily: TypoFontFamily;
  fontSize: number; // px, 13..24
  lineHeight: TypoLineHeight;
  textAlign: TypoTextAlign;
  contentWidth: TypoContentWidth;
}

const STORAGE_KEY = 'ese_typo_prefs';
const CHANGE_EVENT = 'ese:typo-changed';

export const DEFAULT_TYPO_PREFS: TypographyPrefs = {
  fontFamily: 'lora',
  fontSize: 15,
  lineHeight: 'comfort',
  textAlign: 'left',
  contentWidth: 'standard',
};

export const FONT_FAMILY_OPTIONS: { id: TypoFontFamily; label: string; css: string }[] = [
  { id: 'lora', label: 'Lora (Éditorial)', css: "var(--font-reading, 'Lora', Georgia, serif)" },
  { id: 'cormorant', label: 'Cormorant (Sacré)', css: "var(--font-serif, 'Cormorant Garamond', Georgia, serif)" },
  { id: 'manrope', label: 'Manrope (Clair)', css: "var(--font-sans, 'Manrope', system-ui, sans-serif)" },
  { id: 'system', label: 'Système', css: 'system-ui, -apple-system, sans-serif' },
];

export const LINE_HEIGHT_OPTIONS: { id: TypoLineHeight; label: string; value: number }[] = [
  { id: 'compact', label: 'Serré', value: 1.5 },
  { id: 'comfort', label: 'Confort', value: 1.72 },
  { id: 'airy', label: 'Aéré', value: 1.92 },
];

export const CONTENT_WIDTH_OPTIONS: { id: TypoContentWidth; label: string; maxWidth: string }[] = [
  { id: 'narrow', label: 'Étroit', maxWidth: '58ch' },
  { id: 'standard', label: 'Standard', maxWidth: '72ch' },
  { id: 'wide', label: 'Large', maxWidth: '100%' },
];

export function loadTypographyPrefs(): TypographyPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TYPO_PREFS;
    const parsed = JSON.parse(raw) as Partial<TypographyPrefs>;
    const fontFamily: TypoFontFamily =
      parsed.fontFamily === 'lora' ||
      parsed.fontFamily === 'cormorant' ||
      parsed.fontFamily === 'manrope' ||
      parsed.fontFamily === 'system'
        ? parsed.fontFamily
        : DEFAULT_TYPO_PREFS.fontFamily;
    const lineHeight: TypoLineHeight =
      parsed.lineHeight === 'compact' ||
      parsed.lineHeight === 'comfort' ||
      parsed.lineHeight === 'airy'
        ? parsed.lineHeight
        : DEFAULT_TYPO_PREFS.lineHeight;
    const textAlign: TypoTextAlign =
      parsed.textAlign === 'justify' ? 'justify' : 'left';
    const contentWidth: TypoContentWidth =
      parsed.contentWidth === 'narrow' ||
      parsed.contentWidth === 'standard' ||
      parsed.contentWidth === 'wide'
        ? parsed.contentWidth
        : DEFAULT_TYPO_PREFS.contentWidth;
    const fontSize =
      typeof parsed.fontSize === 'number' && !Number.isNaN(parsed.fontSize)
        ? Math.max(13, Math.min(24, Math.round(parsed.fontSize)))
        : DEFAULT_TYPO_PREFS.fontSize;
    return { fontFamily, fontSize, lineHeight, textAlign, contentWidth };
  } catch {
    return DEFAULT_TYPO_PREFS;
  }
}

export function saveTypographyPrefs(next: TypographyPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
  } catch {
    // ignore
  }
}

export function getTypographyCss(prefs: TypographyPrefs) {
  const family =
    FONT_FAMILY_OPTIONS.find((f) => f.id === prefs.fontFamily)?.css ||
    FONT_FAMILY_OPTIONS[0].css;
  const lh =
    LINE_HEIGHT_OPTIONS.find((l) => l.id === prefs.lineHeight)?.value || 1.72;
  const maxWidth =
    CONTENT_WIDTH_OPTIONS.find((w) => w.id === prefs.contentWidth)?.maxWidth || '72ch';
  return {
    fontFamily: family,
    fontSize: `${prefs.fontSize}px`,
    lineHeight: String(lh),
    textAlign: prefs.textAlign,
    maxWidth,
  } as const;
}

export function useTypographyPrefs(): [TypographyPrefs, (patch: Partial<TypographyPrefs>) => void] {
  const [prefs, setPrefs] = useState<TypographyPrefs>(() => loadTypographyPrefs());

  useEffect(() => {
    const onChange = (evt: Event) => {
      const custom = evt as CustomEvent<TypographyPrefs>;
      if (custom.detail) setPrefs(custom.detail);
      else setPrefs(loadTypographyPrefs());
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === STORAGE_KEY) setPrefs(loadTypographyPrefs());
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updatePrefs = (patch: Partial<TypographyPrefs>) => {
    const next: TypographyPrefs = { ...prefs, ...patch };
    setPrefs(next);
    saveTypographyPrefs(next);
  };

  return [prefs, updatePrefs];
}
