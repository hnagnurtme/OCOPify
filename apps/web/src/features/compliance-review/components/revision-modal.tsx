import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { VENDOR_APPLICATION_STEPS } from '@repo/shared-types';

import { useRequestInfo } from '@/features/compliance-review/api/use-review-actions';
import { cn } from '@/lib/utils';
import { Button, CheckboxField, Dialog, Textarea, useToast } from '@/shared/ui';

/**
 * The wizard has two fields for one choice (`bankCode` picks, `bankName` is the
 * label saved from it). The admin sees one "Ngân hàng" tick; it flags both.
 */
const FIELD_ALIASES: Readonly<Record<string, string>> = { bankName: 'bankCode' };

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
  const selectedCount = fields.filter((field) => !(field in FIELD_ALIASES)).length;

  const toggleField = (field: string) => {
    const linked = [
      field,
      ...Object.keys(FIELD_ALIASES).filter((key) => FIELD_ALIASES[key] === field),
    ];
    setFields((current) =>
      current.includes(field)
        ? current.filter((entry) => !linked.includes(entry))
        : [...current, ...linked.filter((entry) => !current.includes(entry))],
    );
  };

  return (
    <Dialog
      title={t('revision.title')}
      closeLabel={t('close')}
      closeOnOverlayClick={false}
      width="lg"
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
          <legend className="mb-3 flex w-full items-baseline justify-between gap-2">
            <span className="text-label text-foreground font-semibold">
              {t('revision.fieldsLabel')}
            </span>
            <span className="text-caption text-muted-foreground" aria-live="polite">
              {t('revision.selectedCount', { count: selectedCount })}
            </span>
          </legend>

          <div className="space-y-4">
            {VENDOR_APPLICATION_STEPS.filter((step) => step.fields.length > 0).map((step) => (
              <section key={step.step}>
                <h3 className="text-caption text-muted-foreground mb-2 font-semibold uppercase">
                  {t(`steps.${step.key}`)}
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {step.fields
                    .filter((field) => !(field in FIELD_ALIASES))
                    .map((field) => {
                      const isChecked = fields.includes(field);
                      return (
                        <div
                          key={field}
                          className={cn(
                            'rounded-control border px-3 py-2 transition-colors',
                            isChecked
                              ? 'border-primary bg-primary/10'
                              : 'border-border hover:bg-muted',
                          )}
                        >
                          <CheckboxField
                            id={`revision-field-${field}`}
                            label={t(`fieldNames.${field}`)}
                            checked={isChecked}
                            onChange={() => {
                              toggleField(field);
                            }}
                          />
                        </div>
                      );
                    })}
                </div>
              </section>
            ))}
          </div>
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
