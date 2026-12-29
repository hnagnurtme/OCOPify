import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ VITE_DEMO_NOTICE: false }));
vi.mock('@/config/env', () => ({ env }));

import { DemoNotice } from '@/app/components/demo-notice';

describe('DemoNotice', () => {
  afterEach(() => {
    env.VITE_DEMO_NOTICE = false;
  });

  it('stays out of the page when the flag is off', () => {
    render(<DemoNotice />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('says the data is simulated when the flag is on', () => {
    env.VITE_DEMO_NOTICE = true;
    render(<DemoNotice />);
    expect(screen.getByRole('note')).toHaveTextContent('dữ liệu mô phỏng');
  });
});
