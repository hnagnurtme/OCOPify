import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { apiClient, type ApiError } from '@/lib/http/client';
import { useLiveAwareInterval } from '@/lib/realtime';

export const LOGISTICS_SHIPMENTS_QUERY_KEY = ['logistics-shipments'] as const;

const POLL_INTERVAL_MS = 5000;

export interface ShipmentItem {
  id: string;
  orderId: string;
  subOrderId: string;
  vendorId: string;
  carrierCode: string;
  trackingCode: string;
  /** `RETURN` is a dispute retrieval: the courier collects from the buyer. */
  direction: 'FORWARD' | 'RETURN';
  shippingStatus: string;
  codStatus: string;
  codAmountMinor: number;
  shippingFeeMinor: number;
  weightGrams: number;
  orderCode: string;
  subOrderCode: string;
  subOrderStatus?: string;
  vendorName: string;
  recipientAddressSnapshot: {
    name: string;
    phone: string;
    addressLine: string;
    wardName: string;
    provinceName: string;
    fullAddressText: string;
  };
  deliveryAttempts?: { attemptNo: number; occurredAt: string; reason: string }[];
  createdAt: string;
}

export type UpdateShipmentResult = Record<string, unknown>;

export function useShipments(isEnabled: boolean): UseQueryResult<ShipmentItem[], ApiError> {
  const refetchInterval = useLiveAwareInterval(POLL_INTERVAL_MS);

  return useQuery<ShipmentItem[], ApiError>({
    queryKey: LOGISTICS_SHIPMENTS_QUERY_KEY,
    queryFn: () =>
      (apiClient.get as (url: string) => Promise<ShipmentItem[]>)('/api/v1/logistics/shipments'),
    enabled: isEnabled,
    refetchInterval,
  });
}

export function useUpdateShipmentStatus(): UseMutationResult<
  UpdateShipmentResult,
  ApiError,
  {
    id: string;
    body: {
      shippingStatus: string;
      codCollected?: boolean | undefined;
      failureReason?: string | undefined;
      notes?: string | undefined;
    };
  }
> {
  const queryClient = useQueryClient();

  return useMutation<
    UpdateShipmentResult,
    ApiError,
    {
      id: string;
      body: {
        shippingStatus: string;
        codCollected?: boolean | undefined;
        failureReason?: string | undefined;
        notes?: string | undefined;
      };
    }
  >({
    mutationFn: ({ id, body }) =>
      (apiClient.post as (url: string, b: unknown) => Promise<UpdateShipmentResult>)(
        `/api/v1/logistics/shipments/${id}/status`,
        body,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: LOGISTICS_SHIPMENTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
