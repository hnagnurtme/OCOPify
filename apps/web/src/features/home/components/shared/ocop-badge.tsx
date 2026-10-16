import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface OcopBadgeProps {
  stars: number | null | undefined;
  className?: string | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
  variant?: 'pill' | 'figma-compact' | undefined;
}

export function OcopBadge({
  stars,
  className,
  size = 'md',
  variant = 'figma-compact',
}: OcopBadgeProps) {
  if (!stars || stars < 3 || stars > 5) return null;

  const starCount = Math.min(5, Math.max(3, Math.round(stars)));

  if (variant === 'figma-compact') {
    return (
      <span
        className={cn(
          'text-caption backdrop-blur-xs shadow-2xs border-border/60 inline-flex items-center gap-1 rounded border bg-white/95 px-2 py-0.5 font-semibold tracking-tight',
          starCount === 5
            ? 'border-ocop-star bg-ocop-star-light/95 text-ocop-star-foreground font-bold'
            : 'text-foreground-secondary',
          className,
        )}
      >
        <Star aria-hidden="true" className="fill-ocop-star text-ocop-star size-2.5" />
        <span>OCOP {starCount}</span>
      </span>
    );
  }

  const sizeClasses = {
    sm: 'text-caption px-1.5 py-0.5 gap-0.5',
    md: 'text-label px-2 py-0.5 gap-1',
    lg: 'text-body px-2.5 py-1 gap-1.5',
  };

  const starIconSizes = {
    sm: 'size-2.5',
    md: 'size-3',
    lg: 'size-3.5',
  };

  // Badge màu sắc theo số sao OCOP
  const colorClasses =
    starCount === 5
      ? 'bg-ocop-star/10 text-ocop-star-foreground border-ocop-star font-bold'
      : starCount === 4
        ? 'bg-primary-500/10 text-primary border-primary-300 font-semibold'
        : 'bg-terracotta/10 text-terracotta border-terracotta font-medium';

  return (
    <span
      className={cn(
        'shadow-2xs backdrop-blur-xs rounded-pill inline-flex items-center border transition-colors',
        colorClasses,
        sizeClasses[size],
        className,
      )}
    >
      <span className="flex items-center">
        {['star-1', 'star-2', 'star-3', 'star-4', 'star-5'].slice(0, starCount).map((slotId) => (
          <Star key={slotId} className={cn('fill-current', starIconSizes[size])} />
        ))}
      </span>
      <span>OCOP {starCount} Sao</span>
    </span>
  );
}
