import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/ui';

/**
 * The star count as Figma draws it: the number and a star icon, tone warning
 * (DR-0042 §6). The number is spelled out for a screen reader, because a lone
 * star icon reads as nothing.
 */
export function ReviewRating({ rating }: { rating: number }) {
  const { t } = useTranslation('adminReviews');

  return (
    <Badge tone="warning" className="gap-1">
      <span aria-hidden="true">{rating}</span>
      <Star className="size-3 fill-current" aria-hidden="true" />
      <span className="sr-only">{t('rating.label', { count: rating })}</span>
    </Badge>
  );
}
