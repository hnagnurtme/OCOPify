import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useVendorInsightsOverview } from '@/features/vendor-dashboard/api/use-vendor-insights';
import { HealthWidget } from '@/features/vendor-dashboard/components/health-widget';
import { MoneyKpiTiles } from '@/features/vendor-dashboard/components/money-kpi-tiles';
import { OrderKpiTiles } from '@/features/vendor-dashboard/components/order-kpi-tiles';
import { RecentOrdersCard } from '@/features/vendor-dashboard/components/recent-orders-card';
import { RevenueTrendCard } from '@/features/vendor-dashboard/components/revenue-trend-card';
import { SlaAlert } from '@/features/vendor-dashboard/components/sla-alert';
import { VendorFunnelCard } from '@/features/vendor-dashboard/components/vendor-funnel-card';
import { VendorMixCard } from '@/features/vendor-dashboard/components/vendor-mix-card';
import { VendorReviewsCard } from '@/features/vendor-dashboard/components/vendor-reviews-card';
import { VendorTopProductsCard } from '@/features/vendor-dashboard/components/vendor-top-products-card';
import {
  DEFAULT_VENDOR_DASHBOARD_PERIOD,
  resolveVendorDashboardPeriod,
} from '@/features/vendor-dashboard/period';
import { useVendorOrderStats } from '@/features/vendor-orders';
import { Alert } from '@/shared/ui';

export function VendorDashboardOverview({ vendorId }: { vendorId: string }) {
  const { t } = useTranslation('vendorDashboard');
  const range = useMemo(
    () => resolveVendorDashboardPeriod(DEFAULT_VENDOR_DASHBOARD_PERIOD, new Date()),
    [],
  );
  const stats = useVendorOrderStats(vendorId);
  const insights = useVendorInsightsOverview(range, vendorId);

  return (
    <>
      {stats.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}
      <SlaAlert stats={stats.data} isReadOnly />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OrderKpiTiles stats={stats.data} isLoading={stats.isPending} />
        <MoneyKpiTiles
          period={range}
          vendorId={vendorId}
          comparison={insights.data?.revenueComparison}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RevenueTrendCard period={range} vendorId={vendorId} />
        </div>
        <VendorFunnelCard overview={insights.data} isLoading={insights.isPending} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <VendorMixCard overview={insights.data} isLoading={insights.isPending} />
        <VendorTopProductsCard overview={insights.data} isLoading={insights.isPending} isReadOnly />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <VendorReviewsCard overview={insights.data} isLoading={insights.isPending} isReadOnly />
        </div>
        <HealthWidget stats={stats.data} isLoading={stats.isPending} />
      </div>

      <RecentOrdersCard vendorId={vendorId} />
    </>
  );
}
