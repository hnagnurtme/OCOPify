import { useTranslation } from 'react-i18next';

import {
  toProductStatus,
  isActionLegal,
  type AdminProductSummary,
} from '@/features/admin-products/types';
import { ActionsCell, Button } from '@/shared/ui';

export interface ProductRowActionsProps {
  row: AdminProductSummary;
  /** Opens the page's single `ConfirmDialog` for this row. */
  onRequest: (action: 'publish' | 'unpublish') => void;
  /** The row a request is in flight for, so only that one shows a spinner. */
  pendingId: string | undefined;
}

/**
 * The two actions `06_Information_Architecture_Screens.md` CỤM 3 màn 3 asks
 * for, on the row rather than inside the panel: triage means deciding per row
 * while scanning, and twenty rows behind a panel is forty extra clicks
 * (DR-0018, decision 7).
 *
 * Both buttons are always rendered and disabled with a reason when the status
 * does not allow the move. Hiding them would read as "this product has no
 * action available"; the server refuses the illegal move anyway, so letting the
 * click through would be promising something and then answering 409/422.
 */
export function ProductRowActions({ row, onRequest, pendingId }: ProductRowActionsProps) {
  const { t } = useTranslation('adminProducts');
  const status = toProductStatus(row.status);

  const canPublish = isActionLegal('publish', status);
  const canUnpublish = isActionLegal('unpublish', status);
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
        variant="outline"
        className="max-sm:h-11"
        disabled={!canUnpublish || isPending}
        {...(canUnpublish ? {} : { title: t('actions.unpublishBlocked') })}
        onClick={() => {
          onRequest('unpublish');
        }}
      >
        {t('actions.unpublish')}
      </Button>
    </ActionsCell>
  );
}
