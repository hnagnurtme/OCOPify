import type { DataTableState } from '@/shared/ui';

export interface TableQuerySnapshot {
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  error?: { message?: string | undefined } | null | undefined;
}

export interface TableStateInput {
  query: TableQuerySnapshot;
  /** True once at least one response payload has landed (even if `items` is empty). */
  hasData: boolean;
  rowCount: number;
  hasFilters: boolean;
}

export interface ResolvedTableState {
  state: DataTableState;
  /**
   * Ported from `device-service`: when a background refetch fails while rows
   * are already on screen, keep the rows readable (`state = 'ready'`) and show
   * a non-blocking warning banner inside the table card instead of wiping the
   * table.
   */
  isRefetchError: boolean;
}

/**
 * Single source of truth mapping a TanStack Query snapshot + active filters
 * onto the six `DataTableState` values (`loading`, `reloading`, `ready`,
 * `empty`, `no-results`, `error`).
 */
export function resolveTableState({
  query,
  hasData,
  rowCount,
  hasFilters,
}: TableStateInput): ResolvedTableState {
  if (query.isError && !hasData) {
    return { state: 'error', isRefetchError: false };
  }
  if (query.isPending && !hasData) {
    return { state: 'loading', isRefetchError: false };
  }
  if (rowCount === 0) {
    return {
      state: hasFilters ? 'no-results' : 'empty',
      isRefetchError: query.isError && hasData,
    };
  }
  if (query.isError && hasData) {
    return { state: 'ready', isRefetchError: true };
  }
  return {
    state: query.isFetching ? 'reloading' : 'ready',
    isRefetchError: false,
  };
}

/**
 * Convenience helper returning just the `DataTableState` when the caller only
 * needs the state union.
 */
export function tableStateOf(
  query: TableQuerySnapshot,
  rowCount: number,
  hasFilters: boolean,
  hasData = rowCount > 0 || (!query.isPending && !query.isError),
): DataTableState {
  return resolveTableState({ query, hasData, rowCount, hasFilters }).state;
}
