import { CirclePause, PackageCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { VendorCatalogStats } from '@/features/vendor-catalog/types';
import { cn } from '@/lib/utils';
import { Card, Skeleton } from '@/shared/ui';

export interface CatalogStatsBarProps {
  /** `undefined` while the first page is in flight. */
  stats: VendorCatalogStats | undefined;
  isPending: boolean;
}

const METRICS = [
  { key: 'selling', icon: PackageCheck, tone: 'text-primary' },
  { key: 'lowStock', icon: TriangleAlert, tone: 'text-warning' },
  { key: 'outOfStock', icon: CirclePause, tone: 'text-destructive' },
] as const;

/**
 * The three numbers above the table.
 *
 * They come from `meta.stats`, which the server computes over the whole shop.
 * Counting the twenty rows of page one and printing "48" is the version of this
 * component that is wrong on every page but the last
 * (`plan/02-vendor-catalog.md` §5.1).
 */
export function CatalogStatsBar({ stats, isPending }: CatalogStatsBarProps) {
  const { t, i18n } = useTranslation('vendorCatalog');
  const formatter = new Intl.NumberFormat(i18n.language);

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {METRICS.map(({ key, icon: Icon, tone }) => {
        const value =
          stats === undefined
            ? null
            : key === 'selling'
              ? stats.sellingSkuCount
              : key === 'lowStock'
                ? stats.lowStockCount
                : stats.outOfStockCount;

        return (
          <Card key={key} className="flex items-center gap-3">
            <Icon className={cn(tone, 'size-5 shrink-0')} aria-hidden="true" />
            <div className="min-w-0">
              {isPending && value === null ? (
                <Skeleton className="h-6 w-12" />
              ) : (
                <p className="text-foreground text-title font-bold tabular-nums">
                  {value === null ? '—' : formatter.format(value)}
                </p>
              )}
              <p className="text-muted-foreground text-label">{t(`stats.${key}`)}</p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
