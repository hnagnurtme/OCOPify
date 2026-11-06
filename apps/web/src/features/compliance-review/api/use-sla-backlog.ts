import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { components, operations } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

type Data<T> = T extends { content: { 'application/json': { data: infer D } } } ? D : never;
type Envelope<T> = T extends { content: { 'application/json': infer E } } ? E : never;

type BacklogEnvelope = Envelope<
  operations['ComplianceSlaController_getBacklog_v1']['responses'][200]
>;

export type SlaBacklogItem = BacklogEnvelope['data'][number];
export type SlaSeverity = SlaBacklogItem['severity'];
export type SlaHoldStatus = NonNullable<SlaBacklogItem['reviewHoldStatus']>;
export type SlaBacklogStats = Data<
  operations['ComplianceSlaController_getStats_v1']['responses'][200]
>;
export type ComplianceReviewer = Data<
  operations['ComplianceSlaController_listReviewers_v1']['responses'][200]
>[number];
export type EscalationResult = Data<
  operations['ComplianceSlaController_escalate_v1']['responses'][200]
>;
export type TriageBody = components['schemas']['TriageApplicationDto'];

export const SLA_SEVERITIES = [
  'NORMAL',
  'HIGH',
  'CRITICAL',
] as const satisfies readonly SlaSeverity[];
export const SLA_HOLD_STATUSES = [
  'ON_HOLD',
  'AWAITING_CROSSCHECK',
] as const satisfies readonly SlaHoldStatus[];
export const SLA_OVERDUE_BANDS = ['UNDER_24H', 'FROM_24H_TO_72H', 'OVER_72H'] as const;
export type SlaOverdueBand = (typeof SLA_OVERDUE_BANDS)[number];
export const SLA_ESCALATION_FILTERS = ['ESCALATED', 'NOT_ESCALATED'] as const;
export type SlaEscalationFilter = (typeof SLA_ESCALATION_FILTERS)[number];

export interface SlaBacklogQuery {
  page: number;
  limit: number;
  severity?: SlaSeverity | undefined;
  overdue?: SlaOverdueBand | undefined;
  /** A reviewer id, or `UNASSIGNED`. */
  reviewerId?: string | undefined;
  escalation?: SlaEscalationFilter | undefined;
}

export interface SlaBacklogPage {
  items: SlaBacklogItem[];
  meta: BacklogEnvelope['meta'];
}

/**
 * The SLA backlog (`GET compliance/sla-backlog`, plan/10 4a). Filters are
 * server-side: "quá hạn" is measured against the server's clock.
 */
export function useSlaBacklog(query: SlaBacklogQuery): UseQueryResult<SlaBacklogPage, ApiError> {
  return useQuery<SlaBacklogPage, ApiError>({
    queryKey: complianceKeys.slaBacklog(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope('/api/v1/compliance/sla-backlog', {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.severity === undefined ? {} : { severity: query.severity }),
          ...(query.overdue === undefined ? {} : { overdue: query.overdue }),
          ...(query.reviewerId === undefined ? {} : { reviewerId: query.reviewerId }),
          ...(query.escalation === undefined ? {} : { escalation: query.escalation }),
        },
      });
      return { items: envelope.data, meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
    // Overdue minutes move with the clock.
    staleTime: 60 * 1000,
  });
}

export function useSlaStats(): UseQueryResult<SlaBacklogStats, ApiError> {
  return useQuery<SlaBacklogStats, ApiError>({
    queryKey: complianceKeys.slaStats(),
    queryFn: () => apiClient.get('/api/v1/compliance/sla-backlog/stats'),
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}

/** Compliance staff and full admins, for the reviewer filter and the triage dialog. */
export function useComplianceReviewers(): UseQueryResult<ComplianceReviewer[], ApiError> {
  return useQuery<ComplianceReviewer[], ApiError>({
    queryKey: complianceKeys.reviewers(),
    queryFn: () => apiClient.get('/api/v1/compliance/reviewers'),
    staleTime: 10 * 60 * 1000,
  });
}

/*
 * Both writes invalidate `complianceKeys.all`: a triage or an escalation moves
 * a row between filters, and the overview's urgent block reads the same rows.
 */
export function useEscalateApplications(): UseMutationResult<EscalationResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<EscalationResult, ApiError, string[]>({
    mutationFn: (applicationIds) =>
      apiClient.post('/api/v1/compliance/applications/escalation', { applicationIds }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: complianceKeys.all });
    },
  });
}

export function useTriageApplication(): UseMutationResult<
  SlaBacklogItem,
  ApiError,
  { id: string; body: TriageBody }
> {
  const queryClient = useQueryClient();
  return useMutation<SlaBacklogItem, ApiError, { id: string; body: TriageBody }>({
    mutationFn: ({ id, body }) =>
      apiClient.patch('/api/v1/compliance/applications/{id}/triage', body, { params: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: complianceKeys.all });
    },
  });
}
