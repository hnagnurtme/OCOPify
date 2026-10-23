import { useTranslation } from 'react-i18next';

import type { StockDraft } from '@/features/vendor-catalog/api/use-stock-mutations';
import type { VendorProductVariant } from '@/features/vendor-catalog/types';
import { EmptyCell, NumberField } from '@/shared/ui';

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
    <div className="flex w-24 flex-col items-end gap-1">
      {/* No unit suffix: the column header already says `Tồn kho`, and the
          suffix cost the box the room three digits need (Figma `214:7145`
          prints the bare number too). */}
      <NumberField
        size="sm"
        min={0}
        step={1}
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
