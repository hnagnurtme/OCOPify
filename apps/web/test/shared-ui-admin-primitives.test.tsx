import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Alert, CheckboxGroup, ProgressBar, SeriesChart, StatTile } from '@/shared/ui';

describe('StatTile', () => {
  it('shows label, value, delta and children', () => {
    render(
      <StatTile
        label="Doanh thu"
        value="1.200.000 ₫"
        delta={{ label: '+12%', tone: 'success', direction: 'up' }}
        icon={Star}
      >
        <span>extra</span>
      </StatTile>,
    );
    expect(screen.getByText('Doanh thu')).toBeInTheDocument();
    expect(screen.getByText('1.200.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('+12%')).toBeInTheDocument();
    expect(screen.getByText('extra')).toBeInTheDocument();
  });

  it('hides the value while loading', () => {
    render(<StatTile label="Đơn" value="42" isLoading />);
    expect(screen.queryByText('42')).not.toBeInTheDocument();
  });
});

describe('SeriesChart', () => {
  it('exposes the numbers in an sr-only table', () => {
    render(
      <SeriesChart
        ariaLabel="Biến động đơn hàng"
        buckets={[
          { key: 'a', label: 'T2' },
          { key: 'b', label: 'T3' },
        ]}
        series={[
          { id: 'ok', label: 'Thành công', tone: 'primary', values: [3, 5] },
          { id: 'bad', label: 'Hủy', tone: 'danger', values: [1] },
        ]}
        formatValue={(n) => `${String(n)} đơn`}
      />,
    );
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Hủy' })).toBeInTheDocument();
    expect(within(table).getByText('5 đơn')).toBeInTheDocument();
    expect(within(table).getAllByText('0 đơn')).toHaveLength(1);
  });

  it('renders no table while loading', () => {
    render(<SeriesChart ariaLabel="x" buckets={[]} series={[]} formatValue={String} isLoading />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('CheckboxGroup', () => {
  function Harness({ onChange }: { onChange?: (v: string[]) => void }) {
    const [value, setValue] = useState<string[]>([]);
    return (
      <CheckboxGroup
        legend="Lý do"
        options={[
          { value: 'a', label: 'Một' },
          { value: 'b', label: 'Hai' },
        ]}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
    );
  }

  it('toggles several options', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Lý do' })).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Một'));
    await userEvent.click(screen.getByLabelText('Hai'));
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b']);
    await userEvent.click(screen.getByLabelText('Một'));
    expect(onChange).toHaveBeenLastCalledWith(['b']);
  });

  it('shows the error', () => {
    render(
      <CheckboxGroup
        legend="L"
        options={[]}
        value={[]}
        onChange={vi.fn()}
        error="Chọn ít nhất một"
      />,
    );
    expect(screen.getByText('Chọn ít nhất một')).toBeInTheDocument();
  });
});

describe('Alert', () => {
  it('renders title and action', () => {
    render(
      <Alert tone="warning" title="Cảnh báo" action={<button type="button">Xem</button>}>
        Nội dung
      </Alert>,
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Cảnh báo')).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Xem' })).toBeInTheDocument();
  });
});

describe('ProgressBar', () => {
  it('maps tone and keeps isOverdue as a warning alias', () => {
    const { rerender } = render(<ProgressBar value={1} total={2} label="p" tone="danger" />);
    expect(screen.getByRole('progressbar').firstElementChild).toHaveClass('bg-destructive');
    rerender(<ProgressBar value={1} total={2} label="p" isOverdue />);
    expect(screen.getByRole('progressbar').firstElementChild).toHaveClass('bg-warning');
    rerender(<ProgressBar value={1} total={2} label="p" size="sm" />);
    expect(screen.getByRole('progressbar')).toHaveClass('h-1');
  });
});
