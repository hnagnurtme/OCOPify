import type { TFunction } from 'i18next';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { StockDraft } from '@/features/vendor-catalog/api/use-stock-mutations';
import { formatDate, formatPrice } from '@/features/vendor-catalog/format';
import { toProductStatus, type VendorProductSummary } from '@/features/vendor-catalog/types';
import {
  Badge,
  CheckboxField,
  CodeCell,
  DateTimeCell,
  EmptyCell,
  IdentityCell,
  StatusChip,
  buttonVariants,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

import { OutOfStockCell, StockCell } from './stock-cell';

/**
 * One tone per state, decided once. `PUBLISHED` is the only green: a draft and
 * a product in review are both "not on sale", and colouring them apart from
 * each other matters less than colouring both apart from the live one.
 */
const STATUS_TONE: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'warning',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

export interface ProductColumnsOptions {
  t: TFunction<'vendorCatalog'>;
  language: string;
  /** Pending stock edits, keyed by variant id. */
  drafts: ReadonlyMap<string, StockDraft>;
  /** Per-row failures from the last batch save, keyed by variant id. */
  rowErrors: ReadonlyMap<string, string>;
  onDraftChange: (variantId: string, next: StockDraft) => void;
  /** Builds `?product=<id>` / `?form=<id>` while keeping the current filters. */
  linkTo: (patch: Record<string, string | undefined>) => string;
  /** Rows picked for a lot action; `undefined` hides the select column. */
  selectedIds?: ReadonlySet<string> | undefined;
  onToggleSelected?: ((productId: string, isSelected: boolean) => void) | undefined;
  selectLabel?: string | undefined;
}

/**
 * The column set, built as a function so the page owns the state the editable
 * cells read. Column definitions stay with the page by design — `DataTable`
 * owns the markup and the six states, nothing else
 * (`docs/rules/11-ui-design-system.md` §D8).
 *
 * `sortable` is set on exactly the four columns whose `id` is a field
 * `QueryVendorProductsSchema` allow-lists (`name`, `stockQuantity`,
 * `priceMinor`, `updatedAt`). Marking any other column sortable is a 422 the
 * first time somebody clicks its header, not a type error — which is why the
 * ids below are the API's field names and not display names.
 */
export function buildProductColumns({
  t,
  language,
  drafts,
  rowErrors,
  onDraftChange,
  linkTo,
  selectedIds,
  onToggleSelected,
  selectLabel,
}: ProductColumnsOptions): readonly DataTableColumn<VendorProductSummary>[] {
  /*
   * The select column exists only when the page offers a lot action, so a
   * screen that has none does not grow a column of checkboxes nobody can use.
   */
  const selectColumn: DataTableColumn<VendorProductSummary>[] =
    selectedIds === undefined || onToggleSelected === undefined
      ? []
      : [
          {
            id: 'select',
            header: selectLabel ?? '',
            width: 'xs',
            hideable: false,
            cell: (row) => (
              <CheckboxField
                id={`select-${row.id}`}
                /* The name is for a screen reader only: a visible label in
                   every row would repeat the product name twice per line. */
                label={<span className="sr-only">{`${selectLabel ?? ''} ${row.name}`.trim()}</span>}
                checked={selectedIds.has(row.id)}
                onChange={(event) => {
                  onToggleSelected(row.id, event.target.checked);
                }}
              />
            ),
          },
        ];

  return [
    ...selectColumn,
    {
      id: 'name',
      header: t('columns.product'),
      width: 'fill',
      sortable: true,
      hideable: false,
      cell: (row) => (
        <IdentityCell to={linkTo({ product: row.id })} primary={row.name} secondary={row.summary} />
      ),
    },
    {
      id: 'sku',
      header: t('columns.sku'),
      kind: 'code',
      cell: (row) => <CodeCell value={row.defaultVariant?.sku ?? null} />,
    },
    {
      /* Figma gives `Quy cách` a column of its own; the name cell keeps the
         product's own sentence instead of repeating the packaging (DR-0029). */
      id: 'packaging',
      header: t('columns.packaging'),
      priority: 2,
      cell: (row) =>
        row.defaultVariant?.packagingSpec == null ? (
          <EmptyCell />
        ) : (
          <span>{row.defaultVariant.packagingSpec}</span>
        ),
    },
    {
      id: 'ocopStarRating',
      header: t('columns.ocop'),
      kind: 'badge',
      priority: 2,
      cell: (row) =>
        row.ocopStarRating === null ? (
          <EmptyCell />
        ) : (
          <Badge tone="warning">
            <Star className="text-ocop-star size-4" aria-hidden="true" />
            {t('ocop.stars', { count: row.ocopStarRating })}
          </Badge>
        ),
    },
    {
      id: 'stockQuantity',
      header: t('columns.stock'),
      kind: 'number',
      sortable: true,
      hideable: false,
      cell: (row) => (
        <StockCell
          productName={row.name}
          variant={row.defaultVariant}
          draft={row.defaultVariant === null ? undefined : drafts.get(row.defaultVariant.id)}
          error={row.defaultVariant === null ? undefined : rowErrors.get(row.defaultVariant.id)}
          onChange={(next) => {
            if (row.defaultVariant !== null) onDraftChange(row.defaultVariant.id, next);
          }}
        />
      ),
    },
    {
      id: 'priceMinor',
      header: t('columns.price'),
      kind: 'number',
      sortable: true,
      cell: (row) => {
        const price = formatPrice(language, row.minPriceMinor);
        return price === null ? <EmptyCell /> : <span className="tabular-nums">{price}</span>;
      },
    },
    {
      id: 'isActive',
      header: t('columns.outOfStock'),
      kind: 'boolean',
      cell: (row) => (
        <OutOfStockCell
          productName={row.name}
          variant={row.defaultVariant}
          draft={row.defaultVariant === null ? undefined : drafts.get(row.defaultVariant.id)}
          // The backend refuses this exact change with a 409, and says to set
          // stock to zero instead; the cell says so before the request.
          isLocked={row.status === 'PUBLISHED' && row.defaultVariant?.isDefault === true}
          onChange={(next) => {
            if (row.defaultVariant !== null) onDraftChange(row.defaultVariant.id, next);
          }}
        />
      ),
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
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
        <Link
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          to={linkTo({ form: row.id })}
        >
          {t('actions.edit')}
        </Link>
      ),
    },
  ];
}
