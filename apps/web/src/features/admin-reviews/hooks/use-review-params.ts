import { useSearchParams, type SetURLSearchParams } from 'react-router-dom';

import {
  toAdminReviewStatus,
  toReviewRating,
  type AdminReviewFilter,
} from '@/features/admin-reviews/types';

export interface ReviewParams {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  filter: AdminReviewFilter;
  page: number;
  selectedId: string | null;
  /** Writes one filter; anything but the page itself goes back to page 1. */
  setFilter: (key: keyof AdminReviewFilter | 'page', value: string | undefined) => void;
  /** A `?…` string with `patch` applied to the current parameters. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  clearFilters: () => void;
}

/** The UUID shape the API accepts for `vendorId`; anything else is dropped. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Filters, search, page and the selected review live in the URL (rule 04 §C3),
 * so a link to one review in one filter can be shared between admins. Changing
 * a filter drops the selection: the review may not be on the new page.
 */
export function useReviewParams(): ReviewParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const vendorId = params.get('vendorId');

  const filter: AdminReviewFilter = {
    status: toAdminReviewStatus(params.get('status')),
    rating: toReviewRating(params.get('rating')),
    vendorId: vendorId !== null && UUID.test(vendorId) ? vendorId : undefined,
    q: params.get('q') ?? undefined,
  };

  function setFilter(key: keyof AdminReviewFilter | 'page', value: string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    next.delete('review');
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

  return {
    params,
    setParams,
    filter,
    page,
    selectedId: params.get('review'),
    setFilter,
    linkTo,
    clearFilters: () => {
      setParams(new URLSearchParams());
    },
  };
}
