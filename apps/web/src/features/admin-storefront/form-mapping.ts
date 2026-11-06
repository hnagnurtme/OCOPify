import { NO_TARGET, type BannerFormValues } from './schemas/banner-form.schema';
import type { AdminBannerDetail, BannerCta } from './types';

/** `<input type="datetime-local">` speaks local time without a zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function toIso(localValue: string): string {
  return new Date(localValue).toISOString();
}

/** The slug the single "target" input edits, whichever key the CTA keeps it under. */
function slugOf(cta: BannerCta): string {
  switch (cta.type) {
    case 'PRODUCT':
      return cta.productSlug;
    case 'VENDOR':
      return cta.vendorSlug;
    case 'STORY':
      return cta.storySlug;
    case 'CATEGORY':
      return cta.categorySlug;
    case 'CATALOG':
      return cta.categorySlug ?? '';
  }
}

export function blankBannerForm(now: Date = new Date()): BannerFormValues {
  return {
    title: '',
    description: '',
    sortOrder: '0',
    targetType: NO_TARGET,
    ctaLabel: '',
    targetSlug: '',
    // DR-0042 deviation #29: `starts_at` is NOT NULL, so "Hiển thị từ"
    // defaults to now rather than being left for the admin to discover.
    startsAt: toLocalInput(now.toISOString()),
    endsAt: '',
  };
}

export function bannerFormFrom(detail: AdminBannerDetail): BannerFormValues {
  return {
    title: detail.title,
    description: detail.description,
    sortOrder: String(detail.sortOrder),
    targetType: detail.cta?.type ?? NO_TARGET,
    ctaLabel: detail.cta?.label ?? '',
    targetSlug: detail.cta === null ? '' : slugOf(detail.cta),
    startsAt: toLocalInput(detail.startsAt),
    endsAt: detail.endsAt === null ? '' : toLocalInput(detail.endsAt),
  };
}

/** Values the schema has already checked, turned into the CTA the API stores. */
export function ctaFrom(values: BannerFormValues): BannerCta | null {
  const label = values.ctaLabel.trim();
  const slug = values.targetSlug.trim();
  switch (values.targetType) {
    case NO_TARGET:
      return null;
    case 'PRODUCT':
      return { type: 'PRODUCT', label, productSlug: slug };
    case 'VENDOR':
      return { type: 'VENDOR', label, vendorSlug: slug };
    case 'STORY':
      return { type: 'STORY', label, storySlug: slug };
    case 'CATEGORY':
      return { type: 'CATEGORY', label, categorySlug: slug };
    case 'CATALOG':
      return slug === ''
        ? { type: 'CATALOG', label }
        : { type: 'CATALOG', label, categorySlug: slug };
  }
}

export interface BannerScalarFields {
  title: string;
  description: string;
  sortOrder: number;
  cta: BannerCta | null;
  startsAt: string;
  endsAt: string | null;
}

/** The part of create and update bodies that does not involve an upload. */
export function scalarFieldsFrom(values: BannerFormValues): BannerScalarFields {
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    sortOrder: Number.parseInt(values.sortOrder, 10),
    cta: ctaFrom(values),
    startsAt: toIso(values.startsAt),
    endsAt: values.endsAt === '' ? null : toIso(values.endsAt),
  };
}
