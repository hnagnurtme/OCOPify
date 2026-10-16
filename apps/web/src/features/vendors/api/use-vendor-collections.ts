import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorCollectionItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface VendorCollectionsResult {
  items: VendorCollectionItem[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}

export function useVendorCollections(
  slug: string | undefined,
  page = 1,
  limit = 6,
): UseQueryResult<VendorCollectionsResult, ApiError> {
  return useQuery<VendorCollectionsResult, ApiError>({
    queryKey: ['vendors', 'collections', slug, page, limit],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      const rawEnvelope: unknown = await apiClient.getEnvelope(
        VENDOR_ENDPOINTS.VENDOR_COLLECTIONS,
        {
          params: { slug, page, limit },
        },
      );

      let items: VendorCollectionItem[] = [];
      let total = 0;
      let totalPages = 1;
      let currentPage = page;
      let currentLimit = limit;

      if (rawEnvelope && typeof rawEnvelope === 'object') {
        const env = rawEnvelope as {
          data?: unknown;
          meta?: { total?: number; totalPages?: number; page?: number; limit?: number };
        };

        // Case 1: Standard envelope { data: items, meta: { total, ... } }
        if (Array.isArray(env.data)) {
          items = env.data as VendorCollectionItem[];
          if (env.meta) {
            total = env.meta.total ?? items.length;
            totalPages = env.meta.totalPages ?? 1;
            currentPage = env.meta.page ?? page;
            currentLimit = env.meta.limit ?? limit;
          }
        }
        // Case 2: Double wrapped envelope { data: { data: items, meta: { total, ... } } }
        else if (
          env.data &&
          typeof env.data === 'object' &&
          'data' in env.data &&
          Array.isArray(env.data.data)
        ) {
          const nested = env.data as {
            data: VendorCollectionItem[];
            meta?: { total?: number; totalPages?: number; page?: number; limit?: number };
          };
          items = nested.data;
          if (nested.meta) {
            total = nested.meta.total ?? items.length;
            totalPages = nested.meta.totalPages ?? 1;
            currentPage = nested.meta.page ?? page;
            currentLimit = nested.meta.limit ?? limit;
          }
        }
      }

      return {
        items,
        total,
        totalPages,
        page: currentPage,
        limit: currentLimit,
      };
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
