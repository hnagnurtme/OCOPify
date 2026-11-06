import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

const STAR_COUNT = 5;

/**
 * A rating drawn as five stars, filled up to the score.
 *
 * The score is also the accessible name: the fill alone does not reach a
 * screen reader, and a colour difference alone does not reach everyone else.
 */
export function ReviewStars({ rating, label }: { rating: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-0.5">
      {Array.from({ length: STAR_COUNT }, (_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className={cn(
            'size-4',
            index < rating ? 'text-warning fill-current' : 'text-border fill-none',
          )}
        />
      ))}
    </span>
  );
}
