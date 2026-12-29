import { useId } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/shared/ui/skeleton';

import {
  CHART_CSS_VAR,
  CHART_DOT_CLASS,
  usePrefersReducedMotion,
  type ChartTone,
} from './chart-tokens';

export interface ComboChartBucket {
  key: string;
  label: string;
  tooltipTitle?: string | undefined;
}

export interface ComboChartSeries {
  id: string;
  label: string;
  tone: ChartTone;
  kind?: 'area' | 'bar' | 'line' | undefined;
  axis?: 'left' | 'right' | undefined;
  dashed?: boolean | undefined;
  values: readonly number[];
  formatValue?: ((value: number) => string) | undefined;
}

export interface ComboTimeSeriesChartProps {
  ariaLabel: string;
  buckets: readonly ComboChartBucket[];
  series: readonly ComboChartSeries[];
  formatLeftAxis: (value: number) => string;
  formatRightAxis?: ((value: number) => string) | undefined;
  formatValue: (value: number) => string;
  isLoading?: boolean | undefined;
  heightClassName?: string | undefined;
  className?: string | undefined;
}

const DEFAULT_CHART_DIMENSION = { width: 640, height: 256 };

export function ComboTimeSeriesChart({
  ariaLabel,
  buckets,
  series,
  formatLeftAxis,
  formatRightAxis,
  formatValue,
  isLoading = false,
  heightClassName = 'h-52',
  className,
}: ComboTimeSeriesChartProps) {
  const chartUid = useId().replace(/:/g, '');
  const reducedMotion = usePrefersReducedMotion();

  if (isLoading) {
    return <Skeleton className={cn('w-full', heightClassName, className)} />;
  }

  const hasRightAxis = series.some((entry) => entry.axis === 'right');
  const seriesById = new Map(series.map((entry) => [entry.id, entry]));

  const rows = buckets.map((bucket, index) => {
    const record: Record<string, string | number> = {
      __key: bucket.key,
      __label: bucket.label,
      __tooltipTitle: bucket.tooltipTitle ?? bucket.label,
    };
    for (const entry of series) {
      record[entry.id] = entry.values[index] ?? 0;
    }
    return record;
  });

  const renderTooltip = ({ active, payload, label }: TooltipContentProps) => {
    if (!active || payload.length === 0) return null;
    const firstPayload: unknown = payload[0]?.payload;
    const resolvedTitle =
      typeof firstPayload === 'object' &&
      firstPayload !== null &&
      '__tooltipTitle' in firstPayload &&
      typeof firstPayload.__tooltipTitle === 'string'
        ? firstPayload.__tooltipTitle
        : String(label ?? '');

    return (
      <div className="bg-tooltip text-tooltip-foreground border-border rounded-control shadow-floating flex flex-col gap-1.5 border px-3 py-2">
        <p className="text-caption font-semibold">{resolvedTitle}</p>
        <div className="flex flex-col gap-1">
          {payload.map((item) => {
            const key = String(item.dataKey ?? item.name ?? '');
            const meta = seriesById.get(key);
            const numeric = typeof item.value === 'number' ? item.value : Number(item.value ?? 0);
            const formatter = meta?.formatValue ?? formatValue;
            return (
              <div key={key} className="text-caption flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'rounded-pill size-2 shrink-0',
                      CHART_DOT_CLASS[meta?.tone ?? 'chart-1'],
                    )}
                  />
                  <span>{meta?.label ?? item.name}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatter(numeric)}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <figure aria-label={ariaLabel} className={cn('flex flex-col gap-3', className)}>
      <div className={cn('w-full', heightClassName)} aria-hidden="true">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={1}
          minHeight={1}
          initialDimension={DEFAULT_CHART_DIMENSION}
        >
          <ComposedChart
            data={rows}
            margin={{ top: 8, right: hasRightAxis ? 8 : 4, left: 0, bottom: 0 }}
          >
            <defs>
              {series
                .filter((entry) => (entry.kind ?? 'area') === 'area')
                .map((entry) => (
                  <linearGradient
                    key={entry.id}
                    id={`grad-${chartUid}-${entry.id}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor={CHART_CSS_VAR[entry.tone]} stopOpacity={0.26} />
                    <stop offset="95%" stopColor={CHART_CSS_VAR[entry.tone]} stopOpacity={0.01} />
                  </linearGradient>
                ))}
            </defs>

            <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />

            <XAxis
              dataKey="__label"
              tickLine={false}
              axisLine={false}
              minTickGap={20}
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
            />

            <YAxis
              yAxisId="left"
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              width="auto"
              tickFormatter={(val: unknown) =>
                formatLeftAxis(typeof val === 'number' ? val : Number(val ?? 0))
              }
              tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
            />

            {hasRightAxis ? (
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                width={40}
                tickFormatter={(val: unknown) => {
                  const num = typeof val === 'number' ? val : Number(val ?? 0);
                  return formatRightAxis ? formatRightAxis(num) : formatValue(num);
                }}
                tick={{ fill: 'var(--color-muted-foreground)', fontSize: 11 }}
              />
            ) : null}

            <Tooltip
              content={renderTooltip}
              cursor={{ stroke: 'var(--color-border-strong)', strokeDasharray: '4 4' }}
            />

            {series.map((entry) => {
              const kind = entry.kind ?? 'area';
              const axisId = entry.axis ?? 'left';
              const strokeColor = CHART_CSS_VAR[entry.tone];

              if (kind === 'bar') {
                return (
                  <Bar
                    key={entry.id}
                    yAxisId={axisId}
                    dataKey={entry.id}
                    name={entry.label}
                    fill={strokeColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={!reducedMotion}
                  />
                );
              }

              if (kind === 'line') {
                return (
                  <Line
                    key={entry.id}
                    yAxisId={axisId}
                    type="monotone"
                    dataKey={entry.id}
                    name={entry.label}
                    stroke={strokeColor}
                    strokeWidth={2}
                    {...(entry.dashed === true ? { strokeDasharray: '5 4' } : {})}
                    dot={false}
                    activeDot={{
                      r: 4,
                      fill: strokeColor,
                      stroke: 'var(--color-card)',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={!reducedMotion}
                  />
                );
              }

              return (
                <Area
                  key={entry.id}
                  yAxisId={axisId}
                  type="monotone"
                  dataKey={entry.id}
                  name={entry.label}
                  stroke={strokeColor}
                  strokeWidth={2}
                  {...(entry.dashed === true ? { strokeDasharray: '5 4' } : {})}
                  fill={`url(#grad-${chartUid}-${entry.id})`}
                  activeDot={{
                    r: 4,
                    fill: strokeColor,
                    stroke: 'var(--color-card)',
                    strokeWidth: 2,
                  }}
                  isAnimationActive={!reducedMotion}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <ul className="text-caption text-muted-foreground flex flex-wrap gap-4" aria-hidden="true">
        {series.map((entry) => (
          <li key={entry.id} className="flex items-center gap-1.5">
            <span
              className={cn(
                'rounded-pill size-2.5 shrink-0',
                CHART_DOT_CLASS[entry.tone],
                entry.dashed === true && 'opacity-70',
              )}
            />
            <span>{entry.label}</span>
          </li>
        ))}
      </ul>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col" />
            {series.map((entry) => (
              <th key={entry.id} scope="col">
                {entry.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket, index) => (
            <tr key={bucket.key}>
              <th scope="row">{bucket.label}</th>
              {series.map((entry) => {
                const value = entry.values[index] ?? 0;
                const formatter = entry.formatValue ?? formatValue;
                return <td key={entry.id}>{formatter(value)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
