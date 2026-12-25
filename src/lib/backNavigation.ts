import { useEffect, useRef } from 'react';

type BackHandler = () => boolean;

interface BackListenerEntry {
  id: string;
  priority: number;
  handler: BackHandler;
}

const listeners: BackListenerEntry[] = [];
let seqCounter = 1;
let suppressPopCount = 0;
let suppressResetTimer: number | null = null;
let initialized = false;
let rootGuardArmed = false;
let lastRootBackAt = 0;

function nextSeq(): number {
  seqCounter += 1;
  return seqCounter;
}

export function armBackRootGuard(): void {
  if (typeof window === 'undefined' || rootGuardArmed) return;
  try {
    if (!window.history.state?.eseApp) {
      window.history.replaceState({ eseApp: true, eseRootGuard: true, seq: nextSeq() }, '');
    }
    if (!window.history.state?.eseTop) {
      window.history.pushState({ eseApp: true, eseTop: true, seq: nextSeq() }, '');
    }
    rootGuardArmed = true;
  } catch {
    // ignore restricted history environments
  }
}

export function pushBackHistoryState(layerId?: string): number {
  if (typeof window === 'undefined') return 0;
  const seq = nextSeq();
  try {
    armBackRootGuard();
    window.history.pushState(
      { eseApp: true, eseTop: true, eseLayerId: layerId || null, seq },
      ''
    );
  } catch {
    // ignore
  }
  return seq;
}

export function popBackLayerIfCurrent(layerId: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.history.state?.eseLayerId === layerId) {
      suppressPopCount += 1;
      if (suppressResetTimer !== null) {
        window.clearTimeout(suppressResetTimer);
      }
      suppressResetTimer = window.setTimeout(() => {
        suppressPopCount = 0;
        suppressResetTimer = null;
      }, 250);
      window.history.back();
    }
  } catch {
    // ignore
  }
}

export function registerBackListener(id: string, priority: number, handler: BackHandler): () => void {
  const existingIdx = listeners.findIndex((l) => l.id === id);
  if (existingIdx >= 0) {
    listeners.splice(existingIdx, 1);
  }
  listeners.push({ id, priority, handler });
  listeners.sort((a, b) => b.priority - a.priority);
  return () => {
    const idx = listeners.findIndex((l) => l.id === id);
    if (idx >= 0) listeners.splice(idx, 1);
  };
}

/**
 * Keeps browser/Android WebView history synchronized whenever an in-app overlay
 * (modal, drawer, fullscreen reader) opens or closes via UI button vs Back button.
 */
export function useBackOverlay(
  layerId: string,
  active: boolean,
  priority: number,
  onClose: () => void
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closedByBackRef = useRef(false);
  const wasActiveRef = useRef(false);

  useEffect(() => {
    if (active && !wasActiveRef.current) {
      closedByBackRef.current = false;
      pushBackHistoryState(layerId);
    } else if (!active && wasActiveRef.current) {
      if (!closedByBackRef.current) {
        popBackLayerIfCurrent(layerId);
      }
      closedByBackRef.current = false;
    }
    wasActiveRef.current = active;
  }, [active, layerId]);

  useEffect(() => {
    if (!active) return;
    return registerBackListener(layerId, priority, () => {
      closedByBackRef.current = true;
      onCloseRef.current();
      return true;
    });
  }, [active, layerId, priority]);
}

export interface BackRouterCallbacks {
  onRootBackAttempt?: () => void;
  onRootDoubleBackExit?: () => void;
}

export function initGlobalBackRouter(callbacks: BackRouterCallbacks): () => void {
  if (typeof window === 'undefined' || initialized) return () => {};
  initialized = true;

  // Arm root guard on the first real user gesture so Android TWA/WebView canGoBack() is true
  const onFirstGesture = () => {
    armBackRootGuard();
  };
  window.addEventListener('pointerdown', onFirstGesture, { passive: true, capture: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true, capture: true });

  const dispatchBack = (): boolean => {
    for (const entry of [...listeners]) {
      try {
        if (entry.handler()) {
          return true;
        }
      } catch {
        // continue to lower-priority handlers
      }
    }
    return false;
  };

  const onPopState = () => {
    if (suppressPopCount > 0) {
      suppressPopCount -= 1;
      return;
    }

    const handled = dispatchBack();
    if (handled) {
      // Ensure the root guard remains armed in WebViews that allow history push
      try {
        if (!window.history.state?.eseTop) {
          window.history.pushState({ eseApp: true, eseTop: true, seq: nextSeq() }, '');
        }
      } catch {
        // ignore
      }
      return;
    }

    // At root screen: require a double back tap within 2.2s to quit
    const now = Date.now();
    if (now - lastRootBackAt < 2200) {
      lastRootBackAt = 0;
      callbacks.onRootDoubleBackExit?.();
      return;
    }

    lastRootBackAt = now;
    callbacks.onRootBackAttempt?.();
    try {
      window.history.pushState({ eseApp: true, eseTop: true, seq: nextSeq() }, '');
    } catch {
      // ignore
    }
  };

  window.addEventListener('popstate', onPopState);

  // Also support native Capacitor Android back button when running inside a Capacitor shell
  let capacitorHandle: { remove?: () => Promise<void> | void } | null = null;
  try {
    const capApp = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                ev: string,
                cb: () => void
              ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
              exitApp?: () => void;
            };
          };
        };
      }
    ).Capacitor?.Plugins?.App;

    if (capApp?.addListener) {
      const res = capApp.addListener('backButton', () => {
        const handled = dispatchBack();
        if (handled) return;
        const now = Date.now();
        if (now - lastRootBackAt < 2200) {
          lastRootBackAt = 0;
          capApp.exitApp?.();
          return;
        }
        lastRootBackAt = now;
        callbacks.onRootBackAttempt?.();
      });
      if (res && typeof (res as Promise<{ remove: () => Promise<void> }>).then === 'function') {
        (res as Promise<{ remove: () => Promise<void> }>).then((h) => {
          capacitorHandle = h;
        });
      } else {
        capacitorHandle = res as { remove?: () => void };
      }
    }
  } catch {
    // ignore when not inside Capacitor
  }

  return () => {
    initialized = false;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
    window.removeEventListener('popstate', onPopState);
    try {
      capacitorHandle?.remove?.();
    } catch {
      // ignore
    }
  };
}
