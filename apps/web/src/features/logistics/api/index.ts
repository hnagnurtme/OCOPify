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

export interface ReconciliationBatch {
  id: string;
  reconciliationCode: string;
  carrierCode: string;
  totalShipmentsCount: number;
  totalCodCollectedMinor: number;
  totalShippingFeeDeductedMinor: number;
  netExpectedPayoutMinor: number;
  actualReceivedAmountMinor: number;
  discrepancyAmountMinor: number;
  status: string;
  bankTransferReference?: string | null;
  settledAt?: string | null;
  createdAt: string;
}

export type UpdateShipmentResult = Record<string, unknown>;
export type ConfirmSubOrderResult = Record<string, unknown>;
export interface GenerateReconciliationResult {
  reconciliationCode?: string;
}
export type SettleReconciliationResult = Record<string, unknown>;

export interface PayoutCycleResult {
  processedCount: number;
  settledSubOrderCodes: string[];
  skippedCount: number;
}

export function useShipments(): UseQueryResult<ShipmentItem[], ApiError> {
  return useQuery<ShipmentItem[], ApiError>({
    queryKey: ['logistics-shipments'],
    queryFn: () =>
      (apiClient.get as (url: string) => Promise<ShipmentItem[]>)('/api/v1/logistics/shipments'),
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
      void queryClient.invalidateQueries({ queryKey: ['logistics-reconciliations'] });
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

export function useReconciliations(): UseQueryResult<ReconciliationBatch[], ApiError> {
  return useQuery<ReconciliationBatch[], ApiError>({
    queryKey: ['logistics-reconciliations'],
    queryFn: () =>
      (apiClient.get as (url: string) => Promise<ReconciliationBatch[]>)(
        '/api/v1/logistics/reconciliations',
      ),
    refetchInterval: 5000,
  });
}

export function useGenerateReconciliation(): UseMutationResult<
  GenerateReconciliationResult,
  ApiError,
  { carrierCode: string }
> {
  const queryClient = useQueryClient();

  return useMutation<GenerateReconciliationResult, ApiError, { carrierCode: string }>({
    mutationFn: (body) =>
      (apiClient.post as (url: string, b: unknown) => Promise<GenerateReconciliationResult>)(
        '/api/v1/logistics/reconciliations/generate',
        body,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['logistics-reconciliations'] });
      void queryClient.invalidateQueries({ queryKey: ['logistics-shipments'] });
    },
  });
}

export function useSettleReconciliation(): UseMutationResult<
  SettleReconciliationResult,
  ApiError,
  {
    id: string;
    body: {
      actualReceivedAmountMinor: number;
      bankTransferReference: string;
      notes?: string | undefined;
    };
  }
> {
  const queryClient = useQueryClient();

  return useMutation<
    SettleReconciliationResult,
    ApiError,
    {
      id: string;
      body: {
        actualReceivedAmountMinor: number;
        bankTransferReference: string;
        notes?: string | undefined;
      };
    }
  >({
    mutationFn: ({ id, body }) =>
      (apiClient.post as (url: string, b: unknown) => Promise<SettleReconciliationResult>)(
        `/api/v1/logistics/reconciliations/${id}/settle`,
        body,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['logistics-reconciliations'] });
      void queryClient.invalidateQueries({ queryKey: ['logistics-shipments'] });
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}

export function useRunPayoutCycle(): UseMutationResult<
  PayoutCycleResult,
  ApiError,
  { bypassTimeLock?: boolean }
> {
  const queryClient = useQueryClient();

  return useMutation<PayoutCycleResult, ApiError, { bypassTimeLock?: boolean }>({
    mutationFn: ({ bypassTimeLock }) =>
      (apiClient.post as (url: string) => Promise<PayoutCycleResult>)(
        `/api/v1/logistics/escrow/run-payout-cycle${bypassTimeLock ? '?bypassTimeLock=true' : ''}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['logistics-shipments'] });
    },
  });
}
