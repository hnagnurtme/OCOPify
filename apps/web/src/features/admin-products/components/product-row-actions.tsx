import { useTranslation } from 'react-i18next';

import {
  toProductStatus,
  isActionLegal,
  type AdminProductSummary,
} from '@/features/admin-products/types';
import { ActionsCell, Button } from '@/shared/ui';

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
 * Figma `396:17922` draws two filled buttons per row, "Phê duyệt" and "Từ
 * chối", on the row rather than inside the panel: triage means deciding per
 * row while scanning, and twenty rows behind a panel is forty extra clicks
 * (DR-0018, decision 7).
 *
 * The second button depends on where the product is. A product on sale cannot
 * be "refused", it can only be taken down, so a `PUBLISHED` row keeps the
 * existing "Khoá / Gỡ hiển thị" in that slot; every other row shows "Từ
 * chối", legal only from `PENDING_REVIEW`.
 *
 * Buttons are always rendered and disabled with a reason when the status does
 * not allow the move. Hiding them would read as "this product has no action
 * available"; the server refuses the illegal move anyway, so letting the click
 * through would be promising something and then answering 409/422.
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
    <ActionsCell>
      <Button
        size="sm"
        /* Under `sm` the table stacks into label/value rows with room to
           spare, so the touch target goes to the 2.75rem step of the control
           scale (rule 11 §G4). The desktop row keeps the 2rem step. */
        className="max-sm:h-11"
        disabled={!canPublish || isPending}
        {...(canPublish ? {} : { title: t('actions.publishBlocked') })}
        onClick={() => {
          onRequest('publish');
        }}
      >
        {t('actions.publish')}
      </Button>
      <Button
        size="sm"
        variant={isPublished ? 'outline' : 'destructive'}
        className="max-sm:h-11"
        disabled={!canSecond || isPending}
        {...(canSecond
          ? {}
          : {
              title: isPublished ? t('actions.unpublishBlocked') : t('actions.rejectBlocked'),
            })}
        onClick={() => {
          onRequest(secondAction);
        }}
      >
        {isPublished ? t('actions.unpublish') : t('actions.reject')}
      </Button>
    </ActionsCell>
  );
}
