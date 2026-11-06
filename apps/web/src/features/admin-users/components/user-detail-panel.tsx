import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdminUser } from '@/features/admin-users/api/use-admin-users';
import { useTriggerPasswordReset } from '@/features/admin-users/api/use-user-actions';
import { DeskDialog } from '@/features/admin-users/components/desk-dialog';
import { RevealablePhone } from '@/features/admin-users/components/revealable-phone';
import { RoleDialog } from '@/features/admin-users/components/role-dialog';
import { StatusDialog } from '@/features/admin-users/components/status-dialog';
import { deskLabel } from '@/features/admin-users/components/user-desk';
import { UserRoleBadge } from '@/features/admin-users/components/user-role-badge';
import { UserStatusChips } from '@/features/admin-users/components/user-status-chips';
import { formatDateTime } from '@/features/admin-users/format';
import { isAssignableRole } from '@/features/admin-users/types';
import {
  Alert,
  Button,
  CanAction,
  ConfirmDialog,
  DataList,
  ErrorState,
  SidePanel,
  Skeleton,
  StatusChip,
  useToast,
  type DataListEntry,
} from '@/shared/ui';

type PanelDialog = 'status' | 'role' | 'desk' | 'password-reset';

export interface UserDetailPanelProps {
  userId: string;
  /** The signed-in admin: the server refuses self-actions, so the buttons stay off. */
  selfId: string | null;
  onClose: () => void;
}

/**
 * The detail of one user in a `SidePanel` (plan/04 §5.4): read-only attributes,
 * shop memberships, and the three reversible actions. The panel is opened by
 * `?user=<uuid>`; closing hands focus back to the link or button that opened it.
 */
export function UserDetailPanel({ userId, selfId, onClose }: UserDetailPanelProps) {
  const { t, i18n } = useTranslation('adminUsers');
  const { showToast } = useToast();
  const query = useAdminUser(userId);
  const passwordReset = useTriggerPasswordReset();
  const [dialog, setDialog] = useState<PanelDialog | null>(null);
  const user = query.data;
  const isSelf = user?.id === selfId;
  const isDeleted = user !== undefined && user.deletedAt !== null;

  function saved(message: string) {
    showToast({ type: 'success', message });
    setDialog(null);
  }

  function confirmPasswordReset(name: string) {
    passwordReset.mutate(userId, {
      // Same words whether or not the account can receive mail (rule 07 §D5).
      onSuccess: () => {
        saved(t('passwordReset.toast', { name }));
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
        setDialog(null);
      },
    });
  }

  const selfReason = isSelf ? t('actions.selfBlocked') : undefined;

  const entries: DataListEntry[] =
    user === undefined
      ? []
      : [
          { id: 'email', label: t('detail.email'), value: user.email },
          {
            id: 'phone',
            label: t('detail.phone'),
            value: <RevealablePhone key={user.id} userId={user.id} masked={user.phoneMasked} />,
          },
          { id: 'role', label: t('detail.role'), value: <UserRoleBadge role={user.role} /> },
          {
            /* Only a platform admin has a desk to change (DR-0049). */
            id: 'desk',
            label: t('detail.desk'),
            value:
              user.role === 'PLATFORM_ADMIN' && !isDeleted ? (
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>{deskLabel(t, user)}</span>
                  <CanAction I="manage" a="User" mode="disable" reason={t('actions.forbidden')}>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isSelf}
                      title={selfReason}
                      onClick={() => {
                        setDialog('desk');
                      }}
                    >
                      {t('deskDialog.action')}
                    </Button>
                  </CanAction>
                </span>
              ) : (
                deskLabel(t, user)
              ),
          },
          { id: 'vendor', label: t('detail.vendor'), value: user.vendorName },
          {
            id: 'verified',
            label: t('detail.emailVerified'),
            value: t(user.isEmailVerified ? 'detail.yes' : 'detail.no'),
          },
          {
            id: 'status',
            label: t('detail.status'),
            value: <UserStatusChips isActive={user.isActive} deletedAt={user.deletedAt} />,
          },
          {
            id: 'createdAt',
            label: t('detail.createdAt'),
            value: formatDateTime(i18n.language, user.createdAt),
          },
          {
            id: 'updatedAt',
            label: t('detail.updatedAt'),
            value: formatDateTime(i18n.language, user.updatedAt),
          },
        ];

  const roleBlockedReason =
    user !== undefined && !isAssignableRole(user.role) ? t('role.vendorRoleBlocked') : undefined;

  return (
    <>
      <SidePanel
        title={user?.fullName ?? t('detail.loadingTitle')}
        description={t('detail.description')}
        closeLabel={t('actions.close')}
        onClose={onClose}
        footer={
          user === undefined || isDeleted ? undefined : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <CanAction I="manage" a="User" mode="disable" reason={t('actions.forbidden')}>
                <Button
                  variant="outline"
                  disabled={passwordReset.isPending}
                  onClick={() => {
                    setDialog('password-reset');
                  }}
                >
                  {t('passwordReset.action')}
                </Button>
              </CanAction>
              <CanAction I="manage" a="User" mode="disable" reason={t('actions.forbidden')}>
                <Button
                  variant="outline"
                  disabled={isSelf || roleBlockedReason !== undefined}
                  title={selfReason ?? roleBlockedReason}
                  onClick={() => {
                    setDialog('role');
                  }}
                >
                  {t('role.action')}
                </Button>
              </CanAction>
              <CanAction I="manage" a="User" mode="disable" reason={t('actions.forbidden')}>
                <Button
                  variant={user.isActive ? 'destructive' : 'primary'}
                  disabled={isSelf && user.isActive}
                  title={isSelf && user.isActive ? selfReason : undefined}
                  onClick={() => {
                    setDialog('status');
                  }}
                >
                  {t(user.isActive ? 'status.deactivateAction' : 'status.activateAction')}
                </Button>
              </CanAction>
            </div>
          )
        }
      >
        {query.isError ? (
          <ErrorState
            isInline
            title={t('detail.errorTitle')}
            description={t('detail.errorDescription')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void query.refetch();
                }}
              >
                {t('actions.retry')}
              </Button>
            }
          />
        ) : user === undefined ? (
          <div aria-busy="true" className="space-y-3">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : (
          <div className="space-y-6">
            {isDeleted ? <Alert tone="warning">{t('detail.deletedNotice')}</Alert> : null}
            {roleBlockedReason === undefined || isDeleted ? null : (
              <Alert tone="info">{roleBlockedReason}</Alert>
            )}

            <DataList entries={entries} fallback={t('detail.none')} />

            <section aria-labelledby="user-memberships-heading" className="space-y-2">
              <h3 id="user-memberships-heading" className="text-foreground text-body font-semibold">
                {t('detail.memberships')}
              </h3>
              {user.memberships.length === 0 ? (
                <p className="text-muted-foreground text-label">{t('detail.noMemberships')}</p>
              ) : (
                <ul className="divide-border divide-y">
                  {user.memberships.map((membership) => (
                    <li
                      key={membership.vendorId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span className="text-foreground text-body">{membership.vendorName}</span>
                      <span className="inline-flex items-center gap-1">
                        <StatusChip
                          tone="neutral"
                          label={t(`membership.role.${membership.role}`)}
                        />
                        <StatusChip
                          tone={membership.status === 'ACTIVE' ? 'success' : 'neutral'}
                          label={t(`membership.status.${membership.status}`)}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </SidePanel>

      {user !== undefined && dialog === 'status' ? (
        <StatusDialog
          user={user}
          onClose={() => {
            setDialog(null);
          }}
          onSaved={saved}
        />
      ) : null}

      {user !== undefined && dialog === 'role' && isAssignableRole(user.role) ? (
        <RoleDialog
          user={user}
          currentRole={user.role}
          onClose={() => {
            setDialog(null);
          }}
          onSaved={saved}
        />
      ) : null}

      {user !== undefined && dialog === 'desk' && user.role === 'PLATFORM_ADMIN' ? (
        <DeskDialog
          user={user}
          onClose={() => {
            setDialog(null);
          }}
          onSaved={saved}
        />
      ) : null}

      {user !== undefined && dialog === 'password-reset' ? (
        <ConfirmDialog
          tone="default"
          title={t('passwordReset.title')}
          message={t('passwordReset.message', { name: user.fullName })}
          confirmLabel={t('passwordReset.confirm')}
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          isPending={passwordReset.isPending}
          onConfirm={() => {
            confirmPasswordReset(user.fullName);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </>
  );
}
