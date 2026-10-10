import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class FlashSaleNotFoundError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(idOrSlug: string) {
    super(`Không tìm thấy chiến dịch Flash Sale "${idOrSlug}"`, { idOrSlug });
  }
}

export class FlashSaleSlugConflictError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_SLUG_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(slug: string) {
    super(`Đường dẫn slug Flash Sale "${slug}" đã được sử dụng`, { slug });
  }
}

export class FlashSaleProductNotFoundError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_PRODUCT_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Không tìm thấy sản phẩm trong Flash Sale "${id}"`, { id });
  }
}

export class FlashSaleProductDuplicateError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_PRODUCT_DUPLICATE;
  readonly status = HttpStatus.CONFLICT;

  constructor(variantId: string) {
    super(`Biến thể sản phẩm "${variantId}" đã có trong chiến dịch Flash Sale này`, { variantId });
  }
}

export class FlashSalePriceInvalidError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_PRICE_INVALID;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(salePriceMinor: number, regularPriceMinor: number) {
    super(
      `Giá khuyến mãi (${salePriceMinor.toString()}đ) phải nhỏ hơn giá gốc (${regularPriceMinor.toString()}đ) của biến thể`,
      { salePriceMinor, regularPriceMinor },
    );
  }
}

export class FlashSaleInvalidStateError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_INVALID_STATE;
  readonly status = HttpStatus.CONFLICT;

  constructor(action: string, currentStatus: string) {
    super(
      `Không thể thực hiện "${action}" khi chiến dịch đang ở trạng thái "${currentStatus}". Vui lòng rút về DRAFT trước.`,
      { action, currentStatus },
    );
  }
}

export class FlashSaleOverlapError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_OVERLAP;
  readonly status = HttpStatus.CONFLICT;

  constructor(
    message = 'Thời gian diễn ra chiến dịch bị trùng lặp với chiến dịch Flash Sale khác đã xuất bản',
  ) {
    super(message);
  }
}

export class FlashSalePublicationEligibilityError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_PUBLICATION_ELIGIBILITY_FAILED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(reason: string, details?: Record<string, unknown>) {
    super(`Chiến dịch Flash Sale chưa đủ điều kiện xuất bản: ${reason}`, details);
  }
}

export class FlashSaleEntryLimitExceededError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_ENTRY_LIMIT_EXCEEDED;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(limit = 100) {
    super(`Chiến dịch Flash Sale chỉ được chứa tối đa ${limit.toString()} sản phẩm`, { limit });
  }
}

export class FlashSaleInvalidDateRangeError extends AppError {
  readonly code = ERROR_CODES.FLASH_SALE_INVALID_DATE_RANGE;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor(message = 'Thời gian kết thúc phải sau thời gian bắt đầu') {
    super(message);
  }
}
