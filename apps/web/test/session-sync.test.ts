import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { broadcastLogout, broadcastRefreshed } from '@/entities/session/sync';

import { makeSessionContext, makeUser } from './fixtures/auth';

describe('Phase 1: Session Sync (S1-S3)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      status: 'anonymous',
      accessToken: null,
      user: null,
      sessionContext: null,
    });
  });

  it('S1: BroadcastChannel unavailable, broadcast functions do not throw', () => {
    const originalBC = globalThis.BroadcastChannel;
    // @ts-expect-error - intentionally undefine for test
    globalThis.BroadcastChannel = undefined;

    expect(() => {
      broadcastLogout();
    }).not.toThrow();
    expect(() => {
      broadcastRefreshed('token', makeUser(), makeSessionContext());
    }).not.toThrow();

    globalThis.BroadcastChannel = originalBC;
  });

  it('S2: broadcastLogout sends logout message via BroadcastChannel', () => {
    const postMessageMock = vi.fn();
    const closeMock = vi.fn();

    class MockBroadcastChannel {
      constructor(public name: string) {}
      postMessage = postMessageMock;
      close = closeMock;
      onmessage = null;
      onmessageerror = null;
      addEventListener = vi.fn();
      removeEventListener = vi.fn();
      dispatchEvent = vi.fn();
    }

    globalThis.BroadcastChannel = MockBroadcastChannel;

    broadcastLogout();

    expect(postMessageMock).toHaveBeenCalledWith({ type: 'logout' });
    expect(closeMock).toHaveBeenCalled();
  });

  it('S3: broadcastRefreshed sends refreshed message with accessToken, user and context', () => {
    const postMessageMock = vi.fn();
    const closeMock = vi.fn();

    class MockBroadcastChannel {
      constructor(public name: string) {}
      postMessage = postMessageMock;
      close = closeMock;
      onmessage = null;
      onmessageerror = null;
      addEventListener = vi.fn();
      removeEventListener = vi.fn();
      dispatchEvent = vi.fn();
    }

    globalThis.BroadcastChannel = MockBroadcastChannel;

    const mockUser = makeUser();
    const mockContext = makeSessionContext();
    const mockToken = 'new-token';

    broadcastRefreshed(mockToken, mockUser, mockContext);

    // `context` belongs in the message: a tab that hears `refreshed` without
    // it rebuilds its ability from a null context and loses vendor access in
    // that tab alone.
    expect(postMessageMock).toHaveBeenCalledWith({
      type: 'refreshed',
      accessToken: mockToken,
      user: mockUser,
      context: mockContext,
    });
    expect(closeMock).toHaveBeenCalled();
  });
});
