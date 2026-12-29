import { useSearchParams } from 'react-router-dom';

export interface QueueParams<TStatus extends string> {
  q: string;
  status: TStatus;
  page: number;
  /** The row an old one-page link selected (`?case=`, `?parcel=`); it has its own page now. */
  selectedId: string | null;
  setSearch: (value: string) => void;
  setStatus: (value: TStatus) => void;
  setPage: (page: number) => void;
}

/**
 * Search, status and page live in the URL (rule 04 §C3), so a filtered queue
 * can be passed between officers. A new search or status goes back to page 1.
 * An unknown `status` falls back to the queue (`statuses[0]`).
 */
export function useQueueParams<TStatus extends string>(
  statuses: readonly TStatus[],
  selectionKey: string,
): QueueParams<TStatus> {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const rawStatus = params.get('status');
  const fallback = statuses[0];
  if (fallback === undefined) throw new Error('useQueueParams needs at least one status');
  const status = statuses.find((value) => value === rawStatus) ?? fallback;

  function patch(changes: Record<string, string | undefined>, replace = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace });
  }

  return {
    q: params.get('q') ?? '',
    status,
    page,
    selectedId: params.get(selectionKey),
    setSearch: (value) => {
      patch({ q: value, page: undefined, [selectionKey]: undefined }, true);
    },
    setStatus: (value) => {
      patch({
        status: value === fallback ? undefined : value,
        page: undefined,
        [selectionKey]: undefined,
      });
    },
    setPage: (next) => {
      patch({ page: next <= 1 ? undefined : String(next), [selectionKey]: undefined });
    },
  };
}
