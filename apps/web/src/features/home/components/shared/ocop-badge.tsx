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
          'text-2xs backdrop-blur-xs shadow-2xs inline-flex items-center gap-1 rounded border border-slate-200/60 bg-white/95 px-2 py-0.5 font-semibold tracking-tight',
          starCount === 5
            ? 'border-amber-300 bg-amber-50/95 font-bold text-amber-700'
            : 'text-slate-700',
          className,
        )}
      >
        <span>☆ OCOP {starCount}★</span>
      </span>
    );
  }

  const sizeClasses = {
    sm: 'text-[10px] px-1.5 py-0.5 gap-0.5',
    md: 'text-xs px-2 py-0.5 gap-1',
    lg: 'text-sm px-2.5 py-1 gap-1.5',
  };

  const starIconSizes = {
    sm: 'h-2.5 w-2.5',
    md: 'h-3 w-3',
    lg: 'h-3.5 w-3.5',
  };

  // Badge màu sắc theo số sao OCOP
  const colorClasses =
    starCount === 5
      ? 'bg-amber-500/10 text-amber-700 border-amber-300 font-bold'
      : starCount === 4
        ? 'bg-emerald-500/10 text-emerald-700 border-emerald-300 font-semibold'
        : 'bg-orange-500/10 text-orange-700 border-orange-300 font-medium';

  return (
    <span
      className={cn(
        'shadow-2xs backdrop-blur-xs inline-flex items-center rounded-full border transition-colors',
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
