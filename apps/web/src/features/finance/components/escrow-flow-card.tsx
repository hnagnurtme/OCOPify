import { useTranslation } from 'react-i18next';

import { formatMoney, formatDayLabel } from '@/features/finance/format';
import type { EscrowFlow } from '@/features/finance/types';
import { Button, Card, ComboTimeSeriesChart, ErrorState } from '@/shared/ui';

export interface EscrowFlowCardProps {
  flow: EscrowFlow | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/**
 * "Biến động dòng tiền Ký quỹ" (Figma `287:12531`, DR-0045 Lệch): money into
 * escrow and money released to shops per day, last seven days. Grouped
 * columns instead of Figma's lines, with a money axis and the figures of a day
 * on hover. The API returns every day, so a quiet day is a zero column, not a gap.
 */
export function EscrowFlowCard({ flow, isLoading, isError, onRetry }: EscrowFlowCardProps) {
  const { t, i18n } = useTranslation('finance');
  const language = i18n.language;
  const points = flow?.points ?? [];
  const hasMovement = points.some((point) => point.inflowMinor > 0 || point.releasedMinor > 0);

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('overview.flow.title')}</h2>
        <p className="text-muted-foreground text-label">
          {t('overview.flow.subtitle', { count: flow?.days ?? points.length })}
        </p>
      </div>

      {isError ? (
        <ErrorState
          isInline
          title={t('overview.flow.loadFailed')}
          action={
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !isLoading && !hasMovement ? (
        <p className="text-muted-foreground text-body py-10 text-center">
          {t('overview.flow.empty')}
        </p>
      ) : (
        <ComboTimeSeriesChart
          ariaLabel={t('overview.flow.ariaLabel')}
          isLoading={isLoading}
          formatLeftAxis={(value) => formatMoney(language, value)}
          formatValue={(value) => formatMoney(language, value)}
          buckets={points.map((point) => ({
            key: point.day,
            label: formatDayLabel(language, point.day),
          }))}
          series={[
            {
              id: 'released',
              label: t('overview.flow.released'),
              tone: 'primary',
              kind: 'bar',
              values: points.map((point) => point.releasedMinor),
            },
            {
              id: 'inflow',
              label: t('overview.flow.inflow'),
              tone: 'info',
              kind: 'bar',
              values: points.map((point) => point.inflowMinor),
            },
          ]}
        />
      )}
    </Card>
  );
}
