import type { TFunction } from 'i18next';
import { z } from 'zod';

import {
  HOME_SECTION_DISPLAY_TYPES,
  HOME_SECTION_MAX_ITEMS,
  type HomeSectionDisplayType,
} from '@/features/admin-storefront/types';

/*
 * The server's limits (`dto/home-section.dto.ts`), restated so the form says no
 * before a round trip — not a new rule (rule 12 §D2): title 1..120 after trim,
 * maxItems an integer 1..50 (`ck_home_sections_max_items`).
 */

export const SELECTION_MODES = ['MANUAL'] as const;

export interface SectionFormValues {
  title: string;
  displayType: HomeSectionDisplayType;
  maxItems: string;
  selectionMode: (typeof SELECTION_MODES)[number];
}

const TITLE_MAX = 120;
const INTEGER_PATTERN = /^\d+$/;

export function createSectionFormSchema(
  t: TFunction<'adminStorefront'>,
): z.ZodType<SectionFormValues> {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, t('sections.form.errors.titleRequired'))
      .max(TITLE_MAX, t('sections.form.errors.titleTooLong')),
    displayType: z.enum(HOME_SECTION_DISPLAY_TYPES),
    maxItems: z
      .string()
      .trim()
      .refine(
        (value) =>
          INTEGER_PATTERN.test(value) &&
          Number(value) >= 1 &&
          Number(value) <= HOME_SECTION_MAX_ITEMS,
        t('sections.form.errors.maxItemsInvalid', { max: HOME_SECTION_MAX_ITEMS }),
      ),
    selectionMode: z.enum(SELECTION_MODES),
  });
}
