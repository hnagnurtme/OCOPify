import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';

import { VendorStatusChip } from '@/features/admin-vendors/components/vendor-status-chip';
import { formatDateTime } from '@/features/admin-vendors/format';
import type { AdminVendor } from '@/features/admin-vendors/types';
import {
  ActionsCell,
  BooleanCell,
  Button,
  buttonVariants,
  CanAction,
  CodeCell,
  DateTimeCell,
  IdentityCell,
  NumberCell,
  TextCell,
  type DataTableColumn,
} from '@/shared/ui';

export interface VendorColumnsOptions {
  t: TFunction<'adminVendors'>;
  language: string;
  /** `?…` that opens the panel for `id`, keeping every other parameter. */
  detailLink: (id: string) => string;
  onChangeOperation: (vendor: AdminVendor) => void;
  onChangeFeatured: (vendor: AdminVendor) => void;
}

/**
 * Ten columns in the order of plan/03 §5.2. None is `sortable`: the list
 * endpoint's schema has no `sortBy` and is `.strict()`, so a sortable header
 * would be a button that earns a 400.
 */
export function buildVendorColumns(options: VendorColumnsOptions): DataTableColumn<AdminVendor>[] {
  const { t, language, detailLink, onChangeOperation, onChangeFeatured } = options;

  return [
    {
      id: 'vendor',
      header: t('columns.vendor'),
      kind: 'identity',
      width: 'lg',
      hideable: false,
      // A real link, not `onRowClick`: it is reachable with Tab and opens with Enter.
      cell: (row) => (
        <IdentityCell
          to={detailLink(row.id)}
          primary={row.displayName ?? row.name}
          secondary={row.slug}
        />
      ),
    },
    {
      id: 'operationalStatus',
      header: t('columns.operationalStatus'),
      kind: 'status',
      width: 'sm',
      cell: (row) => <VendorStatusChip status={row.operationalStatus} />,
    },
    {
      id: 'isActive',
      header: t('columns.isActive'),
      kind: 'boolean',
      width: 'xs',
      cell: (row) => <BooleanCell value={row.isActive} label={t('columns.isActive')} />,
    },
    {
      id: 'isFeatured',
      header: t('columns.isFeatured'),
      kind: 'boolean',
      width: 'xs',
      priority: 2,
      cell: (row) => <BooleanCell value={row.isFeatured} label={t('columns.isFeatured')} />,
    },
    {
      id: 'featuredSortOrder',
      header: t('columns.featuredSortOrder'),
      kind: 'number',
      width: 'xs',
      priority: 3,
      // A sort position, printed raw: a thousands separator on it would be wrong.
      cell: (row) => <NumberCell value={row.featuredSortOrder} />,
    },
    {
      id: 'location',
      header: t('columns.location'),
      kind: 'text',
      width: 'md',
      priority: 2,
      cell: (row) => <TextCell value={row.location?.provinceName ?? row.addressProvince} />,
    },
    {
      id: 'taxId',
      header: t('columns.taxId'),
      kind: 'code',
      width: 'sm',
      priority: 3,
      cell: (row) => <CodeCell value={row.taxId} />,
    },
    {
      id: 'hotline',
      header: t('columns.hotline'),
      kind: 'text',
      width: 'sm',
      priority: 3,
      cell: (row) => <TextCell value={row.hotline} />,
    },
    {
      id: 'createdAt',
      header: t('columns.createdAt'),
      kind: 'datetime',
      width: 'sm',
      priority: 2,
      cell: (row) => <DateTimeCell value={formatDateTime(language, row.createdAt)} />,
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      width: 'sm',
      hideable: false,
      cell: (row) => (
        <ActionsCell>
          <Link
            to={detailLink(row.id)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            {t('actions.view')}
          </Link>
          <CanAction I="manage" a="Vendor">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChangeOperation(row);
              }}
            >
              {t('actions.changeOperation')}
            </Button>
          </CanAction>
          <CanAction I="manage" a="Vendor">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChangeFeatured(row);
              }}
            >
              {t('actions.changeFeatured')}
            </Button>
          </CanAction>
        </ActionsCell>
      ),
    },
  ];
}
