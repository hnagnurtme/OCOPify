import { Pie, PieChart, ResponsiveContainer, Tooltip, type TooltipContentProps } from 'recharts';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  CHART_CSS_VAR,
  CHART_DOT_CLASS,
  pickChartTone,
  usePrefersReducedMotion,
  type ChartTone,
} from './chart-tokens';

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  shareBps: number;
  tone?: ChartTone | undefined;
  sublabel?: string | undefined;
}

export interface DonutBreakdownChartProps {
  ariaLabel: string;
  slices: readonly DonutSlice[];
  centerLabel?: string | undefined;
  centerValue?: string | undefined;
  formatValue: (value: number) => string;
  formatShare: (shareBps: number) => string;
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

const DONUT_DIMENSION = { width: 220, height: 220 };

const MAX_HEADING_CENTER_CHARS = 8;

export function DonutBreakdownChart({
  ariaLabel,
  slices,
  centerLabel,
  centerValue,
  formatValue,
  formatShare,
  isLoading = false,
  className,
}: DonutBreakdownChartProps) {
  const reducedMotion = usePrefersReducedMotion();

  if (isLoading) {
    return <Skeleton className={cn('h-44 w-full', className)} />;
  }

  const resolvedSlices = slices.map((slice, index) => {
    const resolvedTone = slice.tone ?? pickChartTone(index);
    return {
      ...slice,
      resolvedTone,
      fill: CHART_CSS_VAR[resolvedTone],
    };
  });
  const byId = new Map(resolvedSlices.map((slice) => [slice.id, slice]));

  const renderTooltip = ({ active, payload }: TooltipContentProps) => {
    if (!active || payload.length === 0) return null;
    const rawPayload: unknown = payload[0]?.payload;
    const id =
      typeof rawPayload === 'object' &&
      rawPayload !== null &&
      'id' in rawPayload &&
      typeof rawPayload.id === 'string'
        ? rawPayload.id
        : '';
    const slice = byId.get(id);
    if (slice === undefined) return null;

    return (
      <div className="bg-tooltip text-tooltip-foreground border-border rounded-control shadow-floating flex flex-col gap-1 border px-3 py-2">
        <p className="text-caption font-semibold">{slice.label}</p>
        <p className="text-caption tabular-nums">
          {formatValue(slice.value)} · {formatShare(slice.shareBps)}
        </p>
      </div>
    );
  };

  return (
    <figure
      aria-label={ariaLabel}
      className={cn('grid items-center gap-3 sm:grid-cols-12', className)}
    >
      <div className="relative mx-auto size-40 sm:col-span-5" aria-hidden="true">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
          initialDimension={DONUT_DIMENSION}
        >
          <PieChart>
            <Pie
              data={resolvedSlices}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={resolvedSlices.length > 1 ? 2 : 0}
              stroke="var(--color-card)"
              strokeWidth={2}
              isAnimationActive={!reducedMotion}
            />
            <Tooltip content={renderTooltip} />
          </PieChart>
        </ResponsiveContainer>

        {centerValue !== undefined ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            {centerLabel !== undefined ? (
              <span className="text-muted-foreground text-caption truncate">{centerLabel}</span>
            ) : null}
            <span
              className={cn(
                'text-foreground font-semibold tabular-nums',
                // A full đồng amount does not fit the hole at heading size.
                centerValue.length > MAX_HEADING_CENTER_CHARS ? 'text-caption' : 'text-heading',
              )}
            >
              {centerValue}
            </span>
          </div>
        ) : null}
      </div>

      <ul className="flex flex-col gap-1.5 sm:col-span-7" aria-hidden="true">
        {resolvedSlices.map((slice) => (
          <li
            key={slice.id}
            className="border-border bg-muted/40 rounded-control flex items-center justify-between gap-2.5 border px-2.5 py-1.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  'rounded-pill size-2.5 shrink-0',
                  CHART_DOT_CLASS[slice.resolvedTone],
                )}
              />
              <div className="min-w-0">
                <p className="text-foreground text-label truncate font-medium">{slice.label}</p>
                {slice.sublabel !== undefined ? (
                  <p className="text-muted-foreground text-caption truncate">{slice.sublabel}</p>
                ) : null}
              </div>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="text-foreground text-label font-semibold">{formatValue(slice.value)}</p>
              <p className="text-muted-foreground text-caption">{formatShare(slice.shareBps)}</p>
            </div>
          </li>
        ))}
      </ul>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Danh mục</th>
            <th scope="col">Giá trị</th>
            <th scope="col">Tỷ trọng</th>
          </tr>
        </thead>
        <tbody>
          {resolvedSlices.map((slice) => (
            <tr key={slice.id}>
              <th scope="row">{slice.label}</th>
              <td>{formatValue(slice.value)}</td>
              <td>{formatShare(slice.shareBps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
