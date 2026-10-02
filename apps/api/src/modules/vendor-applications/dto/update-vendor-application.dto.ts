// DTO cho phép ứng viên cập nhật từng phần thông tin trong bản nháp (DRAFT) hoặc khi được yêu cầu bổ sung thông tin (NEED_INFO).
import { createZodDto } from 'nestjs-zod/dto';

import { createVendorApplicationSchema } from './create-vendor-application.dto.js';

export const updateVendorApplicationSchema = createVendorApplicationSchema.partial().strict();

export class UpdateVendorApplicationDto extends createZodDto(updateVendorApplicationSchema) {}
