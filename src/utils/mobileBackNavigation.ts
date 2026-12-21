import { useEffect, useRef } from 'react';

type BackHandlerEntry = {
  id: number;
  handler: () => void;
};

const activeHandlers: BackHandlerEntry[] = [];
let nextId = 1;
let initialized = false;
let lastHandledTimestamp = 0;
let suppressNextPopState = false;

function ensureHistoryGuard() {
  if (typeof window === 'undefined') return;
  try {
    if (activeHandlers.length > 0) {
      if (!window.history.state || !window.history.state.cardArenaBackGuard) {
        window.history.pushState({ cardArenaBackGuard: true }, '', window.location.href);
      }
    }
  } catch {
    // ignore SecurityError in restricted iframes
  }
}

function invokeTopBackHandler(): boolean {
  const now = Date.now();
  if (now - lastHandledTimestamp < 160) {
    return true;
  }
  if (activeHandlers.length === 0) {
    return false;
  }
  lastHandledTimestamp = now;
  const top = activeHandlers[activeHandlers.length - 1];
  try {
    top.handler();
  } catch (err) {
    console.error('Error in mobile back handler:', err);
  }
  window.setTimeout(() => {
    ensureHistoryGuard();
  }, 20);
  return true;
}

function initGlobalBackListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // 1. Browser & WebView History popstate listener (works in Mobile Chrome, Safari, PWA, and Android WebView)
  window.addEventListener('popstate', () => {
    if (suppressNextPopState) {
      suppressNextPopState = false;
      return;
    }
    if (activeHandlers.length > 0) {
      invokeTopBackHandler();
    }
  });

  // 2. Cordova / Capacitor document 'backbutton' event
  document.addEventListener(
    'backbutton',
    (e: Event) => {
      if (activeHandlers.length > 0) {
        e.preventDefault();
        invokeTopBackHandler();
      }
    },
    false
  );

  // 3. Capacitor App plugin listener (if present in native shell)
  try {
    const cap = (window as any).Capacitor;
    if (cap?.Plugins?.App?.addListener) {
      cap.Plugins.App.addListener('backButton', () => {
        if (activeHandlers.length > 0) {
          invokeTopBackHandler();
        } else if (cap.Plugins.App.minimizeApp) {
          cap.Plugins.App.minimizeApp();
        }
      });
    }
  } catch {
    // ignore
  }

  // 4. Direct hook for Android MainActivity OnBackPressedCallback
  (window as any).__handleHardwareBack = (): string => {
    if (activeHandlers.length > 0) {
      invokeTopBackHandler();
      return 'CONSUMED';
    }
    return 'ALLOW_EXIT';
  };
}

/**
 * Registers a mobile / hardware Back button handler while `enabled` is true.
 * Handlers follow a LIFO stack: the most recently enabled component/modal handles Back first.
 */
export function useMobileBackHandler(enabled: boolean, onBack: () => void): void {
  const callbackRef = useRef(onBack);
  callbackRef.current = onBack;

  useEffect(() => {
    if (!enabled) return;
    initGlobalBackListeners();

    const id = nextId++;
    const entry: BackHandlerEntry = {
      id,
      handler: () => callbackRef.current(),
    };
    activeHandlers.push(entry);
    ensureHistoryGuard();

    return () => {
      const idx = activeHandlers.findIndex(item => item.id === id);
      if (idx !== -1) {
        activeHandlers.splice(idx, 1);
      }
      // If we are still inside a lobby or game, keep the history guard active
      if (activeHandlers.length > 0) {
        ensureHistoryGuard();
      } else if (typeof window !== 'undefined' && window.history.state?.cardArenaBackGuard) {
        // Cleanly pop our synthetic history guard when returning to the root Home Hub via UI button
        try {
          suppressNextPopState = true;
          window.history.back();
        } catch {
          suppressNextPopState = false;
        }
      }
    };
  }, [enabled]);
}
