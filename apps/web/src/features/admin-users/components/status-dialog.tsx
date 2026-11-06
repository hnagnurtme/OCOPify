import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdateUserStatus } from '@/features/admin-users/api/use-user-actions';
import { ReasonField, reasonRules } from '@/features/admin-users/components/reason-field';
import type { AdminUserDetail } from '@/features/admin-users/types';
import { Alert, Button, Dialog, Stack } from '@/shared/ui';

interface StatusValues {
  reason: string;
}

export interface StatusDialogProps {
  user: AdminUserDetail;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Deactivate or reactivate. Deactivating blocks sign-in and ends every session
 * of the user in the same transaction (DR-0011 Q-U6), so the dialog says so
 * before it asks for the reason; the dialog itself is the confirmation step.
 */
export function StatusDialog({ user, onClose, onSaved }: StatusDialogProps) {
  const { t } = useTranslation('adminUsers');
  const update = useUpdateUserStatus();
  const formId = useId();
  const nextActive = !user.isActive;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StatusValues>({ defaultValues: { reason: '' } });

  async function onSubmit(values: StatusValues): Promise<void> {
    try {
      await update.mutateAsync({
        id: user.id,
        body: { isActive: nextActive, reason: values.reason.trim() },
      });
      onSaved(
        t(nextActive ? 'status.toast.activated' : 'status.toast.deactivated', {
          name: user.fullName,
        }),
      );
    } catch {
      // The message is on `update.error` and rendered above the form.
    }
  }

  return (
    <Dialog
      title={t(nextActive ? 'status.activateTitle' : 'status.deactivateTitle')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={nextActive ? 'primary' : 'destructive'}
            isLoading={update.isPending}
          >
            {t(nextActive ? 'status.activateConfirm' : 'status.deactivateConfirm')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="normal">
          {update.error === null ? null : <Alert tone="danger">{update.error.message}</Alert>}
          <Alert tone={nextActive ? 'info' : 'warning'}>
            {t(nextActive ? 'status.activateEffect' : 'status.deactivateEffect', {
              name: user.fullName,
            })}
          </Alert>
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
