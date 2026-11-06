import type { TFunction } from 'i18next';
import { z } from 'zod';

import { BANNER_TARGET_TYPES, type BannerTargetType } from '@/features/admin-storefront/types';

/*
 * Every limit here is the server's (`create-banner.dto.ts`), restated so the
 * form says no before a round trip — not a new rule (rule 12 §D2):
 * title ≤ 255, description ≤ 1000, CTA label ≤ 100, sortOrder ≥ 0, endsAt
 * after startsAt. `ck_banners_cta` wants label, type and target together or
 * not at all, which is why "no button" is a target choice of its own rather
 * than three optional inputs that can be half filled.
 */

export const NO_TARGET = 'NONE';
export type BannerTargetChoice = BannerTargetType | typeof NO_TARGET;

const TARGET_CHOICES = [NO_TARGET, ...BANNER_TARGET_TYPES] as const;

export interface BannerFormValues {
  title: string;
  description: string;
  sortOrder: string;
  targetType: BannerTargetChoice;
  ctaLabel: string;
  targetSlug: string;
  startsAt: string;
  endsAt: string;
}

const TITLE_MAX = 255;
const DESCRIPTION_MAX = 1000;
const CTA_LABEL_MAX = 100;
const SORT_ORDER_PATTERN = /^\d+$/;

export function createBannerFormSchema(
  t: TFunction<'adminStorefront'>,
): z.ZodType<BannerFormValues> {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, t('banners.form.errors.titleRequired'))
        .max(TITLE_MAX, t('banners.form.errors.titleTooLong')),
      description: z
        .string()
        .trim()
        .max(DESCRIPTION_MAX, t('banners.form.errors.descriptionTooLong')),
      sortOrder: z
        .string()
        .trim()
        .regex(SORT_ORDER_PATTERN, t('banners.form.errors.sortOrderInvalid')),
      targetType: z.enum(TARGET_CHOICES),
      ctaLabel: z.string().trim().max(CTA_LABEL_MAX, t('banners.form.errors.ctaLabelTooLong')),
      targetSlug: z.string().trim(),
      startsAt: z.string().min(1, t('banners.form.errors.startsAtRequired')),
      endsAt: z.string(),
    })
    .superRefine((values, ctx) => {
      if (values.targetType !== NO_TARGET) {
        if (values.ctaLabel === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['ctaLabel'],
            message: t('banners.form.errors.ctaLabelRequired'),
          });
        }
        // A catalogue link without a category is the whole catalogue: valid.
        if (values.targetType !== 'CATALOG' && values.targetSlug === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['targetSlug'],
            message: t('banners.form.errors.targetSlugRequired'),
          });
        }
      }
      if (
        values.endsAt !== '' &&
        values.startsAt !== '' &&
        new Date(values.endsAt).getTime() <= new Date(values.startsAt).getTime()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endsAt'],
          message: t('banners.form.errors.endsAtBeforeStart'),
        });
      }
    });
}
