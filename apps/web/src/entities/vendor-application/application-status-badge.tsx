import { useTranslation } from 'react-i18next';

import type { ApplicationStatus } from '@repo/shared-types';

import { Badge, type BadgeTone } from '@/shared/ui';

/**
 * One status, one tone, one word — the same three everywhere the status is
 * shown. The admin table, the applicant's status page and the notification
 * email have to call `NEED_INFO` the same thing; two names for one state is two
 * states as far as the reader is concerned.
 */
const TONE: Record<ApplicationStatus, BadgeTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  NEED_INFO: 'warning',
  RESUBMITTED: 'info',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation('vendorOnboarding');

  return <Badge tone={TONE[status]}>{t(`status.${status}`)}</Badge>;
}
