import { cn } from '@/lib/utils';

export interface ProgressBarProps {
  /** Completed units. Clamped against `total`, so a stale count cannot overflow the track. */
  value: number;
  total: number;
  /** The accessible name. A bar with no name is decoration to assistive tech. */
  label: string;
  /** Past the deadline the fill turns warning: the colour is the alarm, not a second element. */
  isOverdue?: boolean | undefined;
  className?: string | undefined;
}

const FULL_PERCENT = 100;

export function ProgressBar({
  value,
  total,
  label,
  isOverdue = false,
  className,
}: ProgressBarProps) {
  const safeTotal = total > 0 ? total : 1;
  const done = Math.min(Math.max(value, 0), safeTotal);
  const percent = (done / safeTotal) * FULL_PERCENT;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={cn('bg-sunken rounded-pill h-2 w-full overflow-hidden', className)}
    >
      {/*
        The width is the one genuinely dynamic length in the design system, so it
        is a style rather than a class: a Tailwind arbitrary value cannot hold a
        runtime number, and `lint-ui` rejects one anyway.
      */}
      <div
        style={{ width: `${String(percent)}%` }}
        className={cn(
          'rounded-pill h-full transition-all',
          isOverdue ? 'bg-warning' : 'bg-primary',
        )}
      />
    </div>
  );
}
