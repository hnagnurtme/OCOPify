import type { ApplicationStatus } from '@repo/shared-types';
import { stepForField } from '@repo/shared-types';

/**
 * Where an applicant belongs, given the hồ sơ the API returned.
 *
 * A pure function, in one place, because the alternative is an `if` ladder
 * repeated in the wizard, in the status page and in whatever links to them —
 * and the moment two of them disagree an applicant can sit on a form for an
 * application that was already accepted.
 */

export interface ApplicationSnapshot {
  status: ApplicationStatus;
  /** Fields the reviewer asked to be corrected, from `requestedChanges`. */
  requestedFields?: readonly string[] | undefined;
}

export interface Destination {
  path: string;
  /** `replace` wherever going back would land on a form that may no longer be submitted. */
  replace: boolean;
}

export const VENDOR_APPLY_PATH = '/vendor/apply';
export const VENDOR_APPLY_STATUS_PATH = '/vendor/apply/status';
export const VENDOR_DASHBOARD_PATH = '/vendor';

/**
 * No application at all is the same destination as a draft: the wizard, which
 * creates one on first save.
 */
export function destinationFor(snapshot: ApplicationSnapshot | undefined): Destination {
  if (snapshot === undefined) return { path: VENDOR_APPLY_PATH, replace: false };

  switch (snapshot.status) {
    case 'DRAFT':
    case 'WITHDRAWN':
      return { path: VENDOR_APPLY_PATH, replace: false };

    case 'NEED_INFO': {
      /*
       * Straight to the step that holds the first field the reviewer flagged.
       * Dropping somebody at step 1 to hunt for an unmarked field across four
       * steps is the difference between a correction and an abandonment.
       */
      const first = snapshot.requestedFields?.[0];
      const step = first === undefined ? 2 : stepForField(first);
      return { path: `${VENDOR_APPLY_PATH}?step=${String(step)}`, replace: false };
    }

    case 'SUBMITTED':
    case 'RESUBMITTED':
      // `replace`: back must not return to a form that can no longer be edited.
      return { path: VENDOR_APPLY_STATUS_PATH, replace: true };

    case 'ACCEPTED':
      return { path: VENDOR_DASHBOARD_PATH, replace: true };

    case 'REJECTED':
      // The status page is also the read-only result page; it prints the reason.
      return { path: VENDOR_APPLY_STATUS_PATH, replace: true };
  }
}

/** Statuses the applicant may still edit. Drives whether the wizard is read-only. */
export function isEditable(status: ApplicationStatus): boolean {
  return status === 'DRAFT' || status === 'NEED_INFO';
}

/** Statuses that are an answer rather than a stage. */
export function isFinal(status: ApplicationStatus): boolean {
  return status === 'ACCEPTED' || status === 'REJECTED' || status === 'WITHDRAWN';
}
