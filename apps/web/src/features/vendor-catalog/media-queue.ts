import type { DeclareCertificationBody } from '@/features/vendor-catalog/types';

/**
 * What the create page holds back until the product has an id (DR-0055 §2, §3).
 * Pure helpers only; the state lives in `hooks/use-media-queue.ts`.
 */

/** DR-0055 §2: the album holds at most this many photos. */
export const MAX_ALBUM_IMAGES = 30;

export const STAR_RATINGS = ['3', '4', '5'] as const;
export type StarRatingValue = (typeof STAR_RATINGS)[number];

export interface QueuedImage {
  key: string;
  file: File;
}

/** The four fields and the scan of a certificate not yet sent. */
export interface CertificationDraft {
  starRating: StarRatingValue;
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
  file: File | null;
}

export const BLANK_CERTIFICATION_DRAFT: CertificationDraft = {
  starRating: '5',
  certificateNumber: '',
  issuingAuthority: '',
  issuedAt: '',
  expiresAt: '',
  file: null,
};

/**
 * The certificate block is optional while a product is being created, so a
 * blank draft is simply skipped. A draft with some of its parts is a mistake,
 * not an intention: sending it would 422, and silently dropping what the shop
 * typed would be worse.
 */
export type CertificationDraftState = 'empty' | 'partial' | 'complete';

export function certificationDraftState(draft: CertificationDraft): CertificationDraftState {
  const parts = [
    draft.certificateNumber.trim() !== '',
    draft.issuingAuthority.trim() !== '',
    draft.issuedAt !== '',
    draft.expiresAt !== '',
    draft.file !== null,
  ];
  if (parts.every(Boolean)) return 'complete';
  return parts.some(Boolean) ? 'partial' : 'empty';
}

export type CertificationIssue = 'incomplete' | 'dateOrder';

/**
 * Why a draft cannot be sent yet. `allowEmpty` is the create page, where the
 * whole block is optional; the edit page's button has no such excuse.
 */
export function certificationDraftIssue(
  draft: CertificationDraft,
  allowEmpty: boolean,
): CertificationIssue | null {
  const state = certificationDraftState(draft);
  if (state === 'empty') return allowEmpty ? null : 'incomplete';
  if (state === 'partial') return 'incomplete';
  return new Date(draft.expiresAt).getTime() <= new Date(draft.issuedAt).getTime()
    ? 'dateOrder'
    : null;
}

/** A date input gives a day; the API wants an instant. */
function toIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

export function toDeclareBody(
  draft: CertificationDraft,
  documentAssetId: string,
): DeclareCertificationBody {
  return {
    starRating: Number.parseInt(draft.starRating, 10),
    certificateNumber: draft.certificateNumber.trim(),
    issuingAuthority: draft.issuingAuthority.trim(),
    issuedAt: toIso(draft.issuedAt),
    expiresAt: toIso(draft.expiresAt),
    documentAssetId,
    isCurrent: false,
  };
}

/** Moves one entry to the front: the first photo is the cover. */
export function moveToFront<T>(items: readonly T[], index: number): T[] {
  const picked = items[index];
  if (picked === undefined) return [...items];
  return [picked, ...items.filter((_, position) => position !== index)];
}

export interface MediaFailure {
  kind: 'image' | 'certification';
  /** The file name, so the shop knows which one to pick again. */
  name: string;
}
