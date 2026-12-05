import { Check, EyeOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  isActionLegal,
  toProductStatus,
  type AdminProductSummary,
} from '@/features/admin-products/types';
import { RowActions } from '@/shared/components';

/** The three moves a row can start; archiving lives in the detail panel only. */
export type ProductRowAction = 'publish' | 'unpublish' | 'reject';

export interface ProductRowActionsProps {
  row: AdminProductSummary;
  /** Opens the page's dialog for this row and this move. */
  onRequest: (action: ProductRowAction) => void;
  /** The row a request is in flight for, so only that one shows a spinner. */
  pendingId: string | undefined;
}

/**
 * Standardized inline icon actions with portal tooltips (`ActionTooltip`) for
 * both active and blocked states:
 * - Primary slot: "Phê duyệt" (`Check`), disabled with reason outside `PENDING_REVIEW`.
 * - Secondary slot: "Khoá / Gỡ hiển thị" (`EyeOff`) when `PUBLISHED`, otherwise
 *   "Từ chối" (`X`, danger tone), disabled with reason when illegal.
 */
export function ProductRowActions({ row, onRequest, pendingId }: ProductRowActionsProps) {
  const { t } = useTranslation('adminProducts');
  const status = toProductStatus(row.status);

  const canPublish = isActionLegal('publish', status);
  const isPublished = status === 'PUBLISHED';
  const secondAction: ProductRowAction = isPublished ? 'unpublish' : 'reject';
  const canSecond = isActionLegal(secondAction, status);
  const isPending = pendingId === row.id;

  return (
    <RowActions
      maxInline={2}
      actions={[
        {
          key: 'publish',
          label: t('actions.publish'),
          icon: Check,
          tone: canPublish ? 'primary' : 'default',
          isLoading: isPending && canPublish,
          disabled: !canPublish || isPending,
          disabledReason: canPublish ? undefined : t('actions.publishBlocked'),
          onClick: () => {
            onRequest('publish');
          },
        },
        {
          key: secondAction,
          label: isPublished ? t('actions.unpublish') : t('actions.reject'),
          icon: isPublished ? EyeOff : X,
          tone: isPublished ? 'default' : 'danger',
          isLoading: isPending && canSecond,
          disabled: !canSecond || isPending,
          disabledReason: canSecond
            ? undefined
            : isPublished
              ? t('actions.unpublishBlocked')
              : t('actions.rejectBlocked'),
          onClick: () => {
            onRequest(secondAction);
          },
        },
      ]}
    />
  );
}
