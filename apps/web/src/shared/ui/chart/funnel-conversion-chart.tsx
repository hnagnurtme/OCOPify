import { ArrowDownRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/shared/ui/badge';
import { Skeleton } from '@/shared/ui/skeleton';

import { CHART_DOT_CLASS, pickChartTone, type ChartTone } from './chart-tokens';

export interface FunnelStage {
  id: string;
  label: string;
  hint?: string | undefined;
  count: number;
  formattedCount: string;
  /** Conversion from stage 0 in basis points (10000 = 100%). */
  overallRateBps: number;
  /** Retention from immediately preceding stage in basis points. */
  stepRateBps?: number | undefined;
  tone?: ChartTone | undefined;
}

export interface FunnelConversionChartProps {
  ariaLabel: string;
  stages: readonly FunnelStage[];
  formatRate: (bps: number) => string;
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

export function FunnelConversionChart({
  ariaLabel,
  stages,
  formatRate,
  isLoading = false,
  className,
}: FunnelConversionChartProps) {
  if (isLoading) {
    return <Skeleton className={cn('h-56 w-full', className)} />;
  }

  const topCount = stages[0]?.count ?? 0;

  return (
    <figure aria-label={ariaLabel} className={cn('flex flex-col gap-2.5', className)}>
      <ol className="flex flex-col gap-2.5" aria-hidden="true">
        {stages.map((stage, index) => {
          const tone = stage.tone ?? pickChartTone(index);
          const widthPercent =
            topCount <= 0
              ? 0
              : Math.max(stage.count > 0 ? 8 : 0, Math.min(100, (stage.count / topCount) * 100));

          return (
            <li
              key={stage.id}
              className="border-border bg-muted/30 rounded-control flex flex-col gap-1.5 border px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-foreground text-label font-medium">{stage.label}</p>
                  {stage.hint !== undefined ? (
                    <p className="text-muted-foreground text-caption">{stage.hint}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2 tabular-nums">
                  {index > 0 && stage.stepRateBps !== undefined ? (
                    <Badge tone="neutral" size="sm" className="gap-0.5">
                      <ArrowDownRight className="size-3" aria-hidden="true" />
                      {formatRate(stage.stepRateBps)}
                    </Badge>
                  ) : null}
                  <span className="text-foreground text-heading font-semibold">
                    {stage.formattedCount}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="bg-muted rounded-pill h-2.5 flex-1 overflow-hidden">
                  <div
                    className={cn('rounded-pill h-full transition-all', CHART_DOT_CLASS[tone])}
                    style={{ width: `${String(widthPercent)}%` }}
                  />
                </div>
                <span className="text-muted-foreground text-caption w-12 shrink-0 text-right tabular-nums">
                  {formatRate(stage.overallRateBps)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Bước</th>
            <th scope="col">Số lượng</th>
            <th scope="col">Tỷ lệ tích luỹ</th>
          </tr>
        </thead>
        <tbody>
          {stages.map((stage) => (
            <tr key={stage.id}>
              <th scope="row">{stage.label}</th>
              <td>{stage.formattedCount}</td>
              <td>{formatRate(stage.overallRateBps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
