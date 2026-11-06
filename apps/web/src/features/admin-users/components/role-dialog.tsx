import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdateUserRole } from '@/features/admin-users/api/use-user-actions';
import {
  DeskChoiceField,
  FullAdminWarning,
  deskChoiceRules,
  toDeskChoice,
  type DeskChoiceValue,
} from '@/features/admin-users/components/desk-choice';
import { ReasonField, reasonRules } from '@/features/admin-users/components/reason-field';
import {
  ASSIGNABLE_ROLES,
  type AdminUserDetail,
  type AssignableRole,
  toWireDesk,
} from '@/features/admin-users/types';
import { Alert, Button, Dialog, Select, Stack } from '@/shared/ui';

interface RoleValues {
  role: AssignableRole;
  desk: DeskChoiceValue;
  reason: string;
}

export interface RoleDialogProps {
  user: AdminUserDetail;
  /** Only ever opened for a user whose current role is one of `ASSIGNABLE_ROLES`. */
  currentRole: AssignableRole;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Change role between Customer and Platform admin only (DR-0011 Q-U2): both
 * carry no shop, so one column changes and no `vendor_memberships` row is
 * involved. The Select lists the other role alone. Saving ends every session of
 * the user, which the dialog states. Promoting needs a desk chosen with nothing
 * preselected, and choosing the full admin adds a second confirm step (DR-0049).
 */
export function RoleDialog({ user, currentRole, onClose, onSaved }: RoleDialogProps) {
  const { t } = useTranslation('adminUsers');
  const update = useUpdateUserRole();
  const formId = useId();
  const [confirming, setConfirming] = useState<RoleValues | null>(null);
  const options = ASSIGNABLE_ROLES.filter((role) => role !== currentRole);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RoleValues>({
    defaultValues: { role: options[0] ?? currentRole, desk: '', reason: '' },
  });
  const target = watch('role');
  const isPromotion = target === 'PLATFORM_ADMIN';

  async function send(values: RoleValues): Promise<void> {
    const desk = toDeskChoice(values.desk);
    try {
      await update.mutateAsync({
        id: user.id,
        body:
          values.role === 'PLATFORM_ADMIN' && desk !== undefined
            ? { role: values.role, platformDesk: toWireDesk(desk), reason: values.reason.trim() }
            : { role: values.role, reason: values.reason.trim() },
      });
      onSaved(t('role.toast.changed', { name: user.fullName, role: t(`role.${values.role}`) }));
    } catch {
      // The message is on `update.error` and rendered above the form.
      setConfirming(null);
    }
  }

  async function onSubmit(values: RoleValues): Promise<void> {
    if (values.role === 'PLATFORM_ADMIN' && values.desk === 'FULL') {
      setConfirming(values);
      return;
    }
    await send(values);
  }

  return (
    <Dialog
      title={t('role.dialogTitle')}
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
              {t('role.confirm')}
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
            {t('role.current', { name: user.fullName, role: t(`role.${currentRole}`) })}
          </p>
          <Select
            label={t('role.newRole')}
            options={options.map((role) => ({ value: role, label: t(`role.${role}`) }))}
            disabled={update.isPending}
            {...register('role')}
          />
          {isPromotion ? (
            <DeskChoiceField
              registration={register('desk', deskChoiceRules(t('deskChoice.required')))}
              error={errors.desk?.message}
              isDisabled={update.isPending}
            />
          ) : null}
          <Alert tone="warning">
            {t(isPromotion ? 'role.promoteEffect' : 'role.demoteEffect')}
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
