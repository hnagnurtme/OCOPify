import { HttpStatus } from '@nestjs/common';

import { ERROR_CODES } from '@/common/index.js';
import { AppError } from '@/core/errors/app.error.js';

export class CategoryNotFoundError extends AppError {
  readonly code = ERROR_CODES.CATEGORY_NOT_FOUND;
  readonly status = HttpStatus.NOT_FOUND;

  constructor(id: string) {
    super(`Danh mục với ID "${id}" không tồn tại hoặc đã bị xóa`, { id });
  }
}

export class CategorySlugConflictError extends AppError {
  readonly code = ERROR_CODES.CATEGORY_SLUG_CONFLICT;
  readonly status = HttpStatus.CONFLICT;

  constructor(slug: string) {
    super(`Đường dẫn tĩnh slug "${slug}" đã được sử dụng bởi danh mục khác`, { slug });
  }
}

export class CategoryCyclicDependencyError extends AppError {
  readonly code = ERROR_CODES.CATEGORY_CYCLIC_DEPENDENCY;
  readonly status = HttpStatus.UNPROCESSABLE_ENTITY;

  constructor() {
    super('Không thể chọn danh mục cha gây ra vòng lặp phân cấp phụ thuộc');
  }
}

export class CategoryHasChildrenError extends AppError {
  readonly code = ERROR_CODES.CATEGORY_HAS_CHILDREN;
  readonly status = HttpStatus.CONFLICT;

  constructor() {
    super('Không thể xóa danh mục đang chứa các danh mục con');
  }
}

export class CategoryHasProductsError extends AppError {
  readonly code = ERROR_CODES.CATEGORY_HAS_PRODUCTS;
  readonly status = HttpStatus.CONFLICT;
  constructor() {
    super('Không thể xóa danh mục đang chứa sản phẩm');
  }
}
