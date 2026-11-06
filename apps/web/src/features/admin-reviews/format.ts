/** Calendar dates on the admin surface are read in Vietnam time (DR-0041). */
const ADMIN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** "4,6" in Vietnamese, "4.6" in English: one decimal, as the storefront shows it. */
export function formatRating(language: string, value: number): string {
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

/** `dd/mm/yyyy, hh:mm`, whatever zone the browser is in. */
export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleString(language, {
    timeZone: ADMIN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
