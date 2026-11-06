/**
 * The dropdown of Figma `226:13721` (DR-0044 §3). There is no column for the
 * code yet (plan/10 step 3a), so the web folds the label into the existing
 * `reason` string the email carries. TODO(plan10-3a): send the code on its own
 * once `vendor_applications.rejection_reason_code` exists.
 */
export const REJECT_REASON_CODES = [
  'DOCUMENTS_INVALID',
  'CERTIFICATE_INVALID',
  'INFORMATION_MISMATCH',
  'NOT_ELIGIBLE',
  'OTHER',
] as const;

export type RejectReasonCode = (typeof REJECT_REASON_CODES)[number];

export const MIN_REASON_DETAIL_LENGTH = 5;

export function toRejectReasonCode(value: string): RejectReasonCode | undefined {
  return REJECT_REASON_CODES.find((code) => code === value);
}

/** `OTHER` says nothing on its own, so it needs the detail; the rest do not. */
export function isRejectReasonComplete(
  code: RejectReasonCode | undefined,
  detail: string,
): boolean {
  if (code === undefined) return false;
  return code !== 'OTHER' || detail.trim().length >= MIN_REASON_DETAIL_LENGTH;
}

/** "<label>: <detail>", or the label alone when no detail was written. */
export function composeRejectReason(label: string, detail: string): string {
  const trimmed = detail.trim();
  return trimmed === '' ? label : `${label}: ${trimmed}`;
}
