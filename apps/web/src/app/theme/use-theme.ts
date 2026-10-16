import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'ocopify_theme';

const listeners = new Set<() => void>();

let current: Theme = readInitial();

function readInitial(): Theme {
  try {
    const stored = globalThis.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // A blocked storage is not a reason to render no theme at all.
  }

  /*
   * The OS preference is the first answer, not the last: it decides only while
   * the person has never chosen here. Once they have, the stored value wins —
   * `globals.css` drives dark mode from a class on <html> for exactly this
   * reason, since `prefers-color-scheme` alone cannot be overridden.
   */
  try {
    return globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(theme: Theme): void {
  globalThis.document.documentElement.classList.toggle('dark', theme === 'dark');
}

/* Paint before the first render so no page flashes the other theme. */
applyTheme(current);

export function setTheme(theme: Theme): void {
  if (theme === current) return;
  current = theme;
  applyTheme(theme);

  try {
    globalThis.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // A forgotten preference is not worth failing a click over.
  }

  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Theme {
  return current;
}

/**
 * The light/dark choice, held outside React.
 *
 * A module-level store rather than a context: the class lives on `<html>`,
 * which no provider owns, and the value has to be applied once at import time
 * so the first paint is already correct. `useSyncExternalStore` is what keeps
 * every reader — the app bar toggle today, a settings page later — in step.
 */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return {
    theme,
    toggle: () => {
      setTheme(theme === 'dark' ? 'light' : 'dark');
    },
  };
}
