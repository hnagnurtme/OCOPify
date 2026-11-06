import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdateUserDesk } from '@/features/admin-users/api/use-user-actions';
import {
  DeskChoiceField,
  FullAdminWarning,
  deskChoiceRules,
  toDeskChoice,
  type DeskChoiceValue,
} from '@/features/admin-users/components/desk-choice';
import { ReasonField, reasonRules } from '@/features/admin-users/components/reason-field';
import { deskLabel } from '@/features/admin-users/components/user-desk';
import { toWireDesk, type AdminUserDetail } from '@/features/admin-users/types';
import { Alert, Button, Dialog, Stack } from '@/shared/ui';

interface DeskValues {
  desk: DeskChoiceValue;
  reason: string;
}

export interface DeskDialogProps {
  /** Only ever opened for a `PLATFORM_ADMIN`; the server answers 422 otherwise. */
  user: AdminUserDetail;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Moves a platform admin to another desk or to the full admin (DR-0049).
 * The ability is built from the desk, so saving ends every session of the user,
 * which the dialog states. Choosing the full admin adds a second confirm step.
 */
export function DeskDialog({ user, onClose, onSaved }: DeskDialogProps) {
  const { t } = useTranslation('adminUsers');
  const update = useUpdateUserDesk();
  const formId = useId();
  const [confirming, setConfirming] = useState<DeskValues | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DeskValues>({ defaultValues: { desk: '', reason: '' } });

  async function send(values: DeskValues): Promise<void> {
    const desk = toDeskChoice(values.desk);
    if (desk === undefined) return;
    try {
      await update.mutateAsync({
        id: user.id,
        body: { platformDesk: toWireDesk(desk), reason: values.reason.trim() },
      });
      onSaved(t('deskDialog.toast', { name: user.fullName, desk: t(`desk.${desk}`) }));
    } catch {
      // The message is on `update.error` and rendered above the form.
      setConfirming(null);
    }
  }

  async function onSubmit(values: DeskValues): Promise<void> {
    if (values.desk === 'FULL') {
      setConfirming(values);
      return;
    }
    await send(values);
  }

  return (
    <Dialog
      title={t('deskDialog.title')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      closeOnOverlayClick={false}
      footer={
        confirming === null ? (
          <>
            <Button variant="outline" onClick={onClose} disabled={update.isPending}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" form={formId} isLoading={update.isPending}>
              {t('deskDialog.confirm')}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="outline"
              onClick={() => {
                setConfirming(null);
              }}
              disabled={update.isPending}
            >
              {t('deskChoice.back')}
            </Button>
            <Button
              isLoading={update.isPending}
              onClick={() => {
                void send(confirming);
              }}
            >
              {t('deskChoice.fullConfirmAction')}
            </Button>
          </>
        )
      }
    >
      {confirming === null ? null : (
        <Stack gap="normal">
          {update.error === null ? null : <Alert tone="danger">{update.error.message}</Alert>}
          <FullAdminWarning />
        </Stack>
      )}
      <form
        id={formId}
        hidden={confirming !== null}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="normal">
          {update.error === null ? null : <Alert tone="danger">{update.error.message}</Alert>}
          <p className="text-muted-foreground text-body">
            {t('deskDialog.current', { name: user.fullName, desk: deskLabel(t, user) })}
          </p>
          <DeskChoiceField
            registration={register('desk', deskChoiceRules(t('deskChoice.required')))}
            error={errors.desk?.message}
            isDisabled={update.isPending}
          />
          <Alert tone="warning">{t('deskDialog.effect')}</Alert>
          <ReasonField
            registration={register('reason', reasonRules(t('reason.tooShort')))}
            error={errors.reason?.message}
            isDisabled={update.isPending}
          />
        </Stack>
      </form>
    </Dialog>
  );
}
