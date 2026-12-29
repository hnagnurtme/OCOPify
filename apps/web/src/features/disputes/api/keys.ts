import type { DisputeCaseQuery, RtoQuery } from '@/features/disputes/types';

/**
 * Query keys as a factory (rule 04 §D3). A decision invalidates `all`: it
 * moves the case between lists *and* moves the overview counts.
 */
export const disputeKeys = {
  all: ['disputes'] as const,
  summary: () => [...disputeKeys.all, 'summary'] as const,
  cases: (query: DisputeCaseQuery) => [...disputeKeys.all, 'cases', query] as const,
  case: (id: string) => [...disputeKeys.all, 'case', id] as const,
  returns: (query: RtoQuery) => [...disputeKeys.all, 'returns', query] as const,
  return: (id: string) => [...disputeKeys.all, 'return', id] as const,
} as const;
