import type { AdminApplicationQuery } from './use-applications';
import type { OcopCertificationQuery } from './use-ocop-certifications';

/**
 * Query keys as a factory (rule 04 §D3). The list key carries the filters, so
 * changing a filter is a new query rather than a mutation of an old one — and
 * an invalidate after a decision reaches every filter combination on screen.
 */
export const complianceKeys = {
  all: ['admin-vendor-applications'] as const,
  list: (query: AdminApplicationQuery) => [...complianceKeys.all, query] as const,
  detail: (id: string) => [...complianceKeys.all, 'detail', id] as const,
  /*
   * Under `all` on purpose: a decision invalidates `all`, so the overview's
   * counts refresh with the queue.
   */
  summary: () => [...complianceKeys.all, 'summary'] as const,
  certifications: (query: OcopCertificationQuery) =>
    ['compliance-ocop-certifications', query] as const,
} as const;
