import type { AdminApplicationQuery } from './use-applications';
import type { OcopCertificationQuery } from './use-ocop-certifications';
import type { RenewalQuery } from './use-renewals';
import type { SlaBacklogQuery } from './use-sla-backlog';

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
  /* Under `all`: a review decision or an escalation refreshes the backlog. */
  slaBacklog: (query: SlaBacklogQuery) => [...complianceKeys.all, 'sla-backlog', query] as const,
  slaStats: () => [...complianceKeys.all, 'sla-stats'] as const,
  reviewers: () => ['compliance-reviewers'] as const,
  /* Renewals live apart from the hồ sơ queue: their decisions touch certificates. */
  renewalsAll: ['compliance-renewals'] as const,
  renewals: (query: RenewalQuery) => [...complianceKeys.renewalsAll, 'list', query] as const,
  renewal: (id: string) => [...complianceKeys.renewalsAll, 'detail', id] as const,
} as const;
