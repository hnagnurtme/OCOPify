import { useSearchParams } from 'react-router-dom';

export interface CaseParams {
  q: string;
  page: number;
  selectedId: string | null;
  setSearch: (value: string) => void;
  setPage: (page: number) => void;
  /** A `?…` string selecting one case, keeping search and page. */
  linkToCase: (id: string) => string;
  clearSelection: () => void;
}

/**
 * Search, page and the selected case live in the URL (rule 04 §C3), so a link
 * to one case can be passed between officers. A new search drops the page and
 * the selection: the case may not be on the new page.
 */
export function useCaseParams(): CaseParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);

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
    page,
    selectedId: params.get('case'),
    setSearch: (value) => {
      patch({ q: value, page: undefined, case: undefined }, true);
    },
    setPage: (next) => {
      patch({ page: next <= 1 ? undefined : String(next), case: undefined });
    },
    linkToCase: (id) => {
      const next = new URLSearchParams(params);
      next.set('case', id);
      return `?${next.toString()}`;
    },
    clearSelection: () => {
      patch({ case: undefined }, true);
    },
  };
}
