import { useCallback } from 'react';

import { useLocalStorage } from '@/shared/hooks';

/**
 * Fields that must never reach `localStorage`.
 *
 * A cooperative's officer fills this form on a shared office machine. A national
 * ID number and a bank account number are gone from the page the moment it
 * closes, but a draft keeps them until the TTL expires — and they are typed
 * again in seconds, so there is nothing to protect by caching them
 * (docs/rules/07-security.md §A).
 */
const EXCLUDED_FROM_DRAFT = ['legalRepCccd', 'bankAccountNumber'] as const;

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface StoredDraft<T> {
  savedAt: number;
  values: Partial<T>;
}

function stripSensitive<T extends Record<string, unknown>>(values: T): Partial<T> {
  // Filtered rather than copied-and-deleted: the excluded keys never exist in
  // the result, so there is no window in which the object holds them.
  const excluded = new Set<string>(EXCLUDED_FROM_DRAFT);
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !excluded.has(key)),
  ) as Partial<T>;
}

/**
 * Keeps a per-application draft so F5 in the middle of a long step does not
 * discard what was typed. Every read and write goes through `useLocalStorage`,
 * which swallows a quota or private-mode failure — a form that throws because
 * storage is unavailable is worse than one that forgets.
 */
export interface DraftStore<T> {
  /** `null` when nothing is stored or the draft is past its TTL. */
  restore: () => Partial<T> | null;
  save: (values: T) => void;
  clear: () => void;
}

export function useDraftStorage<T extends Record<string, unknown>>(
  applicationId: string | undefined,
): DraftStore<T> {
  const key = `ocopify:vendor-application-draft:${applicationId ?? 'new'}`;
  const [stored, setStored] = useLocalStorage<StoredDraft<T> | null>(key, null);

  const save = useCallback(
    (values: T) => {
      setStored({ savedAt: Date.now(), values: stripSensitive(values) });
    },
    [setStored],
  );

  const clear = useCallback(() => {
    setStored(null);
  }, [setStored]);

  /** `null` once the draft is older than the TTL, so a stale form is not offered. */
  const restore = (): Partial<T> | null => {
    if (stored === null) return null;
    if (Date.now() - stored.savedAt > TTL_MS) return null;
    return stored.values;
  };

  return { restore, save, clear };
}
