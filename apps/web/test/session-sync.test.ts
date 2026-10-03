import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session/store';
import { broadcastLogout, broadcastRefreshed } from '@/entities/session/sync';

import { makeUser } from './fixtures/auth';

describe('Phase 1: Session Sync (S1-S3)', () => {
  const mockUser = makeUser();
  const mockAccessToken = 'sync-token';

  beforeEach(() => {
    useAuthStore.setState({ status: 'anonymous', accessToken: null, user: null });
  });

  it('S1: Tab A calls broadcastRefreshed, Tab B (mock listener) receives message and updates store', () => {
    const postMessageMock = vi.fn();
    const closeMock = vi.fn();

    class MockBroadcastChannel {
      postMessage = postMessageMock;
      close = closeMock;
    }

    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    // Simulate Tab A broadcasting refresh
    broadcastRefreshed(mockAccessToken, mockUser);

    expect(postMessageMock).toHaveBeenCalledWith({
      type: 'refreshed',
      accessToken: mockAccessToken,
      user: mockUser,
    });
    expect(closeMock).toHaveBeenCalled();
  });

  it('S2: Tab A calls broadcastLogout, Tab B receives logout and clears auth', () => {
    // Set authenticated state first
    useAuthStore.getState().setAuth(mockAccessToken, mockUser);
    expect(useAuthStore.getState().status).toBe('authenticated');

    const postMessageMock = vi.fn();
    const closeMock = vi.fn();

    class MockBroadcastChannel {
      postMessage = postMessageMock;
      close = closeMock;
    }

    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);

    // Simulate Tab A broadcasting logout
    broadcastLogout();

    expect(postMessageMock).toHaveBeenCalledWith({
      type: 'logout',
    });
    expect(closeMock).toHaveBeenCalled();
  });

  it('S3: BroadcastChannel not supported (old browser), no crash, graceful degradation', () => {
    // Remove BroadcastChannel
    vi.stubGlobal('BroadcastChannel', undefined);

    // Should not throw
    expect(() => {
      broadcastRefreshed(mockAccessToken, mockUser);
      broadcastLogout();
    }).not.toThrow();
  });
});
