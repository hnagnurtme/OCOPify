import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { useVendorInsightsOverview } from '@/features/vendor-dashboard/api/use-vendor-insights';
import { HealthWidget } from '@/features/vendor-dashboard/components/health-widget';
import { MoneyKpiTiles } from '@/features/vendor-dashboard/components/money-kpi-tiles';
import { OcopAlert } from '@/features/vendor-dashboard/components/ocop-alert';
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
  VENDOR_DASHBOARD_PERIODS,
  resolveVendorDashboardPeriod,
  toVendorDashboardPeriod,
} from '@/features/vendor-dashboard/period';
import { useVendorOrderStats } from '@/features/vendor-orders';
import { Alert, CanAction, PageHeader, PageShell, Select } from '@/shared/ui';

export function VendorDashboardPage() {
  const { t } = useTranslation('vendorDashboard');
  const [params, setParams] = useSearchParams();
  const period = toVendorDashboardPeriod(params.get('period'));
  const range = useMemo(() => resolveVendorDashboardPeriod(period, new Date()), [period]);

  const hasActiveVendor = useAuthStore(selectHasActiveVendor);
  const fullName = useAuthStore((state) => state.user?.fullName ?? '');

  const stats = useVendorOrderStats();
  const insights = useVendorInsightsOverview(range);

  function changePeriod(next: string): void {
    const resolved = toVendorDashboardPeriod(next);
    const nextParams = new URLSearchParams(params);
    if (resolved === DEFAULT_VENDOR_DASHBOARD_PERIOD) nextParams.delete('period');
    else nextParams.set('period', resolved);
    setParams(nextParams, { replace: true });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
          actions={
            <Select
              aria-label={t('period.label')}
              size="sm"
              className="w-44"
              value={period}
              options={VENDOR_DASHBOARD_PERIODS.map((value) => ({
                value,
                label: t(`period.options.${value}`),
              }))}
              onChange={(event) => {
                changePeriod(event.target.value);
              }}
            />
          }
        />
      }
    >
      {stats.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}

      <div>
        <h2 className="text-foreground text-heading font-semibold">
          {t('welcome.title', { name: fullName })}
        </h2>
        <p className="text-muted-foreground text-body">{t('welcome.subtitle')}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SlaAlert stats={stats.data} />
        <OcopAlert />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OrderKpiTiles stats={stats.data} isLoading={stats.isPending} />
        <CanAction I="manage" a="Payout">
          <MoneyKpiTiles period={range} comparison={insights.data?.revenueComparison} />
        </CanAction>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <CanAction I="manage" a="Payout">
          <div className="xl:col-span-2">
            <RevenueTrendCard period={range} />
          </div>
        </CanAction>
        <VendorFunnelCard overview={insights.data} isLoading={insights.isPending} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <VendorMixCard overview={insights.data} isLoading={insights.isPending} />
        <VendorTopProductsCard overview={insights.data} isLoading={insights.isPending} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <VendorReviewsCard overview={insights.data} isLoading={insights.isPending} />
        </div>
        <HealthWidget stats={stats.data} isLoading={stats.isPending} />
      </div>

      <RecentOrdersCard />
    </PageShell>
  );
}
