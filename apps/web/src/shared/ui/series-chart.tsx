import { cn } from '@/lib/utils';

import { Skeleton } from './skeleton';

const SERIES_FILL = {
  primary: 'bg-primary',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
} as const;

export type SeriesTone = keyof typeof SERIES_FILL;

export interface SeriesChartBucket {
  key: string;
  label: string;
}

export interface SeriesChartSeries {
  id: string;
  label: string;
  tone: SeriesTone;
  /** One value per bucket, same order. A short array reads as zero. */
  values: readonly number[];
}

export interface SeriesChartProps {
  ariaLabel: string;
  buckets: readonly SeriesChartBucket[];
  series: readonly SeriesChartSeries[];
  formatValue: (n: number) => string;
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

const MAX_VISIBLE_LABELS = 12;
const FULL_PERCENT = 100;

/**
 * Grouped columns drawn as plain elements, no charting library (DR-0042).
 * The bars are hidden from assistive tech; the `sr-only` table beside them
 * carries the same figures.
 */
export function SeriesChart({
  ariaLabel,
  buckets,
  series,
  formatValue,
  isLoading = false,
  className,
}: SeriesChartProps) {
  if (isLoading) {
    return <Skeleton className={cn('h-48 w-full', className)} />;
  }

  const valueAt = (entry: SeriesChartSeries, index: number): number => entry.values[index] ?? 0;
  const peak = series.reduce(
    (highest, entry) => Math.max(highest, ...entry.values.slice(0, buckets.length)),
    0,
  );
  const labelStep = Math.max(1, Math.ceil(buckets.length / MAX_VISIBLE_LABELS));

  return (
    <figure aria-label={ariaLabel} className={cn('flex flex-col gap-3', className)}>
      <div className="flex h-48 items-end gap-2" aria-hidden="true">
        {buckets.map((bucket, index) => (
          <div key={bucket.key} className="flex h-full flex-1 items-end justify-center gap-0.5">
            {series.map((entry) => {
              const value = valueAt(entry, index);
              return (
                <div
                  key={entry.id}
                  className={cn(
                    'rounded-t-inner max-w-4 flex-1 transition-all',
                    value === 0 ? 'bg-muted' : SERIES_FILL[entry.tone],
                  )}
                  style={{
                    height: `${String(peak === 0 ? 0 : (value / peak) * FULL_PERCENT)}%`,
                  }}
                  title={`${entry.label} · ${bucket.label} · ${formatValue(value)}`}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="text-muted-foreground text-caption flex gap-2" aria-hidden="true">
        {buckets.map((bucket, index) => (
          <span key={bucket.key} className="flex-1 truncate text-center">
            {index % labelStep === 0 ? bucket.label : ''}
          </span>
        ))}
      </div>

      <ul className="text-caption text-muted-foreground flex flex-wrap gap-4" aria-hidden="true">
        {series.map((entry) => (
          <li key={entry.id} className="flex items-center gap-1.5">
            <span className={cn('rounded-pill size-2', SERIES_FILL[entry.tone])} />
            {entry.label}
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
              {series.map((entry) => (
                <td key={entry.id}>{formatValue(valueAt(entry, index))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
