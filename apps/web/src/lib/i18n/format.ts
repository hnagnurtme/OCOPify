/**
 * Locale-aware formatting, in one place.
 *
 * `Intl` is the whole implementation: hand-rolled formatting gets the Vietnamese
 * thousands separator wrong, and `toFixed` rounds in a way that differs from
 * what a Vietnamese reader expects (rule 11 §F).
 */

/** Printed where a value is genuinely absent, so a blank cell is never ambiguous. */
export const EMPTY_VALUE = '—';

const FILE_SIZE_STEP = 1024;
const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export function formatNumber(
  value: number | null | undefined,
  locale: string,
  options?: Intl.NumberFormatOptions,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * A file size a person can read. One decimal above kilobytes and none below:
 * "1.4 MB" is useful, "1434.2 B" is noise.
 */
export function formatFileSize(bytes: number | null | undefined, locale = 'vi'): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return EMPTY_VALUE;

  let value = Math.max(bytes, 0);
  let step = 0;
  while (value >= FILE_SIZE_STEP && step < FILE_SIZE_UNITS.length - 1) {
    value /= FILE_SIZE_STEP;
    step += 1;
  }

  const digits = step === 0 ? 0 : 1;
  return `${formatNumber(value, locale, { maximumFractionDigits: digits })} ${FILE_SIZE_UNITS[step] ?? 'B'}`;
}
