import { useTranslation } from 'react-i18next';

import { Card, EmptyState } from '@/shared/ui';

/**
 * "Hạch toán Đơn Chuyển Hoàn" (Figma `287:14702`). The return-to-origin
 * charges and the "Ghi nhận công nợ" action need `GET finance/rto-charges` and
 * the Pha 3d columns; until then the card keeps its place and says what it is
 * waiting for. TODO(plan10-3d)
 */
export function RtoChargesCard() {
  const { t } = useTranslation('finance');

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('refunds.rto.title')}</h2>
        <p className="text-muted-foreground text-label">{t('refunds.rto.subtitle')}</p>
      </div>
      <EmptyState
        isInline
        title={t('refunds.rto.pendingTitle')}
        description={t('refunds.rto.pendingDescription')}
      />
    </Card>
  );
}
