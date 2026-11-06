import type { DisputeCaseQuery } from '@/features/disputes/types';

/**
 * Query keys as a factory (rule 04 §D3). A decision invalidates `all`: it
 * removes the case from the open list *and* moves the overview counts.
 */
export const disputeKeys = {
  all: ['disputes'] as const,
  summary: () => [...disputeKeys.all, 'summary'] as const,
  cases: (query: DisputeCaseQuery) => [...disputeKeys.all, 'cases', query] as const,
} as const;
