import { useCallback, useEffect, useMemo, useState } from 'react';

export type CategorySectionKey =
  | 'declarations'
  | 'sermonNotes'
  | 'prayers'
  | 'testimonies'
  | 'goals'
  | 'library'
  | 'mediaLibrary';

const STORAGE_KEY = 'ese_custom_categories_v1';
const CHANGE_EVENT = 'ese:custom-categories-changed';

type CustomCategoriesMap = Partial<Record<CategorySectionKey, string[]>>;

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
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getCustomCategories(section: CategorySectionKey): string[] {
  const store = readStore();
  const list = store[section];
  if (!Array.isArray(list)) return [];
  return list.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

export function addCustomCategory(
  section: CategorySectionKey,
  rawName: string,
  defaults: readonly string[] = []
): string | null {
  const clean = rawName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!clean) return null;

  const lower = clean.toLowerCase();
  const existingDefault = defaults.find((d) => d.toLowerCase() === lower);
  if (existingDefault) return existingDefault;

  const store = readStore();
  const current = Array.isArray(store[section]) ? store[section]! : [];
  const existingCustom = current.find((c) => c.toLowerCase() === lower);
  if (existingCustom) return existingCustom;

  writeStore({
    ...store,
    [section]: [...current, clean],
  });
  return clean;
}

export function removeCustomCategory(section: CategorySectionKey, name: string): void {
  const store = readStore();
  const current = Array.isArray(store[section]) ? store[section]! : [];
  const next = current.filter((c) => c !== name);
  writeStore({
    ...store,
    [section]: next,
  });
}

export function useSectionCategories(
  section: CategorySectionKey,
  defaults: readonly string[]
) {
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    getCustomCategories(section)
  );

  useEffect(() => {
    const sync = () => setCustomCategories(getCustomCategories(section));
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [section]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of [...defaults, ...customCategories]) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  }, [defaults, customCategories]);

  const addCategory = useCallback(
    (name: string) => {
      const added = addCustomCategory(section, name, defaults);
      if (added) setCustomCategories(getCustomCategories(section));
      return added;
    },
    [section, defaults]
  );

  const removeCategory = useCallback(
    (name: string) => {
      removeCustomCategory(section, name);
      setCustomCategories(getCustomCategories(section));
    },
    [section]
  );

  return {
    categories,
    customCategories,
    addCategory,
    removeCategory,
  };
}
