import { useSearchParams } from 'react-router-dom';

import { parseSort, serializeSort, type SortState } from '@/shared/ui';

export const TABLE_PAGE_SIZES = [10, 20, 50, 100] as const;
export type TablePageSize = (typeof TABLE_PAGE_SIZES)[number];

export const DEFAULT_TABLE_PAGE_SIZE: TablePageSize = 20;

export function parseTablePageSize(
  raw: string | null,
  fallback: TablePageSize = DEFAULT_TABLE_PAGE_SIZE,
): TablePageSize {
  const numeric = Number(raw);
  const matched = TABLE_PAGE_SIZES.find((candidate) => candidate === numeric);
  return matched ?? fallback;
}

export function parseTablePage(raw: string | null): number {
  const numeric = Number(raw);
  if (!Number.isInteger(numeric) || numeric < 1) return 1;
  return numeric;
}

export interface UseTableUrlStateOptions {
  defaultPageSize?: TablePageSize | undefined;
  /** Keys removed whenever a filter or search changes (for example a detail selection `?cert=`). */
  dropOnFilterChange?: readonly string[] | undefined;
  /** Keys preserved when `clearFilters` runs (for example `?tab=` or `?quarter=`). */
  preserveOnClear?: readonly string[] | undefined;
}

export interface TableUrlState {
  params: URLSearchParams;
  page: number;
  pageSize: TablePageSize;
  search: string;
  sort: SortState | null;
  setPage: (nextPage: number) => void;
  setPageSize: (nextSize: number) => void;
  setSearch: (nextSearch: string) => void;
  setSort: (nextSort: SortState | null) => void;
  setParam: (key: string, value: string | undefined) => void;
  clearFilters: () => void;
  linkWith: (patch: Readonly<Record<string, string | undefined>>) => string;
}

/**
 * Keeps pagination (`page`, `limit`), search (`q`), sort (`sort`) and custom
 * filter parameters in the URL so any filtered table view survives reload and
 * can be shared as a link (docs/rules/04-frontend-react.md §C3).
 */
export function useTableUrlState(options: UseTableUrlStateOptions = {}): TableUrlState {
  const {
    defaultPageSize = DEFAULT_TABLE_PAGE_SIZE,
    dropOnFilterChange = [],
    preserveOnClear = [],
  } = options;
  const [params, setParams] = useSearchParams();

  const page = parseTablePage(params.get('page'));
  const pageSize = parseTablePageSize(params.get('limit'), defaultPageSize);
  const search = params.get('q') ?? '';
  const sort = parseSort(params.get('sort') ?? '');

  function updateParams(
    mutator: (next: URLSearchParams) => void,
    resetPage: boolean,
    replace = false,
  ): void {
    const next = new URLSearchParams(params);
    mutator(next);
    if (resetPage) {
      next.delete('page');
      for (const dropped of dropOnFilterChange) {
        next.delete(dropped);
      }
    }
    setParams(next, { replace });
  }

  return {
    params,
    page,
    pageSize,
    search,
    sort,
    setPage: (nextPage) => {
      updateParams((next) => {
        if (nextPage <= 1) next.delete('page');
        else next.set('page', String(nextPage));
      }, false);
    },
    setPageSize: (nextSize) => {
      const normalized = parseTablePageSize(String(nextSize), defaultPageSize);
      updateParams((next) => {
        if (normalized === defaultPageSize) next.delete('limit');
        else next.set('limit', String(normalized));
      }, true);
    },
    setSearch: (nextSearch) => {
      updateParams(
        (next) => {
          if (nextSearch === '') next.delete('q');
          else next.set('q', nextSearch);
        },
        true,
        true,
      );
    },
    setSort: (nextSort) => {
      updateParams((next) => {
        if (nextSort === null) next.delete('sort');
        else next.set('sort', serializeSort(nextSort));
      }, true);
    },
    setParam: (key, value) => {
      const isPageKey = key === 'page';
      updateParams((next) => {
        if (value === undefined || value === '') next.delete(key);
        else next.set(key, value);
      }, !isPageKey);
    },
    clearFilters: () => {
      const next = new URLSearchParams();
      if (pageSize !== defaultPageSize) {
        next.set('limit', String(pageSize));
      }
      for (const preserved of preserveOnClear) {
        const existing = params.get(preserved);
        if (existing !== null && existing !== '') {
          next.set(preserved, existing);
        }
      }
      setParams(next);
    },
    linkWith: (patch) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === '') next.delete(key);
        else next.set(key, value);
      }
      const serialized = next.toString();
      return serialized === '' ? '?' : `?${serialized}`;
    },
  };
}
