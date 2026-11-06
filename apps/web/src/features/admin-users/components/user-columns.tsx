import type { TFunction } from 'i18next';

import { deskLabel } from '@/features/admin-users/components/user-desk';
import { UserRoleBadge } from '@/features/admin-users/components/user-role-badge';
import { UserStatusChips } from '@/features/admin-users/components/user-status-chips';
import { formatDateTime } from '@/features/admin-users/format';
import type { AdminUserSummary } from '@/features/admin-users/types';
import {
  ActionsCell,
  BooleanCell,
  Button,
  DateTimeCell,
  IdentityCell,
  TextCell,
  type DataTableColumn,
} from '@/shared/ui';

export interface UserColumnsOptions {
  t: TFunction<'adminUsers'>;
  language: string;
  /** `?user=<uuid>` with the current filters kept. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  onOpen: (user: AdminUserSummary) => void;
}

/**
 * The columns of plan/04 §5.3, in reading order. No column is `sortable`: the
 * list endpoint takes no `sortBy` (it is always newest first), and a sortable
 * header the API ignores is a button that lies. The phone column is the masked
 * value from the server; there is deliberately no reveal button on the list.
 */
export function buildUserColumns(options: UserColumnsOptions): DataTableColumn<AdminUserSummary>[] {
  const { t, language, linkTo, onOpen } = options;

  return [
    {
      id: 'user',
      header: t('columns.user'),
      kind: 'identity',
      hideable: false,
      cell: (row) => (
        <IdentityCell to={linkTo({ user: row.id })} primary={row.fullName} secondary={row.email} />
      ),
    },
    {
      id: 'role',
      header: t('columns.role'),
      kind: 'badge',
      cell: (row) => (
        <div className="space-y-1">
          <UserRoleBadge role={row.role} />
          {deskLabel(t, row) === null ? null : (
            <p className="text-muted-foreground text-caption">{deskLabel(t, row)}</p>
          )}
        </div>
      ),
    },
    {
      id: 'vendor',
      header: t('columns.vendor'),
      priority: 2,
      cell: (row) => <TextCell value={row.vendorName} />,
    },
    {
      id: 'phone',
      header: t('columns.phone'),
      kind: 'code',
      priority: 2,
      cell: (row) => <TextCell value={row.phoneMasked} />,
    },
    {
      id: 'emailVerified',
      header: t('columns.emailVerified'),
      kind: 'boolean',
      priority: 3,
      cell: (row) => <BooleanCell value={row.isEmailVerified} label={t('columns.emailVerified')} />,
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      cell: (row) => <UserStatusChips isActive={row.isActive} deletedAt={row.deletedAt} />,
    },
    {
      id: 'createdAt',
      header: t('columns.createdAt'),
      kind: 'datetime',
      priority: 3,
      cell: (row) => <DateTimeCell value={formatDateTime(language, row.createdAt)} />,
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <ActionsCell>
          <Button
            size="sm"
            variant="outline"
            aria-label={t('actions.openFor', { name: row.fullName })}
            onClick={() => {
              onOpen(row);
            }}
          >
            {t('actions.open')}
          </Button>
        </ActionsCell>
      ),
    },
  ];
}
