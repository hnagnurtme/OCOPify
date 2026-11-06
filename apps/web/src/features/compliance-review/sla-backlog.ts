import type { SlaBacklogItem } from '@/features/compliance-review/api/use-sla-backlog';

/** The four labels of Figma's "Trạng thái" column (`504:50363`). */
export type SlaWorkState = 'NEW' | 'IN_REVIEW' | 'AWAITING_CROSSCHECK' | 'ON_HOLD';

/**
 * A hold wins over the assignment: "Tạm giữ" and "Chờ đối chiếu" say why the
 * hồ sơ is not moving. Without one, a reviewer on it is "Đang thẩm định" and
 * nobody yet is "Mới tiếp nhận" (DR-0047 §4).
 */
export function slaWorkState(
  item: Pick<SlaBacklogItem, 'reviewHoldStatus' | 'assignedReviewer'>,
): SlaWorkState {
  if (item.reviewHoldStatus !== null) return item.reviewHoldStatus;
  return item.assignedReviewer === null ? 'NEW' : 'IN_REVIEW';
}

/** "31 giờ 42 phút": whole hours and the minutes left over. */
export function splitOverdue(minutes: number): { hours: number; minutes: string } {
  const safe = Math.max(0, Math.floor(minutes));
  return { hours: Math.floor(safe / 60), minutes: String(safe % 60).padStart(2, '0') };
}

/** Whether the next automatic escalation falls on the same calendar day in Vietnam. */
export function isEscalationToday(nextEscalationAt: string, now: Date = new Date()): boolean {
  const day = (instant: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(instant);
  return day(new Date(nextEscalationAt)) === day(now);
}
