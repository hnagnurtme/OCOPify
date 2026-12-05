import { useSearchParams } from 'react-router-dom';

import { toOperationalStatus, type AdminVendorFilter } from '@/features/admin-vendors/types';
import { parseTablePageSize, type TablePageSize } from '@/shared/hooks';

export type FilterKey = 'q' | 'status' | 'active' | 'featured';

const DEFAULT_PAGE_SIZE: TablePageSize = 20;

export interface VendorParams {
  filter: AdminVendorFilter;
  isFiltered: boolean;
  page: number;
  pageSize: TablePageSize;
  /** Writes one filter (or the page/limit); anything but the page itself goes back to page 1. */
  setFilter: (key: FilterKey | 'page' | 'limit', value: string | undefined) => void;
  clearFilters: () => void;
}

function toFlag(value: string | null): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

/**
 * The view lives in the URL (rule 04 §C3, plan/03 §7): an admin can send a
 * colleague "the shops that are off", and Back works through a list. A value
 * that is not one of the known ones (`?status=BANANA`) is read as "not
 * filtered", never forwarded as a 400.
 */
export function useVendorParams(): VendorParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.floor(Number(params.get('page') ?? '1')) || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);
  const q = params.get('q')?.slice(0, 100) ?? '';

  const filter: AdminVendorFilter = {
    q: q === '' ? undefined : q,
    status: toOperationalStatus(params.get('status')),
    active: toFlag(params.get('active')),
    featured: toFlag(params.get('featured')),
  };

  function setFilter(key: FilterKey | 'page' | 'limit', value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    // Typing in the search box would otherwise push one history entry per keystroke.
    setParams(next, { replace: key === 'q' });
  }

  function without(keys: readonly string[]): URLSearchParams {
    const next = new URLSearchParams(params);
    for (const key of keys) next.delete(key);
    return next;
  }

  return {
    filter,
    isFiltered:
      filter.q !== undefined ||
      filter.status !== undefined ||
      filter.active !== undefined ||
      filter.featured !== undefined,
    page,
    pageSize,
    setFilter,
    clearFilters: () => {
      setParams(without(['q', 'status', 'active', 'featured', 'page']));
    },
  };
}
