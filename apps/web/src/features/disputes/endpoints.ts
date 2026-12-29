import type { paths } from '@repo/api-contract';

/**
 * The paths the dispute desk reads and writes (`plan/10` §2.3, DR-0046).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error.
 */
export const DISPUTE_ENDPOINTS = {
  SUMMARY: '/api/v1/disputes/summary',
  CASES: '/api/v1/disputes/cases',
  CASE: '/api/v1/disputes/cases/{id}',
  DECISION: '/api/v1/disputes/cases/{id}/decision',
  RETURNS: '/api/v1/disputes/returns',
  RETURN: '/api/v1/disputes/returns/{id}',
  ASSESSMENT: '/api/v1/disputes/returns/{id}/assessment',
} as const satisfies Record<string, keyof paths>;

/** Where the overview links lead. Plain strings, never an import of another feature. */
export const DISPUTE_LINKS = {
  CASES: '/disputes/cases',
  RETRIEVING: '/disputes/cases?status=RETRIEVING',
  RETURNS: '/disputes/returns',
} as const;
