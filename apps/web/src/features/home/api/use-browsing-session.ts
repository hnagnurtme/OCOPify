import { useEffect } from 'react';

import { useAuthStore } from '@/entities/session';
import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import { apiClient } from '@/lib/http/client';

export function useInitBrowsingSession(): void {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) return;

    // Khởi tạo hoặc tái sử dụng browsing session cho khách vãng lai
    apiClient.post(HOME_ENDPOINTS.BROWSING_SESSIONS).catch(() => {
      // Bỏ qua lỗi nếu mạng tạm thời gián đoạn
    });
  }, [isAuthenticated]);
}
