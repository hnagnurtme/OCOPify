import { ArrowUpRight } from 'lucide-react';

import { Card, Skeleton } from '@/shared/ui';

export interface KpiTileProps {
  label: string;
  /** Already formatted: the tile does not know money from a count. */
  value: string;
  hint: string;
  isLoading?: boolean | undefined;
}

/**
 * One tile of `KPI-Grid`, as Figma `200:13299` draws it: the label, the figure
 * at title size, then a short note in the brand tone behind a small arrow. No
 * icon chip — the drawing has none, and a coloured square in front of every
 * figure turns a row of numbers into a row of icons.
 *
 * Presentational on purpose: the money tiles and the order tiles are rendered
 * by different components — the money ones only exist behind a `CanAction`, so
 * the query that feeds them never runs for a STAFF session — and this is what
 * keeps the two halves of the grid looking like one row.
 */
export function KpiTile({ label, value, hint, isLoading = false }: KpiTileProps) {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <p className="text-muted-foreground text-label">{label}</p>
      {isLoading ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <p className="text-foreground text-title font-extrabold tabular-nums">{value}</p>
      )}
      <p className="text-primary text-caption flex items-center gap-1 normal-case">
        <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
        {hint}
      </p>
    </Card>
  );
}
