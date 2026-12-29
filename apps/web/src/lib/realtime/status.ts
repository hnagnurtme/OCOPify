import { create } from 'zustand';

/** How often a polled query still asks while the stream is delivering changes. */
export const LIVE_POLL_INTERVAL_MS = 60_000;

export const useRealtimeStatusStore = create<{ isLive: boolean }>(() => ({ isLive: false }));

/** `fallbackMs` while the stream is down, a slow safety net while it is live. */
export function useLiveAwareInterval(fallbackMs: number): number {
  const isLive = useRealtimeStatusStore((s) => s.isLive);
  return isLive ? LIVE_POLL_INTERVAL_MS : fallbackMs;
}
