import { useTranslation } from 'react-i18next';

import type { StockDraft } from '@/features/vendor-catalog/api/use-stock-mutations';
import type { VendorProductVariant } from '@/features/vendor-catalog/types';
import { CheckboxField, EmptyCell, NumberField } from '@/shared/ui';

export interface StockCellProps {
  /** Goes into the hidden label, so twenty identical boxes are tellable apart. */
  productName: string;
  variant: VendorProductVariant | null;
  /** The pending edit, or `undefined` while the row is untouched. */
  draft: StockDraft | undefined;
  /** A per-row failure from the last batch save. */
  error: string | undefined;
  onChange: (next: StockDraft) => void;
}

function draftOf(variant: VendorProductVariant, draft: StockDraft | undefined): StockDraft {
  return draft ?? { stockQuantity: variant.stockQuantity, isActive: variant.isActive };
}

/**
 * The editable quantity, straight in the row.
 *
 * `aria-label` rather than a visible `<label>`: the column header already names
 * the field for a sighted reader, but a screen reader walking the table needs
 * to know *whose* stock this is — without it, a page of twenty rows is twenty
 * spin buttons called "stock" (`plan/02-vendor-catalog.md` §9).
 *
 * The "Chưa lưu" marker is a word, not only the tinted row behind it: a tint is
 * invisible to roughly one in twelve men, and this is the marker that says the
 * number on screen is not the number the shop is selling from (rule 11 §G2).
 */
export function StockCell({ productName, variant, draft, error, onChange }: StockCellProps) {
  const { t } = useTranslation('vendorCatalog');

  if (variant === null) {
    return (
      <span className="text-muted-foreground text-label">
        <EmptyCell /> {t('stock.noVariant')}
      </span>
    );
  }

  const current = draftOf(variant, draft);
  const isDirty = draft !== undefined;

  return (
    <div className="flex min-w-32 flex-col items-end gap-1">
      <NumberField
        size="sm"
        min={0}
        step={1}
        unit={t('stock.unit')}
        value={String(current.stockQuantity)}
        aria-label={t('stock.fieldLabel', { name: productName })}
        error={error}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10);
          onChange({
            ...current,
            // An empty box means zero rather than NaN: a shop clearing the field
            // to type a new number must not send `NaN` if it blurs halfway.
            stockQuantity: Number.isNaN(next) || next < 0 ? 0 : next,
          });
        }}
      />
      {isDirty ? <span className="text-warning text-caption">{t('stock.unsaved')}</span> : null}
    </div>
  );
}

export interface OutOfStockCellProps {
  productName: string;
  variant: VendorProductVariant | null;
  draft: StockDraft | undefined;
  /** The default variant of a product on sale cannot be switched off (409). */
  isLocked: boolean;
  onChange: (next: StockDraft) => void;
}

/**
 * "Tạm hết hàng" is the inverse of `variant.isActive`, which is why the cell
 * owns the inversion rather than the caller: a column that writes `!checked`
 * at three call sites eventually writes it at two.
 *
 * A `CheckboxField`, not a switch. `shared/ui` has no switch primitive, and a
 * clickable `div` with `role="switch"` built here to match the Figma toggle is
 * exactly what rule 11 §G3 refuses. The state word beside the box is also the
 * click target — a bare 16px box is below the touch minimum.
 */
export function OutOfStockCell({
  productName,
  variant,
  draft,
  isLocked,
  onChange,
}: OutOfStockCellProps) {
  const { t } = useTranslation('vendorCatalog');

  if (variant === null) return <EmptyCell />;

  const current = draftOf(variant, draft);
  const isOutOfStock = !current.isActive;

  return (
    <div className="flex min-h-11 items-center justify-center">
      <CheckboxField
        id={`out-of-stock-${variant.id}`}
        checked={isOutOfStock}
        disabled={isLocked}
        {...(isLocked ? { title: t('stock.defaultLocked') } : {})}
        aria-label={t('stock.outOfStockLabel', { name: productName })}
        label={isOutOfStock ? t('stock.toggleOn') : t('stock.toggleOff')}
        onChange={(event) => {
          onChange({ ...current, isActive: !event.target.checked });
        }}
      />
    </div>
  );
}
