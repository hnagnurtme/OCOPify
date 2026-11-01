import { BadgeX, CalendarClock, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useCertificationExpiryStats } from '@/features/admin-operations/api/use-certification-expiries';
import { formatCount } from '@/features/admin-operations/format';
import { Alert, Button, StatTile } from '@/shared/ui';

/**
 * "Chỉ số chứng nhận" and the red band under it (DR-0042 §7).
 *
 * Three tiles, not Figma's four: "Đang gia hạn" and the hints "12 hồ sơ chưa
 * nộp", "42 sản phẩm bị ảnh hưởng" have no source (Lệch #40). The band says
 * only what the storefront does today — no reminder job exists (Lệch #41, Q41).
 */
export function CertificationStats() {
  const { t, i18n } = useTranslation('adminOperations');
  const stats = useCertificationExpiryStats();
  const count = (value: number | undefined) =>
    value === undefined ? '' : formatCount(i18n.language, value);

  if (stats.isError) {
    return (
      <Alert
        tone="danger"
        title={t('certifications.stats.error')}
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void stats.refetch();
            }}
          >
            {t('actions.retry')}
          </Button>
        }
      >
        <p>{t('certifications.stats.errorHint')}</p>
      </Alert>
    );
  }

  const data = stats.data;

  return (
    <section aria-labelledby="certification-stats-heading" className="space-y-4">
      <h2 id="certification-stats-heading" className="sr-only">
        {t('certifications.stats.heading')}
      </h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t('certifications.stats.expired')}
          value={count(data?.expiredCount)}
          icon={BadgeX}
          iconTone="danger"
          isLoading={stats.isPending}
        />
        <StatTile
          label={t('certifications.stats.within30')}
          value={count(data?.expiringWithin30Days)}
          hint={
            data === undefined
              ? undefined
              : t('certifications.stats.within30Hint', {
                  within60: count(data.expiringWithin60Days),
                  within90: count(data.expiringWithin90Days),
                })
          }
          icon={CalendarClock}
          iconTone="warning"
          isLoading={stats.isPending}
        />
        <StatTile
          label={t('certifications.stats.hidden')}
          value={count(data?.hiddenProductCount)}
          hint={t('certifications.stats.hiddenHint')}
          icon={EyeOff}
          iconTone="danger"
          isLoading={stats.isPending}
        />
      </div>

      {data === undefined || data.expiredCount === 0 ? null : (
        <Alert
          tone="danger"
          title={t('certifications.alert.title', { count: count(data.expiredCount) })}
        >
          <p>{t('certifications.alert.body', { hidden: count(data.hiddenProductCount) })}</p>
        </Alert>
      )}
    </section>
  );
}
