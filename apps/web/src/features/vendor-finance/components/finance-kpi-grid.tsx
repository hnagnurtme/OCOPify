import { Banknote, Clock3, Receipt, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatMoney } from '@/features/vendor-finance/format';
import type { VendorFinanceSummary } from '@/features/vendor-finance/types';
import { cn } from '@/lib/utils';
import { Card, Skeleton } from '@/shared/ui';

export interface FinanceKpiGridProps {
  summary: VendorFinanceSummary | undefined;
  isLoading: boolean;
}

interface Tile {
  id: string;
  icon: LucideIcon;
  tone: string;
  amountMinor: number;
  label: string;
  hint: string;
}

/**
 * The four tiles of Figma `200:14226`.
 *
 * Every figure is server-side: `sub_orders` already carries
 * `commission_amount_minor` and `vendor_net_earning_minor`, so this screen
 * never computes a commission of its own (plan/08 §2).
 */
export function FinanceKpiGrid({ summary, isLoading }: FinanceKpiGridProps) {
  const { t, i18n } = useTranslation('vendorFinance');

  const tiles: Tile[] = [
    {
      id: 'available',
      icon: Banknote,
      tone: 'bg-primary-light text-primary',
      amountMinor: summary?.availableBalanceMinor ?? 0,
      label: t('kpi.available.label'),
      hint: t('kpi.available.hint'),
    },
    {
      id: 'held',
      icon: Clock3,
      tone: 'bg-warning-light text-warning',
      amountMinor: summary?.heldEarningsMinor ?? 0,
      label: t('kpi.held.label'),
      hint: t('kpi.held.hint'),
    },
    {
      id: 'revenue',
      icon: TrendingUp,
      tone: 'bg-info-light text-info',
      amountMinor: summary?.periodRevenueMinor ?? 0,
      label: t('kpi.revenue.label'),
      hint: t('kpi.revenue.hint'),
    },
    {
      id: 'commission',
      icon: Receipt,
      tone: 'bg-muted text-foreground-secondary',
      amountMinor: summary?.periodCommissionMinor ?? 0,
      label: t('kpi.commission.label'),
      hint: t('kpi.commission.hint'),
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile) => (
        <Card key={tile.id}>
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'rounded-inner flex size-10 shrink-0 items-center justify-center',
                tile.tone,
              )}
            >
              <tile.icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground text-caption uppercase">{tile.label}</p>
              {isLoading && summary === undefined ? (
                <Skeleton className="mt-1 h-6 w-32" />
              ) : (
                <p className="text-foreground text-heading font-bold tabular-nums">
                  {formatMoney(i18n.language, tile.amountMinor)}
                </p>
              )}
              <p className="text-muted-foreground text-label mt-1">{tile.hint}</p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
