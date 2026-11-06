import type { components } from '@repo/api-contract';

/* Every shape starts at the generated contract (rule 04). */

export type DisputeSummary = components['schemas']['DisputeSummaryResponseDto']['data'];

export type DisputeCase = components['schemas']['DisputeCaseResponseDto']['data'];

export type DisputeDecision = components['schemas']['DisputeDecisionDto']['decision'];

export interface DisputeCaseQuery {
  q?: string | undefined;
  page: number;
  limit: number;
}

export interface DisputeCaseList {
  items: DisputeCase[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
