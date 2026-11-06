const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/**
 * "10 phút trước" for the activity feed (Figma `224:11157`). Past instants only;
 * a timestamp slightly in the future (clock skew) reads as "now".
 */
export function formatTimeAgo(iso: string, language: string, now: Date = new Date()): string {
  const elapsed = Math.max(0, now.getTime() - new Date(iso).getTime());
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  if (elapsed < HOUR_MS) return format.format(-Math.floor(elapsed / MINUTE_MS), 'minute');
  if (elapsed < DAY_MS) return format.format(-Math.floor(elapsed / HOUR_MS), 'hour');
  return format.format(-Math.floor(elapsed / DAY_MS), 'day');
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** "HS-1A2B3C4D": hồ sơ have no sequential number, so the UUID prefix stands in (DR-0044). */
export function applicationCode(id: string): string {
  return `HS-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}
