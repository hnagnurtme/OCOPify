import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Card, Skeleton } from '@/shared/ui';

export interface KpiTileProps {
  icon: LucideIcon;
  /** Token classes for the icon chip; the caller picks, the tile never decides. */
  tone: string;
  label: string;
  /** Already formatted: the tile does not know money from a count. */
  value: string;
  hint: string;
  isLoading?: boolean | undefined;
}

/**
 * One tile of `KPI-Grid`.
 *
 * Presentational on purpose: the money tiles and the order tiles are rendered
 * by different components — the money ones only exist behind a `CanAction`, so
 * the query that feeds them never runs for a STAFF session — and this is what
 * keeps the two halves of the grid looking like one row.
 */
export function KpiTile({ icon: Icon, tone, label, value, hint, isLoading = false }: KpiTileProps) {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <span
          className={cn('rounded-inner flex size-10 shrink-0 items-center justify-center', tone)}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-muted-foreground text-caption uppercase">{label}</p>
          {isLoading ? (
            <Skeleton className="mt-1 h-6 w-24" />
          ) : (
            <p className="text-foreground text-heading font-bold tabular-nums">{value}</p>
          )}
          <p className="text-muted-foreground text-label mt-1">{hint}</p>
        </div>
      </div>
    </Card>
  );
}
