import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Badge, type BadgeTone } from './badge';
import { Card } from './card';
import { Skeleton } from './skeleton';

const ICON_TONE_STYLES = {
  neutral: 'bg-muted text-muted-foreground',
  primary: 'bg-primary-light text-primary',
  success: 'bg-success-light text-success',
  warning: 'bg-warning-light text-warning',
  danger: 'bg-destructive-light text-destructive',
  info: 'bg-info-light text-info',
} as const satisfies Record<BadgeTone, string>;

export interface StatTileDelta {
  label: string;
  /** What the change means (good or bad), independent of which way the number moved. */
  tone: BadgeTone;
  direction?: 'up' | 'down' | undefined;
}

export interface StatTileProps {
  label: string;
  /** Already formatted: the tile never decides currency or grouping. */
  value: string;
  hint?: ReactNode;
  delta?: StatTileDelta | undefined;
  icon?: LucideIcon | undefined;
  iconTone?: BadgeTone | undefined;
  isLoading?: boolean | undefined;
  /** Extra content under the number, e.g. a `ProgressBar`. */
  children?: ReactNode;
  className?: string | undefined;
}

/**
 * One headline figure: label, number, optional change chip and hint.
 * Direction and tone are separate props because a fall in cancellations is
 * `down` yet good.
 */
export function StatTile({
  label,
  value,
  hint,
  delta,
  icon: Icon,
  iconTone = 'primary',
  isLoading = false,
  children,
  className,
}: StatTileProps) {
  const DeltaIcon = delta?.direction === 'down' ? ArrowDownRight : ArrowUpRight;

  return (
    <Card className={cn('flex flex-col gap-3', className)} aria-busy={isLoading || undefined}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-label">{label}</p>
        {Icon ? (
          <span
            className={cn(
              'rounded-inner flex size-8 shrink-0 items-center justify-center',
              ICON_TONE_STYLES[iconTone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <p className="text-title text-foreground tabular-nums">{value}</p>
      )}

      {delta && !isLoading ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={delta.tone} className="gap-1">
            {delta.direction ? <DeltaIcon className="size-3" aria-hidden="true" /> : null}
            {delta.label}
          </Badge>
          {hint ? <span className="text-muted-foreground text-caption">{hint}</span> : null}
        </div>
      ) : hint && !isLoading ? (
        <p className="text-muted-foreground text-caption">{hint}</p>
      ) : null}

      {children}
    </Card>
  );
}
