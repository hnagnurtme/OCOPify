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
  tone: BadgeTone;
  direction?: 'up' | 'down' | undefined;
}

export interface StatTileProps {
  label: string;
  value: string;
  hint?: ReactNode;
  delta?: StatTileDelta | undefined;
  icon?: LucideIcon | undefined;
  iconTone?: BadgeTone | undefined;
  /** Compact inline slot rendered to the right of the headline figure (e.g. a Sparkline). */
  trailing?: ReactNode;
  density?: 'default' | 'compact' | undefined;
  isLoading?: boolean | undefined;
  children?: ReactNode;
  className?: string | undefined;
}

export function StatTile({
  label,
  value,
  hint,
  delta,
  icon: Icon,
  iconTone = 'primary',
  trailing,
  density = 'default',
  isLoading = false,
  children,
  className,
}: StatTileProps) {
  const DeltaIcon = delta?.direction === 'down' ? ArrowDownRight : ArrowUpRight;
  const isCompact = density === 'compact';

  return (
    <Card
      className={cn(
        'flex flex-col justify-between',
        isCompact ? 'gap-2 p-3.5' : 'gap-3',
        className,
      )}
      aria-busy={isLoading || undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground text-label line-clamp-1">{label}</p>
        {Icon ? (
          <span
            className={cn(
              'rounded-inner flex shrink-0 items-center justify-center',
              isCompact ? 'size-7' : 'size-8',
              ICON_TONE_STYLES[iconTone],
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <Skeleton className="h-7 w-24" />
      ) : (
        <div className="flex items-end justify-between gap-2">
          <p className="text-title text-foreground tabular-nums leading-tight">{value}</p>
          {trailing}
        </div>
      )}

      {delta && !isLoading ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={delta.tone} size="sm" className="gap-0.5">
            {delta.direction ? <DeltaIcon className="size-3" aria-hidden="true" /> : null}
            {delta.label}
          </Badge>
          {hint ? (
            <span className="text-muted-foreground text-caption truncate">{hint}</span>
          ) : null}
        </div>
      ) : hint && !isLoading ? (
        <p className="text-muted-foreground text-caption truncate">{hint}</p>
      ) : null}

      {children}
    </Card>
  );
}
