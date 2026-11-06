import type { components } from '@repo/api-contract';

/* Every shape starts at the generated contract (rule 04). */

export type DisputeSummary = components['schemas']['DisputeSummaryResponseDto']['data'];

export type DisputeCase = components['schemas']['DisputeCaseResponseDto']['data'];

export type DisputeStatus = DisputeCase['status'];

export type DisputeDecision = components['schemas']['DisputeDecisionDto']['decision'];

export type RtoAssessment = components['schemas']['RtoAssessmentResponseDto']['data'];

export type RtoStatus = RtoAssessment['status'];

export type RtoVerdict = components['schemas']['RtoAssessmentDecisionDto']['verdict'];

export interface Page<T> {
  items: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface DisputeCaseQuery {
  q?: string | undefined;
  status: DisputeStatus;
  page: number;
  limit: number;
}

export type DisputeCaseList = Page<DisputeCase>;

export interface RtoQuery {
  q?: string | undefined;
  status: RtoStatus;
  page: number;
  limit: number;
}

export type RtoList = Page<RtoAssessment>;

/** The order the status filter lists them in: the queue first. */
export const DISPUTE_STATUSES: readonly DisputeStatus[] = [
  'PENDING',
  'RETRIEVING',
  'APPROVED_WITH_RETURN',
  'APPROVED_NO_RETURN',
  'REJECTED',
];

export const RTO_STATUSES: readonly RtoStatus[] = [
  'PENDING',
  'CUSTOMER_FAULT',
  'CARRIER_FAULT',
  'CLOSED',
];
