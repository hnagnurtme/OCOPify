import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/app';

function renderStatusPage(): void {
  window.history.pushState({}, '', '/status');
  render(<App />);
}

describe('status page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState({}, '', '/');
  });

  it('shows a loading state while the health request is pending', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    renderStatusPage();

    expect(await screen.findByRole('status')).toHaveTextContent('Checking API status');
  });

  it('shows a healthy API state', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ data: { service: 'api', status: 'ok' } })),
        ),
    );

    renderStatusPage();

    expect(await screen.findByText('API is healthy')).toBeInTheDocument();
  });

  it('shows an error state when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    renderStatusPage();

    expect(await screen.findByText('API is unavailable')).toBeInTheDocument();
  });
});
