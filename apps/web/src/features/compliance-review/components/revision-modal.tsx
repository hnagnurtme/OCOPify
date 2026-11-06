import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { VENDOR_APPLICATION_STEPS } from '@repo/shared-types';

import { useRequestInfo } from '@/features/compliance-review/api/use-review-actions';
import { Button, CheckboxField, Dialog, Textarea, useToast } from '@/shared/ui';

const MIN_MESSAGE_LENGTH = 5;
const MAX_MESSAGE_LENGTH = 1000;

/**
 * "Yêu cầu bổ sung hồ sơ" (Figma `226:15400`): which items the applicant must
 * fix, then the note that goes into their email.
 *
 * The ticks map to `requestedChanges.fields`, sourced from
 * `VENDOR_APPLICATION_STEPS` — the same map the wizard uses to highlight them.
 * Figma's free-text error lines would flag things the wizard never marks
 * (DR-0044 Lệch). Figma marks the list "(Bắt buộc)": at least one tick.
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
  const hasFields = fields.length > 0;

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
            {t('revision.cancel')}
          </Button>
          <Button
            disabled={isTooShort || !hasFields}
            isLoading={requestInfo.isPending}
            onClick={() => {
              requestInfo.mutate(
                { message: message.trim(), requestedChanges: { fields } },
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

        <Textarea
          label={t('revision.messageLabel')}
          placeholder={t('revision.messagePlaceholder')}
          rows={4}
          maxLength={MAX_MESSAGE_LENGTH}
          value={message}
          {...(isTooShort && message !== '' ? { error: t('revision.messageTooShort') } : {})}
          onChange={(event) => {
            setMessage(event.target.value);
          }}
        />
      </div>
    </Dialog>
  );
}
