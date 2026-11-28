import { useCallback, useEffect, useState } from 'react';

import { getVendorOrders, getVendorProducts, getVendorProfile } from '@/services/vendor-service';
import type {
  VendorOrder,
  VendorOrdersQuery,
  VendorProduct,
  VendorProductsQuery,
  VendorProfile,
} from '@/types/vendor';

interface AsyncState<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể tải dữ liệu gian hàng.';
}

function useAsyncResource<T>(
  loader: () => Promise<T>,
  dependencies: readonly unknown[],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const refetch = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void loader()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(errorMessage(reason));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // The loader is intentionally supplied by each stable hook wrapper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, ...dependencies]);

  return { data, isLoading, error, refetch };
}

export function useVendorProfile(): AsyncState<VendorProfile> {
  return useAsyncResource(getVendorProfile, []);
}

export function useVendorProducts(
  vendorId: string,
  query: VendorProductsQuery = {},
): AsyncState<{ items: VendorProduct[]; total: number }> {
  const queryKey = JSON.stringify(query);
  const state = useAsyncResource(() => getVendorProducts(query), [vendorId, queryKey]);
  return {
    ...state,
    data: state.data ? { items: state.data.data, total: state.data.meta.total } : null,
  };
}

export function useVendorOrders(
  query: VendorOrdersQuery = {},
): AsyncState<{ items: VendorOrder[]; total: number }> {
  const queryKey = JSON.stringify(query);
  const state = useAsyncResource(() => getVendorOrders(query), [queryKey]);
  return {
    ...state,
    data: state.data ? { items: state.data.data, total: state.data.meta.total } : null,
  };
}
