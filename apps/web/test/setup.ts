import '@testing-library/jest-dom/vitest';

import { afterEach, vi } from 'vitest';

import '@/lib/i18n';

import { useAuthStore } from '@/entities/session/store';
import { resetHttpClientForTests } from '@/lib/http/client';

class ResizeObserverStub {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element): void {
    const rect = {
      x: 0,
      y: 0,
      width: 640,
      height: 240,
      top: 0,
      right: 640,
      bottom: 240,
      left: 0,
      toJSON: () => ({}),
    };
    this.callback(
      [
        {
          target,
          contentRect: rect,
          borderBoxSize: [{ inlineSize: 640, blockSize: 240 }],
          contentBoxSize: [{ inlineSize: 640, blockSize: 240 }],
          devicePixelContentBoxSize: [{ inlineSize: 640, blockSize: 240 }],
        },
      ],
      this,
    );
  }
  unobserve(): void {
    // No-op.
  }
  disconnect(): void {
    // No-op.
  }
}

function ensureBrowserStubs(): void {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = ResizeObserverStub;
  }
}

ensureBrowserStubs();

// Stub fetch to fail by default — tests must explicitly mock endpoints
const defaultFetchStub = vi.fn((url: string) => {
  if (url.includes('/api/v1/auth/refresh')) {
    return Promise.resolve(
      new Response(JSON.stringify({ status: 401, title: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    );
  }
  throw new Error(`Unmocked fetch call to ${url}. Mock this endpoint in your test.`);
});

vi.stubGlobal('fetch', defaultFetchStub);

// Clean up after each test
afterEach(() => {
  // Reset auth store to initial state
  const { getState, setState } = useAuthStore;
  const initialState = getState();
  setState({
    ...initialState,
    status: 'initializing',
    accessToken: null,
    user: null,
  });

  // Reset HTTP client (includes refresh state)
  resetHttpClientForTests();

  // Clear all mocks
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();

  // Re-stub fetch and observer for next test
  vi.stubGlobal('fetch', defaultFetchStub);
  ensureBrowserStubs();

  // Clear cookies (jsdom doesn't have document.cookie fully functional, but we prepare for it)
  if (typeof document !== 'undefined' && document.cookie) {
    document.cookie.split(';').forEach((c) => {
      document.cookie = c
        .replace(/^ +/, '')
        .replace(/=.*/, '=;expires=' + new Date().toUTCString() + ';path=/');
    });
  }
});
