import type { TFunction } from 'i18next';
import { Star } from 'lucide-react';

import { formatDate, formatPrice, shortId } from '@/features/admin-products/format';
import { toProductStatus, type AdminProductSummary } from '@/features/admin-products/types';
import {
  Badge,
  BooleanCell,
  CodeCell,
  DateTimeCell,
  EmptyCell,
  IdentityCell,
  NumberCell,
  StatusChip,
  TextCell,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

import { ProductRowActions } from './product-row-actions';

/**
 * One tone per state, decided once and matching the vendor surface: `PUBLISHED`
 * is the only green, because a draft and a product in review are both "not on
 * sale", and colouring them apart from each other matters less than colouring
 * both apart from the live one.
 */
const STATUS_TONE: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

export interface AdminProductColumnsOptions {
  t: TFunction<'adminProducts'>;
  language: string;
  /** Builds `?product=<id>` while keeping the current tab, page and search. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  onRequestAction: (row: AdminProductSummary, action: 'publish' | 'unpublish') => void;
  /** The row whose publication request is in flight, if any. */
  pendingId: string | undefined;
}

/**
 * The column set, built as a function so the page owns the dialog state the
 * action cells talk to. Column definitions stay with the page by design —
 * `DataTable` owns the markup and the six states, nothing else
 * (`docs/rules/11-ui-design-system.md` §D8).
 *
 * `sortable` is set on exactly the four columns whose `id` is a field
 * `QueryAdminProductsSchema` allow-lists and that this screen shows (`name`,
 * `priceMinor`, `stockQuantity`, `updatedAt`). The fifth allow-listed field,
 * `createdAt`, is the default order and has no column: a review queue is read
 * newest-first, which is an order rather than a value worth a column.
 */
export function buildAdminProductColumns({
  t,
  language,
  linkTo,
  onRequestAction,
  pendingId,
}: AdminProductColumnsOptions): readonly DataTableColumn<AdminProductSummary>[] {
  return [
    {
      id: 'name',
      header: t('columns.product'),
      width: 'fill',
      sortable: true,
      hideable: false,
      cell: (row) => (
        <IdentityCell to={linkTo({ product: row.id })} primary={row.name} secondary={row.slug} />
      ),
    },
    {
      id: 'vendorName',
      header: t('columns.vendor'),
      /*
       * A moderation queue spanning every shop answers "whose is this?" before
       * anything else, so this column never prints a bare UUID: when the join
       * found no display name it says so in words and offers the first segment
       * of the id as a handle (DR-0018, decision 6).
       */
      cell: (row) =>
        row.vendorName === null ? (
          <div className="min-w-0 space-y-1">
            <p className="text-muted-foreground">{t('vendor.unnamed')}</p>
            <CodeCell value={shortId(row.vendorId)} />
          </div>
        ) : (
          <TextCell value={row.vendorName} />
        ),
    },
    {
      id: 'categoryName',
      header: t('columns.category'),
      priority: 2,
      cell: (row) => <TextCell value={row.categoryName} />,
    },
    {
      id: 'starRating',
      header: t('columns.ocop'),
      kind: 'badge',
      priority: 2,
      cell: (row) =>
        row.starRating === null ? (
          <EmptyCell />
        ) : (
          <Badge tone="warning">
            <Star className="text-ocop-star size-4" aria-hidden="true" />
            {t('ocop.stars', { count: row.starRating })}
          </Badge>
        ),
    },
    {
      id: 'priceMinor',
      header: t('columns.price'),
      kind: 'number',
      sortable: true,
      cell: (row) => {
        const price = formatPrice(language, row.priceMinor);
        return price === null ? <EmptyCell /> : <span className="tabular-nums">{price}</span>;
      },
    },
    {
      id: 'stockQuantity',
      header: t('columns.stock'),
      kind: 'number',
      sortable: true,
      cell: (row) => <NumberCell value={row.stockQuantity} />,
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => {
        const status = toProductStatus(row.status);
        return (
          <StatusChip
            tone={status === null ? 'neutral' : (STATUS_TONE[status] ?? 'neutral')}
            label={status === null ? t('status.unknown') : t(`status.${status}`)}
          />
        );
      },
    },
    {
      id: 'isFeatured',
      header: t('columns.featured'),
      kind: 'boolean',
      priority: 3,
      cell: (row) => <BooleanCell value={row.isFeatured} label={t('columns.featured')} />,
    },
    {
      id: 'updatedAt',
      header: t('columns.updated'),
      kind: 'datetime',
      sortable: true,
      priority: 2,
      cell: (row) => (
        <DateTimeCell
          value={formatDate(language, row.updatedAt)}
          title={new Date(row.updatedAt).toLocaleString(language)}
        />
      ),
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <ProductRowActions
          row={row}
          pendingId={pendingId}
          onRequest={(action) => {
            onRequestAction(row, action);
          }}
        />
      ),
    },
  ];
}
