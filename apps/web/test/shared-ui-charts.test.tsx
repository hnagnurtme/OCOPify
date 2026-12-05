import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import {
  ComboTimeSeriesChart,
  DonutBreakdownChart,
  FunnelConversionChart,
  HorizontalRankChart,
  RatingDistributionChart,
  SparklineChart,
} from '@/shared/ui';

afterEach(() => {
  cleanup();
});

describe('shared/ui/chart enterprise primitives', () => {
  it('renders ComboTimeSeriesChart with dual axes and accessible sr-only table', () => {
    render(
      <ComboTimeSeriesChart
        ariaLabel="Biến động doanh thu và đơn hàng"
        buckets={[
          { key: '2026-12-01', label: '01/12' },
          { key: '2026-12-02', label: '02/12' },
        ]}
        series={[
          {
            id: 'revenue',
            label: 'Doanh thu thuần',
            tone: 'chart-1',
            kind: 'area',
            axis: 'left',
            values: [1_200_000, 1_850_000],
          },
          {
            id: 'orders',
            label: 'Đơn hoàn tất',
            tone: 'chart-2',
            kind: 'line',
            axis: 'right',
            values: [8, 14],
            formatValue: (n) => `${String(n)} đơn`,
          },
        ]}
        formatLeftAxis={(n) => `${String(n)} ₫`}
        formatRightAxis={(n) => String(n)}
        formatValue={(n) => `${String(n)} ₫`}
      />,
    );

    const figure = screen.getByRole('figure', { name: 'Biến động doanh thu và đơn hàng' });
    const table = within(figure).getByRole('table');
    expect(within(table).getByText('1850000 ₫')).toBeInTheDocument();
    expect(within(table).getByText('14 đơn')).toBeInTheDocument();
  });

  it('renders DonutBreakdownChart with center summary and accessible slices', () => {
    render(
      <DonutBreakdownChart
        ariaLabel="Tỷ trọng ngành hàng"
        centerLabel="Tổng sản lượng"
        centerValue="120"
        slices={[
          { id: 'tea', label: 'Trà & Đồ uống', value: 72, shareBps: 6000 },
          { id: 'nuts', label: 'Hạt dinh dưỡng', value: 48, shareBps: 4000 },
        ]}
        formatValue={(v) => `${String(v)} SP`}
        formatShare={(bps) => `${(bps / 100).toFixed(1)}%`}
      />,
    );

    const figure = screen.getByRole('figure', { name: 'Tỷ trọng ngành hàng' });
    const table = within(figure).getByRole('table');
    expect(within(table).getByText('Trà & Đồ uống')).toBeInTheDocument();
    expect(within(table).getByText('60.0%')).toBeInTheDocument();
  });

  it('renders HorizontalRankChart, FunnelConversionChart, RatingDistributionChart, and SparklineChart', () => {
    render(
      <MemoryRouter>
        <div>
          <HorizontalRankChart
            ariaLabel="Top 5 sản phẩm bán chạy"
            items={[
              {
                id: 'p1',
                label: 'Trà Tân Cương Hộp Quà',
                href: '/vendor/products/p1',
                subtitle: 'Hộp 500g',
                value: 45,
                formattedValue: '45 SP',
                secondaryText: 'Tồn kho: 12',
              },
            ]}
          />
          <FunnelConversionChart
            ariaLabel="Phễu đơn hàng"
            stages={[
              {
                id: 'placed',
                label: 'Đơn phát sinh',
                count: 100,
                formattedCount: '100',
                overallRateBps: 10000,
              },
              {
                id: 'completed',
                label: 'Hoàn tất',
                count: 84,
                formattedCount: '84',
                overallRateBps: 8400,
                stepRateBps: 8400,
              },
            ]}
            formatRate={(bps) => `${(bps / 100).toFixed(0)}%`}
          />
          <RatingDistributionChart
            ariaLabel="Phân bổ đánh giá"
            averageRating="4.9"
            totalReviewsText="128 đánh giá"
            replyRateText="Phản hồi 95%"
            buckets={[
              { stars: 5, count: 110, shareBps: 8594 },
              { stars: 4, count: 18, shareBps: 1406 },
            ]}
            formatCount={(n) => String(n)}
            formatShare={(bps) => `${(bps / 100).toFixed(0)}%`}
          />
          <SparklineChart values={[10, 18, 15, 29]} tone="chart-1" />
        </div>
      </MemoryRouter>,
    );

    expect(screen.getByRole('figure', { name: 'Top 5 sản phẩm bán chạy' })).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: 'Phễu đơn hàng' })).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: 'Phân bổ đánh giá' })).toBeInTheDocument();
  });
});
