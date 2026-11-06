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

import { ProductRowActions, type ProductRowAction } from './product-row-actions';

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

/**
 * Which date the date column prints.
 *
 * `submitted` is the queue's "Ngày đăng": when the shop last sent the product
 * to review, so the reviewer sees what has waited longest (DR-0042 §2). Every
 * other tab is not a queue, and there the column prints `createdAt` under
 * "Ngày tạo" rather than borrowing the queue's label.
 */
export type AdminProductDateColumn = 'submitted' | 'created';

export interface AdminProductColumnsOptions {
  t: TFunction<'adminProducts'>;
  language: string;
  /** Builds `?product=<id>` while keeping the current tab, page and search. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  onRequestAction: (row: AdminProductSummary, action: ProductRowAction) => void;
  /** The row whose publication request is in flight, if any. */
  pendingId: string | undefined;
  /** Defaults to the queue's "Ngày đăng", the tab the screen opens on. */
  dateColumn?: AdminProductDateColumn;
}

/**
 * The column set, built as a function so the page owns the dialog state the
 * action cells talk to. Column definitions stay with the page by design —
 * `DataTable` owns the markup and the six states, nothing else
 * (`docs/rules/11-ui-design-system.md` §D8).
 *
 * Order follows Figma `396:17922`: Tên sản phẩm, HTX đăng bán, Hạng sao, Quy
 * cách, Kích thước, Ngày đăng, Thao tác. The columns the previous table had
 * and Figma does not draw (ngành hàng, giá, tồn, trạng thái, tiêu biểu, cập
 * nhật) stay on the page behind them, all hideable, mostly from `xl` up: plan
 * §3.2 keeps the data and lets `ColumnVisibilityMenu` decide, rather than
 * deleting what DR-0018 put there.
 *
 * `sortable` is set on exactly the four columns whose `id` is a field
 * `QueryAdminProductsSchema` allow-lists (`name`, `priceMinor`,
 * `stockQuantity`, `updatedAt`). The date column is not sortable: on the queue
 * it prints the submission date, which is not a sort field, and `createdAt` —
 * the fifth allow-listed field — is already the default order.
 */
export function buildAdminProductColumns({
  t,
  language,
  linkTo,
  onRequestAction,
  pendingId,
  dateColumn = 'submitted',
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
      id: 'starRating',
      header: t('columns.ocop'),
      kind: 'badge',
      cell: (row) =>
        row.starRating === null ? (
          <EmptyCell />
        ) : (
          // Figma draws "OCOP 4" plus a star glyph on a neutral chip; the star is an icon, not a
          // glyph (DR-0042 Lệch #10), and the spoken label carries the word.
          <Badge tone="neutral" className="gap-1">
            {t('ocop.short', { count: row.starRating })}
            <Star className="text-ocop-star size-4" aria-hidden="true" />
            <span className="sr-only">{t('ocop.starUnit')}</span>
          </Badge>
        ),
    },
    {
      id: 'packagingSpec',
      header: t('columns.packaging'),
      priority: 2,
      cell: (row) => <TextCell value={row.packagingSpec} />,
    },
    {
      id: 'dimensions',
      header: t('columns.dimensions'),
      priority: 2,
      cell: (row) =>
        row.lengthCm === null || row.widthCm === null || row.heightCm === null ? (
          // A box with two known sides is not a size a reviewer can check.
          <EmptyCell />
        ) : (
          <span className="tabular-nums">
            {t('dimensions.value', {
              length: row.lengthCm,
              width: row.widthCm,
              height: row.heightCm,
            })}
          </span>
        ),
    },
    dateColumn === 'submitted'
      ? {
          id: 'submittedAt',
          header: t('columns.submitted'),
          kind: 'datetime',
          cell: (row) =>
            row.submittedAt === null ? (
              <EmptyCell />
            ) : (
              <DateTimeCell
                value={formatDate(language, row.submittedAt)}
                title={new Date(row.submittedAt).toLocaleString(language)}
              />
            ),
        }
      : {
          id: 'createdAt',
          header: t('columns.created'),
          kind: 'datetime',
          cell: (row) => (
            <DateTimeCell
              value={formatDate(language, row.createdAt)}
              title={new Date(row.createdAt).toLocaleString(language)}
            />
          ),
        },
    {
      id: 'categoryName',
      header: t('columns.category'),
      priority: 3,
      cell: (row) => <TextCell value={row.categoryName} />,
    },
    {
      id: 'priceMinor',
      header: t('columns.price'),
      kind: 'number',
      sortable: true,
      priority: 3,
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
      priority: 3,
      cell: (row) => <NumberCell value={row.stockQuantity} />,
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      priority: 2,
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
      priority: 3,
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
