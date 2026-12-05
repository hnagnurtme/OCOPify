import { useId } from 'react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';

import { cn } from '@/lib/utils';

import { CHART_CSS_VAR, usePrefersReducedMotion, type ChartTone } from './chart-tokens';

export interface SparklineChartProps {
  values: readonly number[];
  tone?: ChartTone | undefined;
  className?: string | undefined;
}

const SPARKLINE_DIMENSION = { width: 160, height: 36 };

export function SparklineChart({ values, tone = 'primary', className }: SparklineChartProps) {
  const uid = useId().replace(/:/g, '');
  const reducedMotion = usePrefersReducedMotion();

  if (values.length < 2) return null;

  const data = values.map((value, index) => ({ index, value }));
  const color = CHART_CSS_VAR[tone];

  return (
    <div className={cn('h-9 w-full', className)} aria-hidden="true">
      <ResponsiveContainer
        width="100%"
        height="100%"
        minWidth={1}
        minHeight={1}
        initialDimension={SPARKLINE_DIMENSION}
      >
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.28} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#spark-${uid})`}
            dot={false}
            isAnimationActive={!reducedMotion}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
