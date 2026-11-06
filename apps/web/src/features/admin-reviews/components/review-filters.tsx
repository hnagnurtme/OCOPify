import { useTranslation } from 'react-i18next';

import {
  ADMIN_REVIEW_STATUSES,
  REVIEW_RATINGS,
  type AdminReviewFilter,
} from '@/features/admin-reviews/types';
import { Select } from '@/shared/ui';

export interface ReviewFiltersProps {
  filter: AdminReviewFilter;
  onChange: (key: 'status' | 'rating', value: string | undefined) => void;
}

/** Status and star filters for the list toolbar. Empty value means "all". */
export function ReviewFilters({ filter, onChange }: ReviewFiltersProps) {
  const { t } = useTranslation('adminReviews');

  return (
    <>
      <Select
        size="sm"
        aria-label={t('filters.status')}
        value={filter.status ?? ''}
        options={[
          { value: '', label: t('filters.allStatuses') },
          ...ADMIN_REVIEW_STATUSES.map((status) => ({
            value: status,
            label: t(`status.${status}`),
          })),
        ]}
        onChange={(event) => {
          onChange('status', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('filters.rating')}
        value={filter.rating === undefined ? '' : String(filter.rating)}
        options={[
          { value: '', label: t('filters.allRatings') },
          ...REVIEW_RATINGS.map((rating) => ({
            value: String(rating),
            label: t('filters.ratingOption', { count: rating }),
          })),
        ]}
        onChange={(event) => {
          onChange('rating', event.target.value);
        }}
      />
    </>
  );
}
