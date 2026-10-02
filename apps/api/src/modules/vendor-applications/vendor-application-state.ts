import type { ApplicationStatus } from '@repo/shared-types';

/**
 * Ma trận chuyển dịch trạng thái hợp lệ của hồ sơ Vendor Onboarding
 */
const VALID_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['NEED_INFO', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'],
  NEED_INFO: ['RESUBMITTED', 'WITHDRAWN'],
  RESUBMITTED: ['NEED_INFO', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'],
  ACCEPTED: [], // Trạng thái kết thúc
  REJECTED: [], // Trạng thái kết thúc
  WITHDRAWN: [], // Trạng thái kết thúc
};

export function canTransitionApplicationState(
  from: ApplicationStatus,
  to: ApplicationStatus,
): boolean {
  const allowed = VALID_TRANSITIONS[from];
  return allowed.includes(to);
}

/**
 * Tính toán SLA thời hạn Admin phải hoàn tất duyệt hồ sơ (Review Due Date).
 * Quy định: 24 giờ làm việc hành chính (bỏ qua Thứ Bảy và Chủ Nhật).
 *
 * @param fromDate Thời điểm nộp hồ sơ
 * @param workingHours Số giờ làm việc SLA (mặc định 24 giờ = 3 ngày làm việc 8h)
 */
export function calculateReviewDueAt(fromDate: Date = new Date(), workingHours = 24): Date {
  const due = new Date(fromDate.getTime());
  let hoursRemaining = workingHours;

  while (hoursRemaining > 0) {
    due.setHours(due.getHours() + 1);
    const dayOfWeek = due.getDay(); // 0 = Chủ Nhật, 6 = Thứ Bảy

    // Nếu rơi vào cuối tuần, không tính vào số giờ làm việc
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      hoursRemaining -= 1;
    }
  }

  return due;
}

/**
 * Che số Căn cước công dân để bảo vệ thông tin định danh (PII).
 * Ví dụ: "040099123456" -> "040099****56"
 */
export function maskCccd(cccd: string): string {
  if (!cccd || cccd.length < 6) return '****';
  const prefix = cccd.slice(0, 6);
  const suffix = cccd.slice(-2);
  return `${prefix}****${suffix}`;
}

/**
 * Chuẩn hóa tên thương hiệu thành slug URL cho Vendor
 * Ví dụ: "HTX Nông Nghiệp Sạch Tây Nguyên" -> "htx-nong-nghiep-sach-tay-nguyen"
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}
