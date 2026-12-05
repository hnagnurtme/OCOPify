import { Repeat } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatCount, formatRateBps } from '@/features/vendor-dashboard/format';
import type { VendorInsightsOverview } from '@/features/vendor-dashboard/types';
import { Badge, Card, FunnelConversionChart } from '@/shared/ui';

export interface VendorFunnelCardProps {
  overview: VendorInsightsOverview | undefined;
  isLoading: boolean;
}

function toBps(part: number, whole: number): number {
  if (whole <= 0 || part <= 0) return 0;
  return Math.round((part * 10_000) / whole);
}

export function VendorFunnelCard({ overview, isLoading }: VendorFunnelCardProps) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const language = i18n.language;
  const funnel = overview?.fulfillmentFunnel;
  const placed = funnel?.placedCount ?? 0;
  const confirmed = funnel?.confirmedCount ?? 0;
  const shipped = funnel?.shippedCount ?? 0;
  const completed = funnel?.completedCount ?? 0;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-heading text-foreground font-semibold">{t('funnel.title')}</h2>
          <p className="text-muted-foreground text-label">{t('funnel.subtitle')}</p>
        </div>

        {funnel !== undefined && funnel.uniqueBuyerCount > 0 ? (
          <Badge tone="info" size="sm" className="gap-1">
            <Repeat className="size-3" aria-hidden="true" />
            {t('funnel.repeatBuyers', {
              repeat: formatCount(language, funnel.repeatBuyerCount),
              total: formatCount(language, funnel.uniqueBuyerCount),
            })}
          </Badge>
        ) : null}
      </div>

      {!isLoading && placed === 0 ? (
        <p className="text-muted-foreground text-body py-8 text-center">{t('funnel.empty')}</p>
      ) : (
        <FunnelConversionChart
          ariaLabel={t('funnel.ariaLabel')}
          isLoading={isLoading && overview === undefined}
          formatRate={(bps) => formatRateBps(language, bps)}
          stages={[
            {
              id: 'placed',
              label: t('funnel.stages.placed'),
              count: placed,
              formattedCount: formatCount(language, placed),
              overallRateBps: placed > 0 ? 10_000 : 0,
              tone: 'chart-2',
            },
            {
              id: 'confirmed',
              label: t('funnel.stages.confirmed'),
              count: confirmed,
              formattedCount: formatCount(language, confirmed),
              overallRateBps: toBps(confirmed, placed),
              stepRateBps: toBps(confirmed, placed),
              tone: 'chart-1',
            },
            {
              id: 'shipped',
              label: t('funnel.stages.shipped'),
              count: shipped,
              formattedCount: formatCount(language, shipped),
              overallRateBps: toBps(shipped, placed),
              stepRateBps: toBps(shipped, confirmed),
              tone: 'chart-3',
            },
            {
              id: 'completed',
              label: t('funnel.stages.completed'),
              count: completed,
              formattedCount: formatCount(language, completed),
              overallRateBps: toBps(completed, placed),
              stepRateBps: toBps(completed, shipped),
              tone: 'chart-5',
            },
          ]}
        />
      )}
    </Card>
  );
}
