export const EXTRAS_UPDATED_EVENT = 'ese:extras-updated';
export const LOCAL_EXTRAS_MUTATED_EVENT = 'ese:local-extras-mutated';

let suppressDepth = 0;

export function suppressExtraMutationEvents<T>(fn: () => T): T {
  suppressDepth += 1;
  try {
    return fn();
  } finally {
    suppressDepth = Math.max(0, suppressDepth - 1);
  }
}

export function notifyLocalExtrasMutated(): void {
  if (suppressDepth > 0 || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LOCAL_EXTRAS_MUTATED_EVENT));
}

export function notifyExtrasUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EXTRAS_UPDATED_EVENT));
}
