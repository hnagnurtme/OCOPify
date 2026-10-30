import { useEffect, useLayoutEffect, useRef } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router-dom';

const STORAGE_KEY = '__ocopify_scroll_positions__';
const MAX_SAVED_ENTRIES = 50;

interface ScrollCoord {
  x: number;
  y: number;
}

function loadSavedPositions(): Record<string, ScrollCoord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ScrollCoord>) : {};
  } catch {
    return {};
  }
}

function persistPositions(positions: Record<string, ScrollCoord>): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(positions);
    if (keys.length > MAX_SAVED_ENTRIES) {
      const trimmed: Record<string, ScrollCoord> = {};
      for (const k of keys.slice(-MAX_SAVED_ENTRIES)) {
        const val = positions[k];
        if (val) {
          trimmed[k] = val;
        }
      }
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
  } catch {
    // sessionStorage full or quota exceeded, ignore safely
  }
}

function isTestEnvironment(): boolean {
  try {
    if (import.meta.env.MODE === 'test') {
      return true;
    }
  } catch {
    // ignore
  }
  try {
    const globalObj = globalThis as unknown as {
      process?: { env?: { NODE_ENV?: string; VITEST?: string } };
    };
    const env = globalObj.process?.env;
    if (env?.NODE_ENV === 'test' || env?.VITEST) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

function safeScrollTo(options: ScrollToOptions): void {
  if (typeof window === 'undefined') return;
  // In automated test environments (jsdom without scrollTo implementation), avoid triggering not-implemented warnings
  if (isTestEnvironment()) {
    return;
  }
  try {
    window.scrollTo(options);
  } catch {
    // jsdom or unsupported environments
  }
}

function safeScrollIntoView(element: HTMLElement): void {
  if (typeof window === 'undefined') return;
  if (isTestEnvironment()) {
    return;
  }
  try {
    element.scrollIntoView();
  } catch {
    // jsdom or unsupported environments
  }
}

/**
 * Global Scroll Restoration component for OCOPify Single Page Application.
 *
 * Rules:
 * 1. PUSH (forward navigation to a new page):
 *    - Reset window scroll position to (0, 0) immediately.
 *    - If URL contains a hash (#id), scroll into view of that anchor element.
 * 2. POP (browser back/forward button):
 *    - Restore the exact previous scroll position (x, y) for that history entry.
 *    - Checks across animation frames to account for async page content/loading.
 * 3. REPLACE (same-pathname query/param updates):
 *    - Preserves the current scroll position so tab changes or filters don't jump around.
 *    - If navigating to a different pathname with REPLACE, resets to top.
 */
export function ScrollRestoration(): null {
  const location = useLocation();
  const navigationType = useNavigationType();

  const prevKeyRef = useRef<string>(location.key);
  const prevPathnameRef = useRef<string>(location.pathname);
  const positionsRef = useRef<Record<string, ScrollCoord>>(loadSavedPositions());

  // 1. Set browser scrollRestoration to 'manual' so browser heuristics don't clash
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      const original = window.history.scrollRestoration;
      window.history.scrollRestoration = 'manual';
      return () => {
        window.history.scrollRestoration = original;
      };
    }
    return undefined;
  }, []);

  // 2. Track scroll position on window scroll event
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentKey = prevKeyRef.current;
          if (currentKey) {
            positionsRef.current[currentKey] = {
              x: window.scrollX,
              y: window.scrollY,
            };
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  // 3. Save positions before tab/window unload
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeUnload = () => {
      const currentKey = prevKeyRef.current;
      if (currentKey) {
        positionsRef.current[currentKey] = {
          x: window.scrollX,
          y: window.scrollY,
        };
      }
      persistPositions(positionsRef.current);
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // 4. Handle route changes
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let cleanup: (() => void) | undefined;
    const prevKey = prevKeyRef.current;
    const prevPathname = prevPathnameRef.current;
    const currentKey = location.key;
    const currentPathname = location.pathname;

    // Save scroll position of previous page entry before moving
    if (prevKey && prevKey !== currentKey) {
      positionsRef.current[prevKey] = {
        x: window.scrollX,
        y: window.scrollY,
      };
      persistPositions(positionsRef.current);
    }

    prevKeyRef.current = currentKey;
    prevPathnameRef.current = currentPathname;

    // A. POP Navigation (Back / Forward clicked by user)
    if (navigationType === NavigationType.Pop) {
      const saved = positionsRef.current[currentKey];
      if (saved) {
        // Immediate restore
        safeScrollTo({ top: saved.y, left: saved.x, behavior: 'instant' });

        // Content might load asynchronously (e.g. React.lazy suspense or data fetch).
        // Check across animation frames up to ~600ms to ensure scroll reaches target as height grows.
        let attempts = 0;
        const maxAttempts = 18;
        let animationFrameId: number;
        let isUserInteracting = false;

        const handleUserInteraction = () => {
          isUserInteracting = true;
          cancelAnimationFrame(animationFrameId);
        };

        window.addEventListener('wheel', handleUserInteraction, { once: true, passive: true });
        window.addEventListener('touchstart', handleUserInteraction, { once: true, passive: true });

        const checkAndRestore = () => {
          if (isUserInteracting) return;
          const maxScrollY = document.documentElement.scrollHeight - window.innerHeight;
          const targetY = Math.min(saved.y, Math.max(0, maxScrollY));

          safeScrollTo({ top: targetY, left: saved.x, behavior: 'instant' });

          if (window.scrollY >= saved.y || attempts >= maxAttempts) {
            window.removeEventListener('wheel', handleUserInteraction);
            window.removeEventListener('touchstart', handleUserInteraction);
            return;
          }

          attempts++;
          animationFrameId = requestAnimationFrame(checkAndRestore);
        };

        animationFrameId = requestAnimationFrame(checkAndRestore);

        cleanup = () => {
          cancelAnimationFrame(animationFrameId);
          window.removeEventListener('wheel', handleUserInteraction);
          window.removeEventListener('touchstart', handleUserInteraction);
        };
      } else {
        safeScrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      return cleanup;
    }

    // B. PUSH Navigation (New page link/button clicked by user)
    if (navigationType === NavigationType.Push) {
      if ((location.state as { preventScrollReset?: boolean } | null)?.preventScrollReset) {
        return undefined;
      }
      if (location.hash) {
        const id = location.hash.slice(1);
        const element = document.getElementById(id);
        if (element) {
          safeScrollIntoView(element);
          return undefined;
        }
      }
      safeScrollTo({ top: 0, left: 0, behavior: 'instant' });
      return undefined;
    }

    // C. REPLACE Navigation
    // If navigating to a completely different pathname via replace, scroll to top
    if (prevPathname !== currentPathname) {
      if ((location.state as { preventScrollReset?: boolean } | null)?.preventScrollReset) {
        return undefined;
      }
      if (location.hash) {
        const id = location.hash.slice(1);
        const element = document.getElementById(id);
        if (element) {
          safeScrollIntoView(element);
          return undefined;
        }
      }
      safeScrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    // If only query params changed on the same pathname (e.g. tabs or filters), preserve scroll position
    return undefined;
  }, [location.key, location.pathname, location.hash, location.state, navigationType]);

  return null;
}
