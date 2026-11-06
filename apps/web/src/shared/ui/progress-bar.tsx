import { cn } from '@/lib/utils';

export interface ProgressBarProps {
  /** Completed units. Clamped against `total`, so a stale count cannot overflow the track. */
  value: number;
  total: number;
  /** The accessible name. A bar with no name is decoration to assistive tech. */
  label: string;
  /** Fill colour. Defaults to primary. */
  tone?: 'primary' | 'warning' | 'danger' | undefined;
  size?: 'sm' | 'md' | undefined;
  /** Alias of `tone="warning"` for older call sites; an explicit `tone` wins. */
  isOverdue?: boolean | undefined;
  className?: string | undefined;
}

const FULL_PERCENT = 100;

const TONE_FILL = {
  primary: 'bg-primary',
  warning: 'bg-warning',
  danger: 'bg-destructive',
} as const;

const SIZE_TRACK = { sm: 'h-1', md: 'h-2' } as const;

export function ProgressBar({
  value,
  total,
  label,
  tone,
  size = 'md',
  isOverdue = false,
  className,
}: ProgressBarProps) {
  const safeTotal = total > 0 ? total : 1;
  const done = Math.min(Math.max(value, 0), safeTotal);
  const fillTone = tone ?? (isOverdue ? 'warning' : 'primary');
  const percent = (done / safeTotal) * FULL_PERCENT;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className={cn('bg-sunken rounded-pill w-full overflow-hidden', SIZE_TRACK[size], className)}
    >
      {/*
        The width is the one genuinely dynamic length in the design system, so it
        is a style rather than a class: a Tailwind arbitrary value cannot hold a
        runtime number, and `lint-ui` rejects one anyway.
      */}
      <div
        style={{ width: `${String(percent)}%` }}
        className={cn('rounded-pill h-full transition-all', TONE_FILL[fillTone])}
      />
    </div>
  );
}
