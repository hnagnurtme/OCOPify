import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** What a section looks like on the home page (Figma `449:23138`, Q39). */
export const HOME_SECTION_DISPLAY_TYPES = ['CAROUSEL', 'FLASH_SALE', 'BRAND_LIST'] as const;

/** How a section picks its products. Only hand-picked exists (`ck_home_sections_selection_mode`). */
export const HOME_SECTION_SELECTION_MODES = ['MANUAL'] as const;

/** `ck_home_sections_max_items`: 1..50. */
export const HOME_SECTION_MAX_ITEMS = 50;

const titleSchema = z.string().trim().min(1).max(120);
const maxItemsSchema = z.number().int().min(1).max(HOME_SECTION_MAX_ITEMS);

function hasNoDuplicates(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

/**
 * "Thêm Phân khu mới" (`449:24958`): name, display type, max items and the
 * selection rule. The position is not asked: a new section goes last.
 */
export const CreateHomeSectionSchema = z
  .object({
    title: titleSchema,
    displayType: z.enum(HOME_SECTION_DISPLAY_TYPES),
    maxItems: maxItemsSchema,
    selectionMode: z.enum(HOME_SECTION_SELECTION_MODES).default('MANUAL'),
  })
  .strict();

export class CreateHomeSectionDto extends createZodDto(CreateHomeSectionSchema) {}

/**
 * "Sửa" on a row. Visibility and position have their own endpoints
 * (`…/publication`, `…/order`), so they are not accepted here.
 */
export const UpdateHomeSectionSchema = z
  .object({
    title: titleSchema.optional(),
    displayType: z.enum(HOME_SECTION_DISPLAY_TYPES).optional(),
    maxItems: maxItemsSchema.optional(),
    selectionMode: z.enum(HOME_SECTION_SELECTION_MODES).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Cần ít nhất một trường để cập nhật',
  });

export class UpdateHomeSectionDto extends createZodDto(UpdateHomeSectionSchema) {}

/** The whole order, top to bottom. Every existing section exactly once. */
export const ReorderHomeSectionsSchema = z
  .object({
    sectionIds: z
      .array(z.string().uuid())
      .min(1)
      .max(200)
      .refine(hasNoDuplicates, { message: 'Mỗi phân khu chỉ được xuất hiện một lần' }),
  })
  .strict();

export class ReorderHomeSectionsDto extends createZodDto(ReorderHomeSectionsSchema) {}

/**
 * The hand-picked products of a `CAROUSEL`, in display order. Capped at the
 * table's own ceiling rather than the section's `maxItems`: a spare or two
 * keeps the block full when a product goes offline, and the read trims.
 */
export const SetHomeSectionProductsSchema = z
  .object({
    productIds: z
      .array(z.string().uuid())
      .max(HOME_SECTION_MAX_ITEMS)
      .refine(hasNoDuplicates, { message: 'Mỗi sản phẩm chỉ được chọn một lần' }),
  })
  .strict();

export class SetHomeSectionProductsDto extends createZodDto(SetHomeSectionProductsSchema) {}
