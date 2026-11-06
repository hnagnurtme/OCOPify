import { Star } from 'lucide-react';

import { Badge, type BadgeTone } from '@/shared/ui';

export interface OcopStarBadgeProps {
  /** The 3, 4, or 5 star rating. */
  stars: number;
  /** Custom label, e.g. "4 sao OCOP". Defaults to `${stars} sao`. */
  label?: string | undefined;
  tone?: BadgeTone | undefined;
  className?: string | undefined;
}

/**
 * Standard OCOP star badge with the golden star icon and warning/gold tone.
 */
export function OcopStarBadge({ stars, label, tone = 'warning', className }: OcopStarBadgeProps) {
  const displayLabel = label ?? `${String(stars)} sao`;

  return (
    <Badge tone={tone} className={className}>
      <Star className="text-ocop-star fill-ocop-star size-3.5" aria-hidden="true" />
      <span>{displayLabel}</span>
    </Badge>
  );
}
