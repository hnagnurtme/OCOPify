/**
 * Utilities for chat sound notifications using Web Audio API.
 * Synthesizes a pleasant two-tone chime without external audio assets.
 */

const CHAT_SOUND_STORAGE_KEY = 'ocopify_chat_sound_enabled';

export function isChatSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = localStorage.getItem(CHAT_SOUND_STORAGE_KEY);
  return stored === null ? true : stored === 'true';
}

export function setChatSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CHAT_SOUND_STORAGE_KEY, String(enabled));
}

/**
 * Synthesizes a subtle, pleasant notification chime:
 * 587.33 Hz (D5) -> 880 Hz (A5)
 */
export function playMessageNotificationSound(): void {
  if (typeof window === 'undefined') return;
  if (!isChatSoundEnabled()) return;

  try {
    const ctx = new window.AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.type = 'sine';
    const now = ctx.currentTime;

    // First note D5, quickly gliding to A5
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    // Smooth envelope with fast attack and gentle fade-out
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.start(now);
    osc.stop(now + 0.32);

    // Clean up audio context
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 400);
  } catch {
    // Audio context may be restricted by autoplay policy until user gesture; fail silently
  }
}
