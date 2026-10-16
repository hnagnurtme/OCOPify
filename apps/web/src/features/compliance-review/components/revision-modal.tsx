import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { VENDOR_APPLICATION_STEPS } from '@repo/shared-types';

import { useRequestInfo } from '@/features/compliance-review/api/use-review-actions';
import { Button, CheckboxField, Dialog, Textarea, useToast } from '@/shared/ui';

const MIN_MESSAGE_LENGTH = 5;
const MAX_MESSAGE_LENGTH = 1000;

/**
 * "Yêu cầu bổ sung": the message, and which fields the applicant must revisit.
 *
 * The field list comes from `VENDOR_APPLICATION_STEPS` — the same map the
 * wizard uses to highlight them. Sourcing it anywhere else is how a reviewer
 * flags a field the wizard never marks, leaving the applicant hunting across
 * four steps for something unmarked.
 */
export function RevisionModal({
  applicationId,
  onClose,
}: {
  applicationId: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation('compliance');
  const { showToast } = useToast();
  const requestInfo = useRequestInfo(applicationId);

  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<string[]>([]);

  const isTooShort = message.trim().length < MIN_MESSAGE_LENGTH;

  const toggleField = (field: string) => {
    setFields((current) =>
      current.includes(field) ? current.filter((entry) => entry !== field) : [...current, field],
    );
  };

  return (
    <Dialog
      title={t('revision.title')}
      closeLabel={t('close')}
      closeOnOverlayClick={false}
      width="md"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button
            disabled={isTooShort}
            isLoading={requestInfo.isPending}
            onClick={() => {
              requestInfo.mutate(
                {
                  message: message.trim(),
                  /*
                   * Omitted entirely when nothing is ticked, rather than sent
                   * as an empty array: an empty `fields` would make the wizard
                   * highlight nothing while claiming something was flagged.
                   */
                  ...(fields.length === 0 ? {} : { requestedChanges: { fields } }),
                },
                {
                  onSuccess: () => {
                    showToast({ type: 'success', message: t('toasts.infoRequested') });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('revision.submit')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Textarea
          label={t('revision.messageLabel')}
          rows={4}
          maxLength={MAX_MESSAGE_LENGTH}
          value={message}
          {...(isTooShort && message !== '' ? { error: t('revision.messageTooShort') } : {})}
          onChange={(event) => {
            setMessage(event.target.value);
          }}
        />

        <fieldset className="border-0 p-0">
          <legend className="text-label text-foreground mb-2 font-semibold">
            {t('revision.fieldsLabel')}
          </legend>

          {VENDOR_APPLICATION_STEPS.filter((step) => step.fields.length > 0).map((step) => (
            <section key={step.step} className="mb-3">
              <h3 className="text-caption text-muted-foreground mb-1">{t(`steps.${step.key}`)}</h3>
              <div className="space-y-1">
                {step.fields.map((field) => (
                  <CheckboxField
                    key={field}
                    label={t(`fieldNames.${field}`)}
                    checked={fields.includes(field)}
                    onChange={() => {
                      toggleField(field);
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
        </fieldset>
      </div>
    </Dialog>
  );
}
