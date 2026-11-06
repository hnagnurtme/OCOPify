import { useSearchParams, type SetURLSearchParams } from 'react-router-dom';

import { toOperationalStatus, type AdminVendorFilter } from '@/features/admin-vendors/types';

export type FilterKey = 'q' | 'status' | 'active' | 'featured';

export interface VendorParams {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  filter: AdminVendorFilter;
  isFiltered: boolean;
  page: number;
  /** The vendor open in the panel, or `undefined` when it is closed. */
  selectedId: string | undefined;
  /** Writes one filter (or the page); anything but the page itself goes back to page 1. */
  setFilter: (key: FilterKey | 'page', value: string | undefined) => void;
  /** A `?…` string with `patch` applied to the current parameters. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  clearFilters: () => void;
  closePanel: () => void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toFlag(value: string | null): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

/**
 * The view lives in the URL (rule 04 §C3, plan/03 §7): an admin can send a
 * colleague "the shops that are off", and Back works through a list. A value
 * that is not one of the known ones (`?status=BANANA`) is read as "not
 * filtered", never forwarded as a 400. `vendor` only ever holds a UUID.
 */
export function useVendorParams(): VendorParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Math.floor(Number(params.get('page') ?? '1')) || 1);
  const vendor = params.get('vendor');
  const q = params.get('q')?.slice(0, 100) ?? '';

  const filter: AdminVendorFilter = {
    q: q === '' ? undefined : q,
    status: toOperationalStatus(params.get('status')),
    active: toFlag(params.get('active')),
    featured: toFlag(params.get('featured')),
  };

  function setFilter(key: FilterKey | 'page', value: string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    // Typing in the search box would otherwise push one history entry per keystroke.
    setParams(next, { replace: key === 'q' });
  }

  function linkTo(patch: Record<string, string | undefined>): string {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    return `?${next.toString()}`;
  }

  function without(keys: readonly string[]): URLSearchParams {
    const next = new URLSearchParams(params);
    for (const key of keys) next.delete(key);
    return next;
  }

  return {
    params,
    setParams,
    filter,
    isFiltered:
      filter.q !== undefined ||
      filter.status !== undefined ||
      filter.active !== undefined ||
      filter.featured !== undefined,
    page,
    selectedId: vendor !== null && UUID.test(vendor) ? vendor : undefined,
    setFilter,
    linkTo,
    // "Clear filters" keeps an open panel: it clears the table's view, not the admin's place.
    clearFilters: () => {
      setParams(without(['q', 'status', 'active', 'featured', 'page']));
    },
    closePanel: () => {
      setParams(without(['vendor']));
    },
  };
}
