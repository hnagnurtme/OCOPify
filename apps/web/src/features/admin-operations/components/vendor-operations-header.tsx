import { useTranslation } from 'react-i18next';

import { formatThresholdBps } from '@/features/admin-operations/format';
import type { DisciplineThresholds } from '@/features/admin-operations/types';
import { Alert } from '@/shared/ui';

export interface VendorOperationsHeaderProps {
  /** From `stats` or the list's `meta`; `undefined` until either answers. */
  settings: { windowDays: number; thresholds: DisciplineThresholds } | undefined;
}

/**
 * The card title of `420:21242` and its "Chu kỳ … • Ngưỡng …" line, with the
 * cycle and both thresholds read from the API rather than restated (plan/09
 * §3.3), followed by the note that says what "do lỗi Người bán" counts (DR-0042
 * Lệch #17, Q33): only cancellations the cooperative caused — `cancel_initiator`
 * `VENDOR` or `SYSTEM_SLA` — against every paid sub-order.
 */
export function VendorOperationsHeader({ settings }: VendorOperationsHeaderProps) {
  const { t, i18n } = useTranslation('adminOperations');

  return (
    <>
      <div>
        <h2 className="text-heading text-foreground font-semibold">{t('operations.title')}</h2>
        {settings === undefined ? null : (
          <p className="text-muted-foreground text-body">
            {t('operations.subtitle', {
              days: settings.windowDays,
              warning: formatThresholdBps(i18n.language, settings.thresholds.warningFromBps),
              violation: formatThresholdBps(i18n.language, settings.thresholds.violationAboveBps),
            })}
          </p>
        )}
      </div>

      <Alert tone="info" title={t('operations.attribution.title')}>
        <p>
          {settings === undefined
            ? t('operations.attribution.body')
            : t('operations.attribution.bodyWithSample', {
                count: settings.thresholds.minSampleSize,
              })}
        </p>
      </Alert>
    </>
  );
}
