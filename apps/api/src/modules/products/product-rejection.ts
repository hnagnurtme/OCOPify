import type {
  NewUserNotification,
  ProductRejectionReasonCode,
} from '@/core/database/schema/index.js';

/**
 * Vietnamese wording of the six reasons, word for word the checkbox labels of
 * Figma `419:20796` (DR-0042 §2). Only the in-app notification needs them on
 * the server: every screen renders the codes through its own i18n.
 *
 * A `Record` over the code union, so a seventh code added to the schema is a
 * compile error here rather than a notification that prints `undefined`.
 */
export const PRODUCT_REJECTION_REASON_LABELS_VI: Record<ProductRejectionReasonCode, string> = {
  PERISHABLE_NOT_MVP: 'Sản phẩm là thực phẩm tươi sống/chuỗi lạnh — không đúng MVP',
  PACKAGING_NOT_FIXED: 'Quy cách đóng gói biến động, không cố định',
  MISSING_DIMENSIONS: 'Thiếu thông tin kích thước đóng gói (DxRxC)',
  CERTIFICATION_INVALID: 'Chứng nhận OCOP đã hết hạn hoặc không hợp lệ',
  IMAGES_UNCLEAR: 'Hình ảnh sản phẩm không rõ ràng hoặc không đúng thực tế',
  DESCRIPTION_VIOLATION: 'Mô tả sản phẩm vi phạm quy định nội dung',
};

export interface ProductRejectionNotificationInput {
  userId: string;
  productId: string;
  productName: string;
  reasonCodes: readonly ProductRejectionReasonCode[];
  rejectedAt: Date;
}

/**
 * The one in-app notice Q37 asks for, addressed to one member of the shop.
 *
 * `category` is `SYSTEM` and `actionType` is `EXPLORE_VENDOR` because those
 * are the closest values `ck_user_notifications_*` (migration 0029) allows; a
 * dedicated action type would be a migration this step is not allowed to add.
 * The link opens the product's page on the vendor surface, where the reasons
 * are shown in full — so the note is deliberately not copied here.
 *
 * `referenceId` carries the rejection time, so two rejections of the same
 * product stay two notifications.
 */
export function buildProductRejectionNotification(
  input: ProductRejectionNotificationInput,
): NewUserNotification {
  const reasons = input.reasonCodes
    .map((code) => PRODUCT_REJECTION_REASON_LABELS_VI[code])
    .join('; ');

  return {
    userId: input.userId,
    category: 'SYSTEM',
    title: `Sản phẩm "${input.productName}" chưa được duyệt`,
    content: `Sàn đã trả sản phẩm "${input.productName}" về bản nháp. Lý do: ${reasons}. Vui lòng chỉnh sửa rồi gửi duyệt lại.`,
    actionType: 'EXPLORE_VENDOR',
    actionLink: `/vendor/products/${input.productId}`,
    referenceId: `${input.productId}:REJECTED:${input.rejectedAt.toISOString()}`,
    isRead: false,
  };
}
