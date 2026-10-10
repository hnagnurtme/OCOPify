import { useMutation, type UseMutationResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { RecordProductInteractionsDto } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface TrackEventParams {
  productId: string;
  eventType: 'PRODUCT_CLICK' | 'PRODUCT_VIEW';
  source?: 'HOME_RECOMMENDATIONS' | 'HOME_FEATURED' | 'HOME_FLASH_SALE';
}

export function useRecordInteraction(): UseMutationResult<
  unknown,
  ApiError,
  TrackEventParams | TrackEventParams[]
> {
  return useMutation<unknown, ApiError, TrackEventParams | TrackEventParams[]>({
    mutationFn: async (params) => {
      const list = Array.isArray(params) ? params : [params];
      const now = new Date().toISOString();

      const events = list.map((item) => ({
        clientEventId: crypto.randomUUID(),
        productId: item.productId,
        eventType: item.eventType,
        occurredAt: now,
        source: item.source ?? 'HOME_RECOMMENDATIONS',
      }));

      const body: RecordProductInteractionsDto = { events };
      await apiClient.post(HOME_ENDPOINTS.RECOMMENDATIONS_INTERACTIONS, body);
    },
  });
}
