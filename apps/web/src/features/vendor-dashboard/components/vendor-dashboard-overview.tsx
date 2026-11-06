import { useTranslation } from 'react-i18next';

import { HealthWidget } from '@/features/vendor-dashboard/components/health-widget';
import { MoneyKpiTiles } from '@/features/vendor-dashboard/components/money-kpi-tiles';
import { OrderKpiTiles } from '@/features/vendor-dashboard/components/order-kpi-tiles';
import { RecentOrdersCard } from '@/features/vendor-dashboard/components/recent-orders-card';
import { RevenueTrendCard } from '@/features/vendor-dashboard/components/revenue-trend-card';
import { SlaAlert } from '@/features/vendor-dashboard/components/sla-alert';
import { useVendorOrderStats } from '@/features/vendor-orders';
import { Alert } from '@/shared/ui';

/**
 * The shop's overview as a platform admin reads it: the KPI tiles, the revenue
 * trend, the health widget and the recent orders of one named shop, read-only
 * (DR-0051). Same blocks as `/vendor`, fed from the `admin/vendors/:id/*`
 * endpoints instead of the session's shop. The certificate band is left out:
 * its query is the signed-in shop's own.
 */
export function VendorDashboardOverview({ vendorId }: { vendorId: string }) {
  const { t } = useTranslation('vendorDashboard');
  const stats = useVendorOrderStats(vendorId);

  return (
    <>
      {stats.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}
      <SlaAlert stats={stats.data} isReadOnly />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OrderKpiTiles stats={stats.data} isLoading={stats.isPending} />
        <MoneyKpiTiles vendorId={vendorId} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RevenueTrendCard vendorId={vendorId} />
        </div>
        <HealthWidget stats={stats.data} isLoading={stats.isPending} />
      </div>
      <RecentOrdersCard vendorId={vendorId} />
    </>
  );
}
