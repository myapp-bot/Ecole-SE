import { useCallback, useEffect, useMemo, useState } from 'react';
import { notifyLocalExtrasMutated } from './extrasEvents';

export type CategorySectionKey =
  | 'declarations'
  | 'sermonNotes'
  | 'prayers'
  | 'testimonies'
  | 'goals'
  | 'habits'
  | 'articles'
  | 'library'
  | 'mediaLibrary';

const STORAGE_KEY = 'ese_custom_categories_v1';
const CHANGE_EVENT = 'ese:custom-categories-changed';

export interface SectionCategoryConfig {
  custom: string[];
  hiddenDefaults: string[];
  renamed: Record<string, string>;
}

type RawStoredValue = string[] | Partial<SectionCategoryConfig> | undefined;
type CustomCategoriesMap = Partial<Record<CategorySectionKey, RawStoredValue>>;

function emptyConfig(): SectionCategoryConfig {
  return {
    custom: [],
    hiddenDefaults: [],
    renamed: {},
  };
}

function normalizeSectionConfig(raw: RawStoredValue): SectionCategoryConfig {
  if (Array.isArray(raw)) {
    return {
      custom: raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0),
      hiddenDefaults: [],
      renamed: {},
    };
  }
  if (!raw || typeof raw !== 'object') return emptyConfig();
  return {
    custom: Array.isArray(raw.custom)
      ? raw.custom.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [],
    hiddenDefaults: Array.isArray(raw.hiddenDefaults)
      ? raw.hiddenDefaults.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [],
    renamed:
      raw.renamed && typeof raw.renamed === 'object'
        ? Object.fromEntries(
            Object.entries(raw.renamed).filter(
              (entry): entry is [string, string] =>
                typeof entry[0] === 'string' &&
                typeof entry[1] === 'string' &&
                entry[1].trim().length > 0
            )
          )
        : {},
  };
}

function readStore(): CustomCategoriesMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as CustomCategoriesMap;
  } catch {
    return {};
  }
}

function writeStore(next: CustomCategoriesMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    notifyLocalExtrasMutated();
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getSectionCategoryConfig(section: CategorySectionKey): SectionCategoryConfig {
  const store = readStore();
  return normalizeSectionConfig(store[section]);
}

function updateSectionConfig(
  section: CategorySectionKey,
  updater: (curr: SectionCategoryConfig) => SectionCategoryConfig
): SectionCategoryConfig {
  const store = readStore();
  const curr = normalizeSectionConfig(store[section]);
  const next = updater(curr);
  writeStore({
    ...store,
    [section]: next,
  });
  return next;
}

export function getCustomCategories(section: CategorySectionKey): string[] {
  return getSectionCategoryConfig(section).custom;
}

export function addCustomCategory(
  section: CategorySectionKey,
  rawName: string,
  defaults: readonly string[] = []
): string | null {
  const clean = rawName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!clean) return null;

  const lower = clean.toLowerCase();
  const cfg = getSectionCategoryConfig(section);

  // If it matches a hidden default, restore it
  const hiddenDefault = defaults.find(
    (d) => d.toLowerCase() === lower && cfg.hiddenDefaults.includes(d)
  );
  if (hiddenDefault) {
    updateSectionConfig(section, (c) => ({
      ...c,
      hiddenDefaults: c.hiddenDefaults.filter((d) => d !== hiddenDefault),
    }));
    return hiddenDefault;
  }

  const existingDefault = defaults.find((d) => d.toLowerCase() === lower);
  if (existingDefault) return existingDefault;

  const existingCustom = cfg.custom.find((c) => c.toLowerCase() === lower);
  if (existingCustom) return existingCustom;

  updateSectionConfig(section, (c) => ({
    ...c,
    custom: [...c.custom, clean],
  }));
  return clean;
}

export function renameSectionCategory(
  section: CategorySectionKey,
  key: string,
  rawNewLabel: string
): string | null {
  const clean = rawNewLabel.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!clean || !key) return null;

  updateSectionConfig(section, (c) => {
    const nextRenamed = { ...c.renamed };
    if (clean === key) {
      delete nextRenamed[key];
    } else {
      nextRenamed[key] = clean;
    }
    return {
      ...c,
      renamed: nextRenamed,
    };
  });
  return key;
}

export function removeSectionCategory(
  section: CategorySectionKey,
  name: string,
  defaults: readonly string[] = []
): void {
  const isDefault = defaults.includes(name);
  updateSectionConfig(section, (c) => {
    const nextRenamed = { ...c.renamed };
    delete nextRenamed[name];
    if (isDefault) {
      return {
        ...c,
        hiddenDefaults: c.hiddenDefaults.includes(name)
          ? c.hiddenDefaults
          : [...c.hiddenDefaults, name],
        renamed: nextRenamed,
      };
    }
    return {
      ...c,
      custom: c.custom.filter((item) => item !== name),
      renamed: nextRenamed,
    };
  });
}

export function removeCustomCategory(section: CategorySectionKey, name: string): void {
  removeSectionCategory(section, name, []);
}

export function restoreDefaultCategories(section: CategorySectionKey): void {
  updateSectionConfig(section, (c) => ({
    ...c,
    hiddenDefaults: [],
    renamed: {},
  }));
}

export function useSectionCategories(
  section: CategorySectionKey,
  defaults: readonly string[]
) {
  const [config, setConfig] = useState<SectionCategoryConfig>(() =>
    getSectionCategoryConfig(section)
  );

  useEffect(() => {
    const sync = () => setConfig(getSectionCategoryConfig(section));
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [section]);

  const categories = useMemo(() => {
    const hiddenSet = new Set(config.hiddenDefaults);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of defaults) {
      if (hiddenSet.has(item)) continue;
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    for (const item of config.custom) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    // Always guarantee at least 1 category remains selectable
    if (out.length === 0 && defaults.length > 0) {
      out.push(defaults[0]);
    }
    return out;
  }, [defaults, config.hiddenDefaults, config.custom]);

  const addCategory = useCallback(
    (name: string) => {
      const added = addCustomCategory(section, name, defaults);
      setConfig(getSectionCategoryConfig(section));
      return added;
    },
    [section, defaults]
  );

  const renameCategory = useCallback(
    (key: string, newLabel: string) => {
      const res = renameSectionCategory(section, key, newLabel);
      setConfig(getSectionCategoryConfig(section));
      return res;
    },
    [section]
  );

  const removeCategory = useCallback(
    (name: string) => {
      removeSectionCategory(section, name, defaults);
      setConfig(getSectionCategoryConfig(section));
    },
    [section, defaults]
  );

  const restoreDefaults = useCallback(() => {
    restoreDefaultCategories(section);
    setConfig(getSectionCategoryConfig(section));
  }, [section]);

  const getCategoryLabel = useCallback(
    (key: string, baseMap?: Record<string, string>) => {
      return config.renamed[key] || baseMap?.[key] || key;
    },
    [config.renamed]
  );

  return {
    categories,
    customCategories: config.custom,
    hiddenDefaults: config.hiddenDefaults,
    labelOverrides: config.renamed,
    getCategoryLabel,
    addCategory,
    renameCategory,
    removeCategory,
    restoreDefaults,
  };
}
