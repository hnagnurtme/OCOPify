import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { FlashSaleCampaign, FlashSaleProductItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useCurrentFlashSale(): UseQueryResult<FlashSaleCampaign | null, ApiError> {
  return useQuery<FlashSaleCampaign | null, ApiError>({
    queryKey: ['flash-sales', 'current'],
    queryFn: async () => {
      const data = await apiClient.get(HOME_ENDPOINTS.FLASH_SALES_CURRENT);
      if (data && typeof data === 'object' && 'id' in data) {
        return data as FlashSaleCampaign;
      }
      return null;
    },
    staleTime: 60 * 1000,
  });
}

export function useFlashSaleProducts(
  campaignId: string | undefined,
  limit = 8,
): UseQueryResult<FlashSaleProductItem[], ApiError> {
  return useQuery<FlashSaleProductItem[], ApiError>({
    queryKey: ['flash-sales', campaignId, 'products', limit],
    queryFn: async () => {
      if (!campaignId) return [];
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.FLASH_SALES_PRODUCTS, {
        params: { id: campaignId, limit },
      });
      return envelope.data;
    },
    enabled: Boolean(campaignId),
    staleTime: 60 * 1000,
  });
}
