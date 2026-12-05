import { useSearchParams, type SetURLSearchParams } from 'react-router-dom';

import { toBooleanParam, toUserRole, type AdminUserFilter } from '@/features/admin-users/types';
import { parseTablePageSize, type TablePageSize } from '@/shared/hooks';

const DEFAULT_PAGE_SIZE: TablePageSize = 20;

export interface UserParams {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  filter: AdminUserFilter;
  page: number;
  pageSize: TablePageSize;
  /** The user whose panel is open: a uuid, never an email (plan/04 §8.3). */
  selectedId: string | null;
  /** Writes one filter; anything but the page itself goes back to page 1. */
  setFilter: (key: keyof AdminUserFilter | 'page' | 'limit', value: string | undefined) => void;
  /** A `?…` string with `patch` applied to the current parameters. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  closePanel: () => void;
  clearFilters: () => void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidOrNull(value: string | null): string | null {
  return value !== null && UUID.test(value) ? value : null;
}

/**
 * Filters, page and the open panel live in the URL (rule 04 §C3), so F5 keeps
 * the panel and a link can be shared. Changing a filter drops `page` and the
 * panel: the user may not be on the new page.
 */
export function useUserParams(): UserParams {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);

  const filter: AdminUserFilter = {
    role: toUserRole(params.get('role')),
    isActive: toBooleanParam(params.get('active')),
    isEmailVerified: toBooleanParam(params.get('verified')),
    vendorId: uuidOrNull(params.get('vendorId')) ?? undefined,
    q: params.get('q') ?? undefined,
  };

  const paramName: Record<keyof AdminUserFilter | 'page' | 'limit', string> = {
    role: 'role',
    isActive: 'active',
    isEmailVerified: 'verified',
    vendorId: 'vendorId',
    q: 'q',
    page: 'page',
    limit: 'limit',
  };

  function setFilter(
    key: keyof AdminUserFilter | 'page' | 'limit',
    value: string | undefined,
  ): void {
    const next = new URLSearchParams(params);
    const name = paramName[key];
    if (value === undefined || value === '') next.delete(name);
    else next.set(name, value);
    if (key !== 'page') next.delete('page');
    next.delete('user');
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
    pageSize,
    selectedId: uuidOrNull(params.get('user')),
    setFilter,
    linkTo,
    closePanel: () => {
      const next = new URLSearchParams(params);
      next.delete('user');
      setParams(next);
    },
    clearFilters: () => {
      setParams(new URLSearchParams());
    },
  };
}
