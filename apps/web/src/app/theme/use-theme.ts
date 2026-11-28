import { useLayoutEffect, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'ocopify_theme';

/**
 * Workspace routes rendered inside `AppLayout` (Admin, Vendor portal, Compliance,
 * Finance, Disputes). Kept out of Customer Storefront (`/`, `/vendors/:slug`,
 * `/vendor/apply`, `/cart`, ...) so dark mode never leaks to the public shop.
 */
const WORKSPACE_PATH_PATTERN =
  /^\/(admin|compliance|finance|disputes)(\/|$)|^\/vendor(\/(?!apply(\/|$)).*|$)/;

const listeners = new Set<() => void>();

let current: Theme = readInitial();

export function isWorkspacePath(pathname: string): boolean {
  return WORKSPACE_PATH_PATTERN.test(pathname);
}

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

function notify(): void {
  for (const listener of listeners) listener();
}

export function setTheme(theme: Theme): void {
  if (theme !== current) {
    current = theme;
    notify();
  }

  applyTheme(theme);

  try {
    globalThis.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // A forgotten preference is not worth failing a click over.
  }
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
 * Scopes the `.dark` class on `<html>` to the signed-in Admin/Vendor workspace
 * (`AppLayout`). Applying on `<html>` keeps portals outside `AppLayout`
 * (`ToastProvider`, `Dialog`, `SidePanel`, `AiCopilotDrawer`) in sync, while
 * removing `.dark` on unmount ensures navigating back to the Customer
 * Storefront always restores light mode.
 */
export function useWorkspaceTheme(): void {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useLayoutEffect(() => {
    applyTheme(theme);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      if (event.newValue !== 'light' && event.newValue !== 'dark') return;
      if (event.newValue === current) return;
      current = event.newValue;
      applyTheme(current);
      notify();
    };

    globalThis.window.addEventListener('storage', handleStorage);

    return () => {
      globalThis.window.removeEventListener('storage', handleStorage);
      applyTheme('light');
    };
  }, [theme]);
}

/**
 * The light/dark choice, held outside React.
 *
 * A module-level store rather than a context: the class lives on `<html>`,
 * which no provider owns. `useSyncExternalStore` keeps every reader in step,
 * and `useWorkspaceTheme` activates it only while inside `AppLayout`.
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
