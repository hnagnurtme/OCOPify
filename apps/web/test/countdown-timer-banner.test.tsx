import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CountdownTimerBanner } from '@/features/checkout';

describe('CountdownTimerBanner (Figma 497:25912)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('renders active countdown banner when expiresAt is in the future (>5 mins)', () => {
    // 10 minutes in future
    const tenMinutesFromNow = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    render(
      <MemoryRouter>
        <CountdownTimerBanner expiresAt={tenMinutesFromNow} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('countdown-active-banner')).toBeInTheDocument();
    expect(screen.getByText('Hàng đang được giữ riêng cho bạn')).toBeInTheDocument();
    expect(screen.getByTestId('countdown-timer-value')).toHaveTextContent('10:00');
    expect(screen.queryByTestId('countdown-urgent-warning')).not.toBeInTheDocument();
  });

  it('displays urgent warning box when remaining time <= 5 minutes', () => {
    // 4 minutes in future
    const fourMinutesFromNow = new Date(Date.now() + 4 * 60 * 1000).toISOString();

    render(
      <MemoryRouter>
        <CountdownTimerBanner expiresAt={fourMinutesFromNow} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('countdown-active-banner')).toBeInTheDocument();
    expect(screen.getByTestId('countdown-urgent-warning')).toBeInTheDocument();
    expect(screen.getByText(/Sắp hết thời gian giữ hàng!/i)).toBeInTheDocument();
    expect(screen.getByTestId('countdown-timer-value')).toHaveTextContent('04:00');
  });

  it('renders expired banner and triggers onExpired callback when time runs out', () => {
    const onExpiredMock = vi.fn();
    // 2 seconds in future
    const twoSecondsFromNow = new Date(Date.now() + 2 * 1000).toISOString();

    render(
      <MemoryRouter>
        <CountdownTimerBanner expiresAt={twoSecondsFromNow} onExpired={onExpiredMock} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('countdown-timer-value')).toHaveTextContent('00:02');

    // Advance timers by 3 seconds
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onExpiredMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('countdown-expired-banner')).toBeInTheDocument();
    expect(screen.getByText('Đã hết thời gian giữ sản phẩm!')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Đặt lại giỏ hàng/i })).toHaveAttribute(
      'href',
      '/cart',
    );
  });

  it('immediately shows expired state when expiresAt is already in the past', () => {
    const inPast = new Date(Date.now() - 60 * 1000).toISOString();

    render(
      <MemoryRouter>
        <CountdownTimerBanner expiresAt={inPast} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('countdown-expired-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('countdown-active-banner')).not.toBeInTheDocument();
  });
});
