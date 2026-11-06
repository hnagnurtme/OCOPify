import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdateUserRole } from '@/features/admin-users/api/use-user-actions';
import { ReasonField, reasonRules } from '@/features/admin-users/components/reason-field';
import {
  ASSIGNABLE_ROLES,
  type AdminUserDetail,
  type AssignableRole,
} from '@/features/admin-users/types';
import { Alert, Button, Dialog, Select, Stack } from '@/shared/ui';

interface RoleValues {
  role: AssignableRole;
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
 * the user, which the dialog states; promoting makes a full platform admin.
 */
export function RoleDialog({ user, currentRole, onClose, onSaved }: RoleDialogProps) {
  const { t } = useTranslation('adminUsers');
  const update = useUpdateUserRole();
  const formId = useId();
  const options = ASSIGNABLE_ROLES.filter((role) => role !== currentRole);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RoleValues>({ defaultValues: { role: options[0] ?? currentRole, reason: '' } });
  const target = watch('role');

  async function onSubmit(values: RoleValues): Promise<void> {
    try {
      await update.mutateAsync({
        id: user.id,
        body: { role: values.role, reason: values.reason.trim() },
      });
      onSaved(t('role.toast.changed', { name: user.fullName, role: t(`role.${values.role}`) }));
    } catch {
      // The message is on `update.error` and rendered above the form.
    }
  }

  return (
    <Dialog
      title={t('role.dialogTitle')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" form={formId} isLoading={update.isPending}>
            {t('role.confirm')}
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
          <p className="text-muted-foreground text-body">
            {t('role.current', { name: user.fullName, role: t(`role.${currentRole}`) })}
          </p>
          <Select
            label={t('role.newRole')}
            options={options.map((role) => ({ value: role, label: t(`role.${role}`) }))}
            disabled={update.isPending}
            {...register('role')}
          />
          <Alert tone="warning">
            {t(target === 'PLATFORM_ADMIN' ? 'role.promoteEffect' : 'role.demoteEffect')}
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
