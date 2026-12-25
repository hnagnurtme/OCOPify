import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { apiClient, type ApiError } from '@/lib/http/client';

export interface ShipmentItem {
  id: string;
  orderId: string;
  subOrderId: string;
  vendorId: string;
  carrierCode: string;
  trackingCode: string;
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
export type ConfirmSubOrderResult = Record<string, unknown>;
export function useShipments(isEnabled: boolean): UseQueryResult<ShipmentItem[], ApiError> {
  return useQuery<ShipmentItem[], ApiError>({
    queryKey: ['logistics-shipments'],
    queryFn: () =>
      (apiClient.get as (url: string) => Promise<ShipmentItem[]>)('/api/v1/logistics/shipments'),
    enabled: isEnabled,
    refetchInterval: 5000,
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
      void queryClient.invalidateQueries({ queryKey: ['logistics-shipments'] });
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}

export function useConfirmSubOrder(): UseMutationResult<
  ConfirmSubOrderResult,
  ApiError,
  { subOrderId: string }
> {
  const queryClient = useQueryClient();

  return useMutation<ConfirmSubOrderResult, ApiError, { subOrderId: string }>({
    mutationFn: ({ subOrderId }) =>
      (apiClient.post as (url: string, b?: unknown) => Promise<ConfirmSubOrderResult>)(
        `/api/v1/logistics/sub-orders/${subOrderId}/confirm`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['logistics-shipments'] });
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
