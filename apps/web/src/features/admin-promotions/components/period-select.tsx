import { useTranslation } from 'react-i18next';

import { monthParts, recentMonths } from '@/features/admin-promotions/period';
import { Select } from '@/shared/ui';

interface PeriodSelectProps {
  /** `YYYY-MM`, Vietnam time. */
  value: string;
  currentMonth: string;
  onChange: (month: string) => void;
}

/**
 * The "Tháng này" period control of Figma, placed in `PageHeader.actions` and
 * built on `Select` (DR-0041, DR-0042 user decision 2026-11-01). It drives the
 * stats tiles only: the voucher table lists vouchers, not a month's activity.
 */
export function PeriodSelect({ value, currentMonth, onChange }: PeriodSelectProps) {
  const { t } = useTranslation('adminPromotions');

  const options = recentMonths(currentMonth).map((month) => ({
    value: month,
    label: month === currentMonth ? t('period.thisMonth') : t('period.month', monthParts(month)),
  }));

  return (
    <Select
      aria-label={t('period.label')}
      size="sm"
      options={options}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}
