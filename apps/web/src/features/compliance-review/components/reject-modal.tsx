import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRejectApplication } from '@/features/compliance-review/api/use-review-actions';
import {
  REJECT_REASON_CODES,
  composeRejectReason,
  isRejectReasonComplete,
  toRejectReasonCode,
} from '@/features/compliance-review/reject-reasons';
import { Alert, Button, Dialog, Select, Textarea, useToast } from '@/shared/ui';

const MAX_DETAIL_LENGTH = 900;

/**
 * Rejection (Figma `226:13721`): a reason from the dropdown, an optional
 * detail, and the warning that it is final, always on screen.
 *
 * `REJECTED` is terminal in the state machine. Figma puts the warning at the
 * top of the one step instead of a second confirm step (DR-0044 Lệch); the
 * submit stays disabled until a reason is chosen.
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

  const [codeValue, setCodeValue] = useState('');
  const [detail, setDetail] = useState('');

  const code = toRejectReasonCode(codeValue);
  const isComplete = isRejectReasonComplete(code, detail);
  const needsDetail = code === 'OTHER' && !isComplete && detail !== '';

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
            {t('reject.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={!isComplete}
            isLoading={reject.isPending}
            onClick={() => {
              if (code === undefined) return;
              reject.mutate(
                { reason: composeRejectReason(t(`reject.codes.${code}`), detail) },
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
        </>
      }
    >
      <div className="space-y-4">
        <Alert tone="danger">{t('reject.warning')}</Alert>

        <Select
          label={t('reject.codeLabel')}
          isRequired
          value={codeValue}
          placeholder={t('reject.codePlaceholder')}
          options={REJECT_REASON_CODES.map((candidate) => ({
            value: candidate,
            label: t(`reject.codes.${candidate}`),
          }))}
          onChange={(event) => {
            setCodeValue(event.target.value);
          }}
        />

        <Textarea
          label={t('reject.detailLabel')}
          placeholder={t('reject.detailPlaceholder')}
          rows={4}
          maxLength={MAX_DETAIL_LENGTH}
          value={detail}
          {...(needsDetail ? { error: t('reject.detailRequired') } : {})}
          onChange={(event) => {
            setDetail(event.target.value);
          }}
        />
      </div>
    </Dialog>
  );
}
