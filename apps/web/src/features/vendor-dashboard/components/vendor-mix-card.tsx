import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatCompactMoney, formatCount, formatRateBps } from '@/features/vendor-dashboard/format';
import type { VendorInsightsOverview } from '@/features/vendor-dashboard/types';
import {
  Card,
  DonutBreakdownChart,
  SegmentedControl,
  pickChartTone,
  type DonutSlice,
} from '@/shared/ui';

type MixTab = 'category' | 'ocop' | 'promo';

export interface VendorMixCardProps {
  overview: VendorInsightsOverview | undefined;
  isLoading: boolean;
}

export function VendorMixCard({ overview, isLoading }: VendorMixCardProps) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const language = i18n.language;
  const [tab, setTab] = useState<MixTab>('category');

  const showMoney = overview?.canViewRevenue === true;

  const buildSlices = (): DonutSlice[] => {
    if (overview === undefined) return [];

    if (tab === 'ocop') {
      return overview.ocopStarBreakdown.map((item, idx) => ({
        id: `star-${String(item.starRating)}`,
        label:
          item.starRating > 0
            ? t('mix.ocopTier', { stars: item.starRating })
            : t('mix.ocopUnrated'),
        value: showMoney && item.revenueMinor !== null ? item.revenueMinor : item.quantitySold,
        shareBps:
          showMoney && item.revenueShareBps !== null ? item.revenueShareBps : item.quantityShareBps,
        tone: item.starRating >= 4 ? 'ocop' : pickChartTone(idx + 1),
        sublabel: t('mix.unitsSold', { count: item.quantitySold }),
      }));
    }

    if (tab === 'promo') {
      return overview.promoChannelBreakdown.map((item, idx) => ({
        id: item.channel,
        label: t(`mix.promoChannels.${item.channel}`),
        value: showMoney && item.revenueMinor !== null ? item.revenueMinor : item.quantitySold,
        shareBps:
          showMoney && item.revenueShareBps !== null ? item.revenueShareBps : item.quantityShareBps,
        tone: pickChartTone(idx),
        sublabel: t('mix.unitsSold', { count: item.quantitySold }),
      }));
    }

    return overview.categoryBreakdown.map((item, idx) => ({
      id: item.categoryId,
      label: item.categoryName,
      value: showMoney && item.revenueMinor !== null ? item.revenueMinor : item.quantitySold,
      shareBps:
        showMoney && item.revenueShareBps !== null ? item.revenueShareBps : item.quantityShareBps,
      tone: pickChartTone(idx),
      sublabel: t('mix.unitsSold', { count: item.quantitySold }),
    }));
  };

  const slices = buildSlices();
  const totalUnits = (overview?.categoryBreakdown ?? []).reduce(
    (sum, item) => sum + item.quantitySold,
    0,
  );
  const totalRevenue = (overview?.categoryBreakdown ?? []).reduce(
    (sum, item) => sum + (item.revenueMinor ?? 0),
    0,
  );

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-heading text-foreground font-semibold">{t('mix.title')}</h2>
          <p className="text-muted-foreground text-label">
            {showMoney ? t('mix.subtitleMoney') : t('mix.subtitleUnits')}
          </p>
        </div>

        <SegmentedControl
          aria-label={t('mix.title')}
          size="sm"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: 'category', label: t('mix.tabs.category') },
            { value: 'ocop', label: t('mix.tabs.ocop') },
            { value: 'promo', label: t('mix.tabs.promo') },
          ]}
        />
      </div>

      {!isLoading && slices.length === 0 ? (
        <p className="text-muted-foreground text-body py-8 text-center">{t('mix.empty')}</p>
      ) : (
        <DonutBreakdownChart
          ariaLabel={t('mix.ariaLabel')}
          isLoading={isLoading && overview === undefined}
          slices={slices}
          centerLabel={showMoney ? t('mix.centerRevenue') : t('mix.centerUnits')}
          centerValue={
            showMoney
              ? formatCompactMoney(language, totalRevenue)
              : formatCount(language, totalUnits)
          }
          formatValue={(val) =>
            showMoney ? formatCompactMoney(language, val) : t('mix.unitsSold', { count: val })
          }
          formatShare={(bps) => formatRateBps(language, bps)}
        />
      )}
    </Card>
  );
}
