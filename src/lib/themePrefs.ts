export type BibleBarStyle = 'surface' | 'accent' | 'dark';

export interface CustomThemePrefs {
  accentColor: string;
  goldColor: string;
  bgColor: string;
  bibleBarStyle: BibleBarStyle;
}

const STORAGE_KEY = 'ese_custom_theme_v1';

const DEFAULT_PREFS: CustomThemePrefs = {
  accentColor: '',
  goldColor: '',
  bgColor: '',
  bibleBarStyle: 'surface',
};

export const ACCENT_SWATCHES: Array<{ label: string; color: string }> = [
  { label: 'Bleu ardoise', color: '#1E3A5F' },
  { label: 'Bronze ambré', color: '#9A4D0D' },
  { label: 'Vert olivier', color: '#2D4F3E' },
  { label: 'Terracotta', color: '#A34832' },
  { label: 'Sarcelle', color: '#1F5F63' },
  { label: 'Prune douce', color: '#5A3A63' },
  { label: 'Bleu clair (nuit)', color: '#7EA6D8' },
  { label: 'Or champagne', color: '#D8B878' },
];

export const GOLD_SWATCHES: Array<{ label: string; color: string }> = [
  { label: 'Or ancien', color: '#8B6D3B' },
  { label: 'Miel chaud', color: '#B47B2B' },
  { label: 'Cuivre doux', color: '#A8623B' },
  { label: 'Laiton sauge', color: '#7E7847' },
  { label: 'Champagne', color: '#D8B878' },
];

function isValidHex(val: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function getLuminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastText(hex: string): string {
  return getLuminance(hex) > 0.45 ? '#181512' : '#FFFFFF';
}

function hexWithAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function loadCustomThemePrefs(): CustomThemePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<CustomThemePrefs>;
    const style: BibleBarStyle =
      parsed.bibleBarStyle === 'accent' || parsed.bibleBarStyle === 'dark'
        ? parsed.bibleBarStyle
        : 'surface';
    return {
      accentColor:
        typeof parsed.accentColor === 'string' && isValidHex(parsed.accentColor)
          ? parsed.accentColor
          : '',
      goldColor:
        typeof parsed.goldColor === 'string' && isValidHex(parsed.goldColor)
          ? parsed.goldColor
          : '',
      bgColor:
        typeof parsed.bgColor === 'string' && isValidHex(parsed.bgColor)
          ? parsed.bgColor
          : '',
      bibleBarStyle: style,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveCustomThemePrefs(prefs: CustomThemePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function applyCustomThemeVars(prefs: CustomThemePrefs, isDark = false): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (prefs.accentColor && isValidHex(prefs.accentColor)) {
    root.style.setProperty('--app-accent', prefs.accentColor);
    root.style.setProperty('--app-accent-fg', contrastText(prefs.accentColor));
    root.style.setProperty(
      '--app-accent-soft',
      hexWithAlpha(prefs.accentColor, isDark ? 0.22 : 0.12)
    );
  } else {
    root.style.removeProperty('--app-accent');
    root.style.removeProperty('--app-accent-fg');
    root.style.removeProperty('--app-accent-soft');
  }

  if (prefs.goldColor && isValidHex(prefs.goldColor)) {
    root.style.setProperty('--app-gold', prefs.goldColor);
  } else {
    root.style.removeProperty('--app-gold');
  }

  if (prefs.bgColor && isValidHex(prefs.bgColor)) {
    root.style.setProperty('--app-bg', prefs.bgColor);
  } else {
    root.style.removeProperty('--app-bg');
  }

  root.dataset.bibleBar = prefs.bibleBarStyle;
}

export function resetCustomThemePrefs(isDark = false): CustomThemePrefs {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  const clean = { ...DEFAULT_PREFS };
  applyCustomThemeVars(clean, isDark);
  return clean;
}
