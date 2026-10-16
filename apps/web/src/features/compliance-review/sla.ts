const MS_PER_HOUR = 60 * 60 * 1000;

export type SlaState =
  { kind: 'none' } | { kind: 'remaining'; hours: number } | { kind: 'overdue'; hours: number };

/**
 * How long is left on the review clock.
 *
 * Returns data rather than a sentence: this module knows arithmetic, the page
 * knows which namespace to translate in, and keeping the two apart is what lets
 * the same calculation feed a table cell, a banner and a KPI tile.
 *
 * The queue shows time remaining rather than the deadline itself — a reviewer
 * scanning twenty rows should not do date arithmetic per row to find the one
 * about to breach.
 */
export function slaState(dueAt: string | null | undefined): SlaState {
  if (dueAt === null || dueAt === undefined) return { kind: 'none' };

  const diffHours = Math.round((new Date(dueAt).getTime() - Date.now()) / MS_PER_HOUR);

  if (diffHours < 0) return { kind: 'overdue', hours: Math.abs(diffHours) };
  return { kind: 'remaining', hours: diffHours };
}

/** True while the clock has run out on a hồ sơ that is still awaiting a decision. */
export function isOverdue(dueAt: string | null | undefined, status: string): boolean {
  if (status !== 'SUBMITTED' && status !== 'RESUBMITTED') return false;
  return slaState(dueAt).kind === 'overdue';
}
