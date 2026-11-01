import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/features/admin-operations/format';
import type { ActiveSuspension } from '@/features/admin-operations/types';
import { Alert, Button, DataList, Dialog, Stack, Textarea } from '@/shared/ui';

/** Same ceiling as `LiftVendorSuspensionSchema.note` on the API. */
const MAX_NOTE_LENGTH = 1000;

export interface LiftSuspensionDialogProps {
  vendorName: string;
  suspension: ActiveSuspension;
  isPending: boolean;
  errorMessage: string | undefined;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}

/**
 * "Gỡ khoá" — Figma draws no lift dialog; this one follows the lock dialog's
 * frame. It says up front what the API does: the lift always stands, while
 * reopening depends on the shop meeting every selling condition, and a shop
 * that does not stays "Tạm ngừng" (plan/09 §3.3).
 */
export function LiftSuspensionDialog({
  vendorName,
  suspension,
  isPending,
  errorMessage,
  onCancel,
  onConfirm,
}: LiftSuspensionDialogProps) {
  const { t, i18n } = useTranslation('adminOperations');
  const [note, setNote] = useState('');

  return (
    <Dialog
      title={t('lift.title')}
      closeLabel={t('actions.close')}
      onClose={onCancel}
      width="sm"
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('actions.cancel')}
          </Button>
          <Button
            onClick={() => {
              onConfirm(note.trim());
            }}
            isLoading={isPending}
          >
            {t('lift.confirm')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <DataList
          entries={[
            { id: 'vendor', label: t('lift.vendor'), value: vendorName },
            {
              id: 'startsAt',
              label: t('lift.startsAt'),
              value: formatDateTime(i18n.language, suspension.startsAt),
            },
            {
              id: 'minLiftedAt',
              label: t('lift.minLiftedAt'),
              value: formatDateTime(i18n.language, suspension.minLiftedAt),
            },
          ]}
        />

        <p className="text-muted-foreground text-body leading-relaxed">{t('lift.body')}</p>

        <Textarea
          label={t('lift.noteLabel')}
          placeholder={t('lift.notePlaceholder')}
          value={note}
          maxLength={MAX_NOTE_LENGTH}
          disabled={isPending}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />

        {errorMessage === undefined ? null : <Alert tone="danger">{errorMessage}</Alert>}
      </Stack>
    </Dialog>
  );
}
