import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

import { Badge, Card, Skeleton, SparklineChart, type BadgeTone } from '@/shared/ui';

export interface KpiTileDelta {
  label: string;
  tone: BadgeTone;
  direction?: 'up' | 'down' | undefined;
}

export interface KpiTileProps {
  label: string;
  value: string;
  hint: string;
  delta?: KpiTileDelta | undefined;
  sparklineValues?: readonly number[] | undefined;
  isLoading?: boolean | undefined;
}

export function KpiTile({
  label,
  value,
  hint,
  delta,
  sparklineValues,
  isLoading = false,
}: KpiTileProps) {
  const DeltaIcon = delta?.direction === 'down' ? ArrowDownRight : ArrowUpRight;

  return (
    <Card className="flex flex-col justify-between gap-2 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground text-label line-clamp-1">{label}</p>
        {delta && !isLoading ? (
          <Badge tone={delta.tone} size="sm" className="gap-0.5">
            {delta.direction !== undefined ? (
              <DeltaIcon className="size-3" aria-hidden="true" />
            ) : null}
            {delta.label}
          </Badge>
        ) : null}
      </div>

      {isLoading ? (
        <Skeleton className="h-7 w-24" />
      ) : (
        <div className="flex items-end justify-between gap-2">
          <p className="text-foreground text-title font-extrabold tabular-nums leading-tight">
            {value}
          </p>
          {sparklineValues && sparklineValues.length >= 2 ? (
            <SparklineChart values={sparklineValues} tone="chart-1" className="h-7 w-20 shrink-0" />
          ) : null}
        </div>
      )}

      <p className="text-primary text-caption flex items-center gap-1 truncate normal-case">
        <ArrowUpRight className="size-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{hint}</span>
      </p>
    </Card>
  );
}
