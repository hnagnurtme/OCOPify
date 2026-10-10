import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Tên danh mục không được để trống').max(255),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
        message: 'Slug phải ở dạng kebab-case (chỉ gồm chữ thường, số và gạch ngang)',
      }),
    parentId: z.string().uuid('ID danh mục cha phải là UUID hợp lệ').optional(),
    imageAssetId: z.string().uuid('ID ảnh media asset phải là UUID hợp lệ').optional(),
    sortOrder: z.number().int().min(0, 'Thứ tự hiển thị phải lớn hơn hoặc bằng 0').default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export class CreateCategoryDto extends createZodDto(CreateCategorySchema) {}
