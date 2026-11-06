import type { TFunction } from 'i18next';
import { Eye, ImageOff, Pencil, Star } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { StockDraft } from '@/features/vendor-catalog/api/use-stock-mutations';
import { formatPrice } from '@/features/vendor-catalog/format';
import { toProductStatus, type VendorProductSummary } from '@/features/vendor-catalog/types';
import {
  ActionsCell,
  Badge,
  CheckboxField,
  CodeCell,
  EmptyCell,
  IdentityCell,
  StatusChip,
  ThumbnailCell,
  buttonVariants,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

import { StockCell } from './stock-cell';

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

/**
 * What the `Quy cách` column prints.
 *
 * `packagingSpec` is a sentence the shop types and the only thing the column
 * showed, so a catalogue filled in before the field existed printed a dash in
 * every row. The two fallbacks are the same fact in the data the shop did
 * enter — a net weight, then a shelf life — and only a variant that carries
 * none of the three is genuinely empty (DR-0029).
 */
function packagingLabel(
  t: TFunction<'vendorCatalog'>,
  variant: VendorProductSummary['defaultVariant'],
): string | null {
  if (variant === null) return null;
  if (variant.packagingSpec !== null && variant.packagingSpec.trim() !== '') {
    return variant.packagingSpec;
  }
  if (variant.netWeightGrams !== null) {
    return t('packaging.netWeight', { grams: variant.netWeightGrams });
  }
  if (variant.shelfLifeDays !== null) {
    return t('packaging.shelfLife', { days: variant.shelfLifeDays });
  }
  return null;
}

export interface ProductColumnsOptions {
  t: TFunction<'vendorCatalog'>;
  language: string;
  /** Pending stock edits, keyed by variant id. */
  drafts: ReadonlyMap<string, StockDraft>;
  /** Per-row failures from the last batch save, keyed by variant id. */
  rowErrors: ReadonlyMap<string, string>;
  onDraftChange: (variantId: string, next: StockDraft) => void;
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
      /* Figma's `Ảnh`: a 48px square at the head of the row. The picture is
         decorative here — the next cell names the product, and a screen reader
         reading the name twice per row is worse than reading it once. */
      id: 'primaryImage',
      header: t('columns.image'),
      kind: 'image',
      width: 'xs',
      cell: (row) => (
        <ThumbnailCell
          src={row.primaryImage?.url}
          fallbackIcon={<ImageOff className="size-5" aria-hidden="true" />}
        />
      ),
    },
    {
      id: 'name',
      header: t('columns.product'),
      width: 'fill',
      /* `max-w-0` is what lets a table cell truncate: without it the column
         takes the width of the longest product name. The share is a third of
         the row rather than `w-full`: the name is the widest column Figma
         `214:6873` draws, but a `w-full` hint makes the auto table layout hand
         it every spare pixel and squeeze `Quy cách` and `Giá bán` down to their
         longest word. */
      className: 'w-1/3 max-w-0 min-w-40',
      sortable: true,
      hideable: false,
      cell: (row) => (
        /* Name only, as Figma draws it: the blurb repeats what the detail
           panel says in full, and a second line doubles the row height. */
        <IdentityCell to={`/vendor/products/${row.id}`} primary={row.name} />
      ),
    },
    {
      id: 'sku',
      header: t('columns.sku'),
      kind: 'code',
      width: 'sm',
      priority: 2,
      /* The ceiling is what makes `CodeCell` truncate: without it a 12-character
         SKU sets a floor under the column and the row runs past the card. */
      className: 'max-w-32',
      cell: (row) => <CodeCell value={row.defaultVariant?.sku ?? null} />,
    },
    {
      /* Figma gives `Quy cách` a column of its own; the name cell keeps the
         product's own sentence instead of repeating the packaging (DR-0029). */
      id: 'packaging',
      header: t('columns.packaging'),
      width: 'sm',
      cell: (row) => {
        const packaging = packagingLabel(t, row.defaultVariant);
        return packaging === null ? <EmptyCell /> : <span>{packaging}</span>;
      },
    },
    {
      id: 'priceMinor',
      header: t('columns.price'),
      kind: 'number',
      width: 'sm',
      sortable: true,
      cell: (row) => {
        const price = formatPrice(language, row.minPriceMinor);
        return price === null ? <EmptyCell /> : <span className="tabular-nums">{price}</span>;
      },
    },
    {
      id: 'stockQuantity',
      header: t('columns.stock'),
      kind: 'number',
      width: 'sm',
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
      id: 'ocopStarRating',
      header: t('columns.ocop'),
      kind: 'badge',
      width: 'xs',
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
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      width: 'xs',
      cell: (row) => {
        const status = toProductStatus(row.status);
        // A refused draft reads as refused, not as a plain draft: it is the
        // one the shop has to act on (Q37).
        if (status === 'DRAFT' && row.rejection !== null) {
          return <StatusChip tone="danger" label={t('status.REJECTED')} />;
        }
        return (
          <StatusChip
            tone={status === null ? 'neutral' : (STATUS_TONE[status] ?? 'neutral')}
            label={status === null ? t('status.unknown') : t(`status.${status}`)}
          />
        );
      },
    },
    {
      id: 'actions',
      header: t('columns.actions'),
      kind: 'actions',
      width: 'xs',
      hideable: false,
      /* Figma draws two square buttons: a pencil and a `…`. The pencil goes to
         the full edit page — the same screen as `Đăng sản phẩm mới`, so a shop
         fills in one form, never two (DR-0031). There is no menu primitive, so
         the second button is the one action a menu would have held: the detail
         page (DR-0031). */
      cell: (row) => (
        <ActionsCell>
          {/* `w-max`: the two buttons stay on one line, so the row does not
              grow to twice the height of every other row when the column is
              narrow. */}
          <div className="flex w-max items-center gap-1">
            <Link
              aria-label={`${t('actions.edit')} ${row.name}`}
              className={buttonVariants({ variant: 'subtle', size: 'sm', isIcon: true })}
              to={`/vendor/products/${row.id}/edit`}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Link>
            <Link
              aria-label={`${t('actions.view')} ${row.name}`}
              className={buttonVariants({ variant: 'outline', size: 'sm', isIcon: true })}
              to={`/vendor/products/${row.id}`}
            >
              <Eye className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </ActionsCell>
      ),
    },
  ];
}
