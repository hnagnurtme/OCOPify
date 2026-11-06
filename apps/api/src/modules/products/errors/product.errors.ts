import { HttpStatus } from '@nestjs/common';

import type { ProductStatus } from '@repo/shared-types';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class ProductNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(idOrSlug: string) {
    super(`Không tìm thấy sản phẩm "${idOrSlug}"`, { idOrSlug });
  }
}

export class ProductSlugConflictError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_SLUG_CONFLICT;
  readonly status = HttpStatus.CONFLICT;
  constructor(slug: string) {
    super(`Đường dẫn slug "${slug}" đã được sử dụng`, { slug });
  }
}
export class ProductVariantNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_VARIANT_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;
  constructor(id: string) {
    super(`Không tìm thấy biến thể sản phẩm "${id}"`, { id });
  }
}

export class ProductVariantSkuConflictError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_VARIANT_SKU_CONFLICT;
  readonly status = HttpStatus.CONFLICT;
  constructor(sku: string) {
    super(`Mã SKU "${sku}" đã tồn tại trong gian hàng của bạn`, { sku });
  }
}
export class ProductCertificationNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_CERTIFICATION_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;
  constructor(id: string) {
    super(`Không tìm thấy chứng nhận OCOP "${id}"`, { id });
  }
}
/** A renewal asked of a certificate that is not the shop's verified, current one. */
export class ProductCertificationStateError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;
}

export class ProductPublicationEligibilityError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_PUBLICATION_ELIGIBILITY_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Sản phẩm chưa đủ điều kiện xuất bản: ${reason}`, details);
  }
}

/**
 * A vendor asked for a status change it does not own. The table-level guard
 * `trg_products_vendor_status_guard` refuses the same transitions with
 * SQLSTATE 42501, which reaches the client as a bare "You are not allowed to
 * perform this action" — this error exists so the refusal arrives with the
 * two statuses in it and in a language the cooperative reads (DR-0012 Q12).
 */
export class ProductStatusTransitionError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(current: ProductStatus, attempted: ProductStatus, hint: string) {
    super(`Không thể chuyển sản phẩm từ trạng thái "${current}" sang "${attempted}". ${hint}`, {
      currentStatus: current,
      attemptedStatus: attempted,
    });
  }
}

/**
 * The second half of DR-0012 Q9: a published product keeps the fields the
 * platform reviewed. Changing them is not forbidden forever — it needs the
 * product taken off sale and reviewed again.
 */
export class ProductPublishedFieldsLockedError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(fields: string[]) {
    super(
      `Sản phẩm đang bán nên không sửa được các trường: ${fields.join(', ')}. ` +
        'Vui lòng đề nghị quản trị sàn tạm ẩn sản phẩm, sau đó sửa và gửi duyệt lại.',
      { fields },
    );
  }
}

/**
 * The caller holds `manage Product` through some other route (a platform
 * admin, or a session that lost its active membership) but has no shop bound
 * to it, so there is no vendor scope to run the request in. Fail closed rather
 * than fall back to a wider scope.
 */
export class VendorContextRequiredError extends AppError {
  readonly code = ERROR_CODES.FORBIDDEN;
  readonly status = HttpStatus.FORBIDDEN;

  constructor() {
    super('Phiên làm việc chưa gắn với gian hàng nào, không thể quản lý sản phẩm của gian hàng');
  }
}

/**
 * `ck_product_variants_default_active` (`schema/product-variants.ts:97`) says a
 * default variant must stay active, and `catalog_product_is_public` needs a
 * default active variant for the product to appear at all. So switching the
 * default variant off would not mark one SKU as out of stock, it would take the
 * whole product off the storefront while its status still reads `PUBLISHED`.
 *
 * Setting the stock to 0 is the operation the vendor actually wants: it blocks
 * the buy button (Functional Spec 2.2) and keeps the listing visible.
 */
export class ProductVariantDefaultLockedError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(reason: string) {
    super(
      `Biến thể mặc định không thể ${reason}. Hãy đặt tồn kho về 0, hoặc chọn một biến thể khác làm mặc định trước.`,
    );
  }
}

export class ProductReviewNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_REVIEW_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy đánh giá "${id}" trên sản phẩm của gian hàng`, { id });
  }
}

/** The platform's view: any review of any shop, so no "của gian hàng". */
export class AdminProductReviewNotFoundError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_REVIEW_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy đánh giá "${id}"`, { id });
  }
}

/**
 * Hiding is a decision with a reason and an author (Q38). A second hide would
 * overwrite who hid the review and why, so it is refused rather than repeated:
 * most often it means another admin got there first.
 */
export class ProductReviewAlreadyHiddenError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_REVIEW_ALREADY_HIDDEN;
  readonly status = HttpStatus.CONFLICT;

  constructor(id: string) {
    super(`Đánh giá "${id}" đã bị ẩn trước đó`, { id });
  }
}

/** A `product_images` row that does not exist, or belongs to another shop. */
export class ProductImageNotFoundError extends AppError {
  readonly code = ERROR_CODES.MEDIA_ASSET_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy ảnh sản phẩm "${id}"`, { id });
  }
}

/**
 * The asset a shop tried to attach is not a product photo waiting for review:
 * somebody else's, a logo or cover (already `PUBLISHED`), a certificate scan
 * (`PRIVATE`), or an upload that was never confirmed (no dimensions yet).
 */
export class ProductImageAssetInvalidError extends AppError {
  readonly code = ERROR_CODES.INVALID_MEDIA_OPERATION;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string) {
    super(`Không thể gắn ảnh vào sản phẩm: ${reason}`, { reason });
  }
}

/** An image action the image's current review state does not allow. */
export class ProductImageStateError extends AppError {
  readonly code = ERROR_CODES.RESOURCE_CONFLICT;
  readonly status = HttpStatus.CONFLICT;
}

/**
 * Submitting a product that still sits in the placeholder category (Q68). The
 * category row is hidden from a shop by RLS (it is inactive on purpose, DR-0055
 * §1), so the shop cannot have chosen it, and the platform could not publish
 * the product anyway.
 */
export class ProductCategoryRequiredError extends AppError {
  readonly code = ERROR_CODES.VALIDATION_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Hãy chọn danh mục cho sản phẩm trước khi gửi duyệt');
  }
}
