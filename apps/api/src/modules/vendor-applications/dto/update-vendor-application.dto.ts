// DTO cho phép ứng viên cập nhật từng phần thông tin trong bản nháp (DRAFT) hoặc khi được yêu cầu bổ sung thông tin (NEED_INFO).
import { createZodDto } from 'nestjs-zod/dto';

import { updateVendorApplicationSchema } from '@repo/shared-types';

export class UpdateVendorApplicationDto extends createZodDto(updateVendorApplicationSchema) {}

export { updateVendorApplicationSchema };
