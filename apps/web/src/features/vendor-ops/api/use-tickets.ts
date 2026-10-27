import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toTicket, toTicketDetail } from '@/features/vendor-ops/normalize';
import type {
  SupportTicketCategory,
  SupportTicketDetail,
  SupportTicketList,
  SupportTicketStatus,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

function useInvalidateTickets(): () => Promise<void> {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.tickets });
  }, [queryClient]);
}

/**
 * One tab's tickets.
 *
 * The "Vé hoàn & RTO" tab covers two categories, and the API filters on one at
 * a time, so that tab asks twice and merges — n parallel requests rather than
 * a batch endpoint, the shape DR-0012 Q14 settled on. The counters come from
 * `meta.counts`, which is computed over the shop's whole table and therefore
 * does not change when a filter does.
 */
export function useVendorTickets(
  categories: readonly SupportTicketCategory[],
  page: number,
): UseQueryResult<SupportTicketList, ApiError> {
  return useQuery<SupportTicketList, ApiError>({
    queryKey: vendorOpsKeys.ticketList(categories, page),
    queryFn: async () => {
      const responses = await Promise.all(
        categories.map(async (category) =>
          apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.SUPPORT_TICKETS, {
            params: { page, limit: 20, category },
          }),
        ),
      );

      const first = responses[0];
      if (first === undefined) throw new Error('No ticket category requested');

      const items = responses.flatMap((response) => response.data.map(toTicket));
      // Newest first across the merged sets, the order each request already
      // used on its own.
      items.sort((left, right) => right.createdAt.localeCompare(left.createdAt));

      return {
        items,
        meta: {
          ...first.meta,
          total: responses.reduce((sum, response) => sum + response.meta.total, 0),
        },
      };
    },
    placeholderData: keepPreviousData,
  });
}

export function useVendorTicket(
  id: string | undefined,
): UseQueryResult<SupportTicketDetail, ApiError> {
  return useQuery<SupportTicketDetail, ApiError>({
    queryKey: vendorOpsKeys.ticketDetail(id ?? ''),
    queryFn: async () => {
      if (id === undefined) throw new Error('No ticket to read');
      return toTicketDetail(
        await apiClient.get(VENDOR_OPS_ENDPOINTS.SUPPORT_TICKET, { params: { id } }),
      );
    },
    enabled: id !== undefined,
  });
}

export function useReplyToTicket(): UseMutationResult<
  undefined,
  ApiError,
  { id: string; body: string }
> {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateTickets();

  return useMutation<undefined, ApiError, { id: string; body: string }>({
    mutationFn: async ({ id, body }) => {
      await apiClient.post(
        VENDOR_OPS_ENDPOINTS.SUPPORT_TICKET_MESSAGES,
        { body },
        { params: { id } },
      );
      return undefined;
    },
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({
        queryKey: vendorOpsKeys.ticketDetail(variables.id),
      });
      await invalidate();
    },
  });
}

export function useUpdateTicketStatus(): UseMutationResult<
  SupportTicketDetail,
  ApiError,
  { id: string; status: SupportTicketStatus; resolutionNote?: string }
> {
  const invalidate = useInvalidateTickets();

  return useMutation<
    SupportTicketDetail,
    ApiError,
    { id: string; status: SupportTicketStatus; resolutionNote?: string }
  >({
    mutationFn: async ({ id, status, resolutionNote }) =>
      toTicketDetail(
        await apiClient.patch(
          VENDOR_OPS_ENDPOINTS.SUPPORT_TICKET_STATUS,
          {
            status,
            ...(resolutionNote === undefined || resolutionNote === '' ? {} : { resolutionNote }),
          },
          { params: { id } },
        ),
      ),
    onSuccess: invalidate,
  });
}
