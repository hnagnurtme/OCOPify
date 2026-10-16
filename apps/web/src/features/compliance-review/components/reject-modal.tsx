import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRejectApplication } from '@/features/compliance-review/api/use-review-actions';
import { Alert, Button, Dialog, Textarea, useToast } from '@/shared/ui';

const MIN_REASON_LENGTH = 5;
const MAX_REASON_LENGTH = 1000;

/**
 * Rejection, with the reason that goes into the applicant's email.
 *
 * `REJECTED` is terminal in the state machine, so this asks twice: the textarea,
 * then a confirm step. A misplaced click here ends a cooperative's application
 * with no way back through the interface.
 */
export function RejectModal({
  applicationId,
  onClose,
}: {
  applicationId: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation('compliance');
  const { showToast } = useToast();
  const reject = useRejectApplication(applicationId);

  const [reason, setReason] = useState('');
  const [isConfirming, setConfirming] = useState(false);

  const isTooShort = reason.trim().length < MIN_REASON_LENGTH;

  return (
    <Dialog
      title={t('reject.title')}
      closeLabel={t('close')}
      /* The scrim does not close it: a typed reason is work, and losing it to a
         stray click means typing it again. */
      closeOnOverlayClick={false}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          {isConfirming ? (
            <Button
              variant="destructive"
              isLoading={reject.isPending}
              onClick={() => {
                reject.mutate(
                  { reason: reason.trim() },
                  {
                    onSuccess: () => {
                      showToast({ type: 'success', message: t('toasts.rejected') });
                      onClose();
                    },
                  },
                );
              }}
            >
              {t('reject.confirm')}
            </Button>
          ) : (
            <Button
              variant="destructive"
              disabled={isTooShort}
              onClick={() => {
                setConfirming(true);
              }}
            >
              {t('reject.submit')}
            </Button>
          )}
        </>
      }
    >
      {isConfirming ? (
        <Alert tone="danger">{t('reject.confirmHint')}</Alert>
      ) : (
        <Textarea
          label={t('reject.reasonLabel')}
          rows={4}
          maxLength={MAX_REASON_LENGTH}
          value={reason}
          {...(isTooShort && reason !== '' ? { error: t('reject.reasonTooShort') } : {})}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
      )}
    </Dialog>
  );
}
