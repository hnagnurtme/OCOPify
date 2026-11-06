import type { AdminVendor, VendorOperationalStatus } from '@/features/admin-vendors/types';

/*
 * Business rules the screen mirrors from `vendors.service.ts`, kept out of the
 * JSX (plan/03 §4, §5.5). The server stays the authority: these only let the
 * form say "no" before a 409 does.
 */

export const DISPLAY_NAME_MAX = 255;
export const DESCRIPTION_MAX = 2000;
export const HOTLINE_MAX = 20;

/**
 * The conditions for `READY_FOR_SALE` that the response lets the client read
 * (plan/03 §5.3 conditions 1, 3, 4, 5, 6, 7). The accepted-application check and
 * the "province is active" check are server-only, so they are not listed and the
 * submit button is never disabled on this list.
 */
export const READINESS_KEYS = [
  'isActive',
  'displayName',
  'description',
  'location',
  'logo',
  'cover',
] as const;
export type ReadinessKey = (typeof READINESS_KEYS)[number];

export function missingReadiness(vendor: AdminVendor, isActive: boolean): ReadinessKey[] {
  const missing: Record<ReadinessKey, boolean> = {
    isActive: !isActive,
    displayName: (vendor.displayName ?? '').trim() === '',
    description: (vendor.description ?? '').trim() === '',
    // `location` is null when there is no province, or when it has no usable region.
    location: vendor.location === null,
    // `logo` / `cover` are null both when unassigned and when no public URL resolves.
    logo: vendor.logo === null,
    cover: vendor.cover === null,
  };
  return READINESS_KEYS.filter((key) => missing[key]);
}

export interface ProfileRules {
  isDescriptionRequired: boolean;
  isProvinceClearable: boolean;
}

/**
 * A `READY_FOR_SALE` vendor may not drop its description or province
 * (`vendors.service.ts` `updateProfile`); any other status may.
 */
export function profileRules(status: VendorOperationalStatus | undefined): ProfileRules {
  const isLive = status === 'READY_FOR_SALE';
  return { isDescriptionRequired: isLive, isProvinceClearable: !isLive };
}

/** The editable fields as form strings; `''` stands for "none". */
export interface ProfileValues {
  displayName: string;
  description: string;
  hotline: string;
  provinceId: string;
}

export type ProfileDraft = Partial<ProfileValues>;

/** The body of `PATCH …/profile`: only keys that changed. */
export interface ProfilePatch {
  displayName?: string;
  description?: string | null;
  hotline?: string | null;
  provinceId?: string | null;
}

export type ProfileErrorKey = 'required' | 'tooLong';
export type ProfileErrors = Partial<Record<keyof ProfileValues, ProfileErrorKey>>;

export function valuesOf(original: ProfileValues, draft: ProfileDraft): ProfileValues {
  return { ...original, ...draft };
}

/**
 * Diff against the loaded values. Nothing changed gives `{}`, and the caller
 * must then not send a request at all (plan/03 §5.5).
 */
export function buildProfilePatch(original: ProfileValues, draft: ProfileDraft): ProfilePatch {
  const next = valuesOf(original, draft);
  const patch: ProfilePatch = {};

  if (next.displayName.trim() !== original.displayName.trim()) {
    patch.displayName = next.displayName.trim();
  }
  if (next.description.trim() !== original.description.trim()) {
    patch.description = next.description.trim() === '' ? null : next.description.trim();
  }
  if (next.hotline.trim() !== original.hotline.trim()) {
    patch.hotline = next.hotline.trim() === '' ? null : next.hotline.trim();
  }
  if (next.provinceId !== original.provinceId) {
    patch.provinceId = next.provinceId === '' ? null : next.provinceId;
  }
  return patch;
}

/** Errors for the fields the admin has touched; untouched fields are never blamed. */
export function validateProfile(
  rules: ProfileRules,
  original: ProfileValues,
  draft: ProfileDraft,
): ProfileErrors {
  const next = valuesOf(original, draft);
  const errors: ProfileErrors = {};

  if (draft.displayName !== undefined) {
    if (next.displayName.trim() === '') errors.displayName = 'required';
    else if (next.displayName.trim().length > DISPLAY_NAME_MAX) errors.displayName = 'tooLong';
  }
  if (draft.description !== undefined) {
    if (rules.isDescriptionRequired && next.description.trim() === '') {
      errors.description = 'required';
    } else if (next.description.trim().length > DESCRIPTION_MAX) errors.description = 'tooLong';
  }
  if (draft.hotline !== undefined && next.hotline.trim().length > HOTLINE_MAX) {
    errors.hotline = 'tooLong';
  }
  if (draft.provinceId !== undefined && !rules.isProvinceClearable && next.provinceId === '') {
    errors.provinceId = 'required';
  }
  return errors;
}
