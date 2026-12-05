import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';
import { TEXT_LINK } from '@/shared/ui/link';
import { Skeleton } from '@/shared/ui/skeleton';

import { CHART_DOT_CLASS, pickChartTone, type ChartTone } from './chart-tokens';

export interface RankChartItem {
  id: string;
  label: string;
  href?: string | undefined;
  subtitle?: string | undefined;
  value: number;
  formattedValue: string;
  secondaryText?: string | undefined;
  tone?: ChartTone | undefined;
  adornment?: ReactNode;
  trailingBadge?: ReactNode;
}

export interface HorizontalRankChartProps {
  ariaLabel: string;
  items: readonly RankChartItem[];
  isLoading?: boolean | undefined;
  showRankIndex?: boolean | undefined;
  className?: string | undefined;
}

const FULL_PERCENT = 100;

export function HorizontalRankChart({
  ariaLabel,
  items,
  isLoading = false,
  showRankIndex = true,
  className,
}: HorizontalRankChartProps) {
  if (isLoading) {
    return (
      <div className={cn('flex flex-col gap-3', className)}>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  const peak = items.reduce((highest, item) => Math.max(highest, item.value), 0);

  return (
    <figure aria-label={ariaLabel} className={cn('flex flex-col gap-3', className)}>
      <ol className="flex flex-col gap-3" aria-hidden="true">
        {items.map((item, index) => {
          const tone = item.tone ?? pickChartTone(index);
          const ratio = peak === 0 ? 0 : Math.min(FULL_PERCENT, (item.value / peak) * FULL_PERCENT);

          return (
            <li key={item.id} className="flex flex-col gap-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {showRankIndex ? (
                    <span
                      className={cn(
                        'rounded-inner text-caption flex size-6 shrink-0 items-center justify-center font-semibold tabular-nums',
                        index === 0
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {index + 1}
                    </span>
                  ) : null}

                  {item.adornment}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.href !== undefined ? (
                        <Link
                          to={item.href}
                          className={cn(TEXT_LINK, 'text-label truncate font-medium')}
                        >
                          {item.label}
                        </Link>
                      ) : (
                        <span className="text-foreground text-label truncate font-medium">
                          {item.label}
                        </span>
                      )}
                      {item.trailingBadge}
                    </div>
                    {item.subtitle !== undefined ? (
                      <p className="text-muted-foreground text-caption truncate">{item.subtitle}</p>
                    ) : null}
                  </div>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-foreground text-label font-semibold">{item.formattedValue}</p>
                  {item.secondaryText !== undefined ? (
                    <p className="text-muted-foreground text-caption">{item.secondaryText}</p>
                  ) : null}
                </div>
              </div>

              <div className="bg-muted rounded-pill h-2 w-full overflow-hidden">
                <div
                  className={cn('rounded-pill h-full transition-all', CHART_DOT_CLASS[tone])}
                  style={{ width: `${String(ratio)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ol>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Hạng</th>
            <th scope="col">Mục</th>
            <th scope="col">Giá trị</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id}>
              <td>{index + 1}</td>
              <th scope="row">{item.label}</th>
              <td>
                {item.formattedValue}
                {item.secondaryText !== undefined ? ` (${item.secondaryText})` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
