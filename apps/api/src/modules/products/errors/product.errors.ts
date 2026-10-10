import { HttpStatus } from '@nestjs/common';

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
export class ProductPublicationEligibilityError extends AppError {
  readonly code = ERROR_CODES.PRODUCT_PUBLICATION_ELIGIBILITY_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;
  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Sản phẩm chưa đủ điều kiện xuất bản: ${reason}`, details);
  }
}
