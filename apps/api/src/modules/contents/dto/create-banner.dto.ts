import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ProductBannerTargetSchema = z
  .object({
    type: z.literal('PRODUCT'),
    label: z.string().trim().min(1, 'Nhãn CTA không được để trống').max(100),
    productSlug: z.string().trim().min(1, 'Slug sản phẩm không được để trống'),
  })
  .strict();

export const VendorBannerTargetSchema = z
  .object({
    type: z.literal('VENDOR'),
    label: z.string().trim().min(1, 'Nhãn CTA không được để trống').max(100),
    vendorSlug: z.string().trim().min(1, 'Slug nhà cung cấp không được để trống'),
  })
  .strict();

export const StoryBannerTargetSchema = z
  .object({
    type: z.literal('STORY'),
    label: z.string().trim().min(1, 'Nhãn CTA không được để trống').max(100),
    storySlug: z.string().trim().min(1, 'Slug câu chuyện không được để trống'),
  })
  .strict();

export const CategoryBannerTargetSchema = z
  .object({
    type: z.literal('CATEGORY'),
    label: z.string().trim().min(1, 'Nhãn CTA không được để trống').max(100),
    categorySlug: z.string().trim().min(1, 'Slug danh mục không được để trống'),
  })
  .strict();

export const CatalogBannerTargetSchema = z
  .object({
    type: z.literal('CATALOG'),
    label: z.string().trim().min(1, 'Nhãn CTA không được để trống').max(100),
    categorySlug: z.string().trim().min(1).optional(),
    regionCode: z.string().trim().min(1).optional(),
    provinceCode: z.string().trim().min(1).optional(),
    ocopStarRating: z.union([z.literal(3), z.literal(4), z.literal(5)]).optional(),
    isFeatured: z.boolean().optional(),
  })
  .strict();

export const BannerTargetSchema = z.discriminatedUnion('type', [
  ProductBannerTargetSchema,
  VendorBannerTargetSchema,
  StoryBannerTargetSchema,
  CategoryBannerTargetSchema,
  CatalogBannerTargetSchema,
]);

export type BannerTarget = z.infer<typeof BannerTargetSchema>;

export const CreateBannerSchema = z
  .object({
    title: z.string().trim().min(1, 'Tiêu đề banner không được để trống').max(255),
    description: z.string().trim().max(1000).default(''),
    desktopAssetId: z.string().uuid('ID ảnh desktop phải là UUID hợp lệ'),
    mobileAssetId: z.string().uuid('ID ảnh mobile phải là UUID hợp lệ').nullable().optional(),
    cta: BannerTargetSchema.nullable().optional(),
    placement: z.literal('HOME_HERO').default('HOME_HERO'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date().nullable().optional(),
    sortOrder: z.number().int().min(0, 'Thứ tự hiển thị phải >= 0').default(0),
  })
  .strict()
  .refine(
    (data) => {
      if (data.endsAt != null) {
        return data.endsAt > data.startsAt;
      }
      return true;
    },
    {
      message: 'Thời gian kết thúc phải sau thời gian bắt đầu',
      path: ['endsAt'],
    },
  );

export class CreateBannerDto extends createZodDto(CreateBannerSchema) {}
