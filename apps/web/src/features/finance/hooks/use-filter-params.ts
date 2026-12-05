import { useSearchParams, type SetURLSearchParams } from 'react-router-dom';

import type { DataTableState } from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

export interface FilterParams {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  /** Writes one filter; any change but the page itself goes back to page 1. */
  setFilter: (key: string, value: string | undefined) => void;
  /** A `?…` string with `patch` applied to the current parameters. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  page: number;
  pageSize: number;
}

/**
 * Filters, search and page live in the URL on the desk's list pages (rule 04
 * §C3). Restated from `admin-operations`: features do not import each other
 * (plan/10 §4). `dropOnChange` names keys that stop making sense once the
 * filter moves.
 */
export function useFilterParams(
  options: { defaults?: Record<string, string>; dropOnChange?: readonly string[] } = {},
): FilterParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;

  function setFilter(key: string, value: string | undefined) {
    const next = new URLSearchParams(params);
    const isDefault =
      options.defaults?.[key] === value ||
      (key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE));
    if (value === undefined || value === '' || isDefault) next.delete(key);
    else next.set(key, value);
    // Page 4 of one filter is rarely page 4 of another.
    if (key !== 'page') next.delete('page');
    for (const dropped of options.dropOnChange ?? []) next.delete(dropped);
    setParams(next);
  }

  function linkTo(patch: Record<string, string | undefined>): string {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    return `?${next.toString()}`;
  }

  return { params, setParams, setFilter, linkTo, page, pageSize };
}

/** The six `DataTable` states from one query (rule 11 §D8). */
export function tableStateOf(
  query: { isError: boolean; isPending: boolean; isFetching: boolean },
  rowCount: number,
  isFiltered: boolean,
): DataTableState {
  if (query.isError) return 'error';
  if (query.isPending) return 'loading';
  if (query.isFetching) return 'reloading';
  if (rowCount === 0) return isFiltered ? 'no-results' : 'empty';
  return 'ready';
}
