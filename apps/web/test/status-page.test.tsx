import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/app';

describe('status page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a loading state while the health request is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent('Checking API status');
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

    render(<App />);

    expect(await screen.findByText('API is healthy')).toBeInTheDocument();
  });

  it('shows an error state when the API cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    render(<App />);

    expect(await screen.findByText('API is unavailable')).toBeInTheDocument();
  });
});
