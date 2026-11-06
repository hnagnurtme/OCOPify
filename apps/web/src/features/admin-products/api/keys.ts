import type { AdminProductQuery } from '@/features/admin-products/types';

/**
 * Query keys as a factory (rule 04 §D3), same shape as
 * `features/compliance-review/api/keys.ts`.
 *
 * The list key carries the whole filter object, so changing a tab is a new
 * query rather than a mutation of an old one — and one `invalidate` on `all`
 * after a publication reaches every filter combination on screen, which it has
 * to: publishing moves the row out of the queue tab it was just read from.
 */
export const adminProductKeys = {
  all: ['admin-products'] as const,
  list: (query: AdminProductQuery) => [...adminProductKeys.all, query] as const,
  images: (page: number) => [...adminProductKeys.all, 'images', page] as const,
  detail: (id: string) => [...adminProductKeys.all, 'detail', id] as const,
} as const;
