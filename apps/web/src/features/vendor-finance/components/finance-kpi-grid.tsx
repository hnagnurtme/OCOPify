import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatMoney } from '@/features/vendor-finance/format';
import type { VendorFinanceSummary } from '@/features/vendor-finance/types';
import { Card, Skeleton } from '@/shared/ui';

export interface FinanceKpiGridProps {
  summary: VendorFinanceSummary | undefined;
  isLoading: boolean;
}

interface Tile {
  id: string;
  amountMinor: number;
  label: string;
  hint: string;
}

/**
 * The four tiles of Figma `200:14226`, in the drawing's own order: revenue of
 * the period, money still held in escrow, money actually paid out, and the
 * commission and fees deducted.
 *
 * The drawing stacks label, figure and a short note with no icon chip beside
 * them, which is why this grid has none: the tile is a number, and a coloured
 * square in front of every number turns a row of figures into a row of icons.
 *
 * Every figure is server-side: `sub_orders` already carries
 * `commission_amount_minor` and `vendor_net_earning_minor`, so this screen
 * never computes a commission of its own (plan/08 §2).
 */
export function FinanceKpiGrid({ summary, isLoading }: FinanceKpiGridProps) {
  const { t, i18n } = useTranslation('vendorFinance');

  const tiles: Tile[] = [
    {
      id: 'revenue',
      amountMinor: summary?.periodRevenueMinor ?? 0,
      label: t('kpi.revenue.label'),
      hint: t('kpi.revenue.hint', { count: summary?.periodSubOrderCount ?? 0 }),
    },
    {
      id: 'held',
      amountMinor: summary?.heldEarningsMinor ?? 0,
      label: t('kpi.held.label'),
      hint: t('kpi.held.hint'),
    },
    {
      id: 'paidOut',
      amountMinor: summary?.periodPaidOutMinor ?? 0,
      label: t('kpi.paidOut.label'),
      // The balance the drawing has no room for rides here rather than in a
      // fifth tile, which would break the four-up grid.
      hint: t('kpi.paidOut.hint', {
        balance: formatMoney(i18n.language, summary?.availableBalanceMinor ?? 0),
      }),
    },
    {
      id: 'commission',
      amountMinor: summary?.periodCommissionMinor ?? 0,
      label: t('kpi.commission.label'),
      hint: t('kpi.commission.hint'),
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile) => (
        <Card key={tile.id} className="flex flex-col gap-3 p-5">
          <p className="text-muted-foreground text-label">{tile.label}</p>
          {isLoading && summary === undefined ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <p className="text-foreground text-title font-extrabold tabular-nums">
              {formatMoney(i18n.language, tile.amountMinor)}
            </p>
          )}
          <p className="text-primary text-caption flex items-center gap-1 normal-case">
            <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
            {tile.hint}
          </p>
        </Card>
      ))}
    </div>
  );
}
