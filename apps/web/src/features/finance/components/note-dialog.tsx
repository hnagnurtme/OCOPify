import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Dialog, Textarea } from '@/shared/ui';

const MIN_NOTE_LENGTH = 5;
const MAX_NOTE_LENGTH = 500;

export interface NoteDialogProps {
  title: string;
  description?: ReactNode;
  label: string;
  confirmLabel: string;
  tone?: 'primary' | 'destructive';
  /** `false` lets the note be empty (still capped). */
  isRequired?: boolean;
  isPending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}

/**
 * Every finance write that needs a reason — freeze (Q50), hold a payout line,
 * cancel a batch, dispute or waive a shipping difference, ignore a tax issue —
 * asks for it the same way: one textarea, at least five characters, the same
 * bound the API's DTO enforces.
 */
export function NoteDialog({
  title,
  description,
  label,
  confirmLabel,
  tone = 'primary',
  isRequired = true,
  isPending,
  onConfirm,
  onClose,
}: NoteDialogProps) {
  const { t } = useTranslation('finance');
  const [note, setNote] = useState('');
  const trimmed = note.trim();
  const isTooShort = isRequired
    ? trimmed.length < MIN_NOTE_LENGTH
    : trimmed.length > 0 && trimmed.length < MIN_NOTE_LENGTH;

  return (
    <Dialog
      title={title}
      closeLabel={t('common.close')}
      closeOnOverlayClick={false}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={tone}
            disabled={isTooShort}
            isLoading={isPending}
            onClick={() => {
              onConfirm(trimmed);
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {description === undefined ? null : (
          <div className="text-muted-foreground text-body">{description}</div>
        )}
        <Textarea
          label={label}
          rows={3}
          maxLength={MAX_NOTE_LENGTH}
          isRequired={isRequired}
          value={note}
          {...(isTooShort && note !== '' ? { error: t('common.noteTooShort') } : {})}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </div>
    </Dialog>
  );
}
