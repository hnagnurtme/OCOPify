import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, Button, CheckboxField, NumberField, Stack } from '@/shared/ui';

export interface FeaturedEditorProps {
  isFeatured: boolean;
  featuredSortOrder: number;
  isPending: boolean;
  /** `problem.detail` of the last failed save, printed as it arrived. */
  error?: string | undefined;
  onSave: (next: { isFeatured: boolean; featuredSortOrder: number }) => void;
}

/**
 * The only surface in the app that sets `isFeatured` and `featuredSortOrder`.
 *
 * The vendor screen prints both and never offers them as controls
 * (DR-0014 decision 14); that rule only holds because there is exactly one
 * place they can be changed, and a shop cannot reach this one. They are also
 * deliberately not a column toggle in the table: a mis-aimed click on row
 * nineteen would put a product on the home page (DR-0018).
 *
 * The draft is local state, because a checkbox and a number that belong to one
 * `PATCH` have to travel together — saving the tick before the order is a row
 * on the home page with no position.
 */
export function FeaturedEditor({
  isFeatured,
  featuredSortOrder,
  isPending,
  error,
  onSave,
}: FeaturedEditorProps) {
  const { t } = useTranslation('adminProducts');
  const checkboxId = useId();
  const [draftFeatured, setDraftFeatured] = useState(isFeatured);
  const [draftOrder, setDraftOrder] = useState(featuredSortOrder);

  const isDirty = draftFeatured !== isFeatured || draftOrder !== featuredSortOrder;

  return (
    <Stack gap="normal">
      <p className="text-muted-foreground text-label">{t('featured.description')}</p>

      <CheckboxField
        id={checkboxId}
        label={t('featured.toggle')}
        checked={draftFeatured}
        onChange={(event) => {
          setDraftFeatured(event.target.checked);
        }}
      />

      <NumberField
        label={t('featured.orderLabel')}
        hint={t('featured.orderHint')}
        min={0}
        step={1}
        value={String(draftOrder)}
        /* A sort position for a product that is not featured is a number with
           no meaning, so the field follows the tick rather than standing on
           its own. */
        disabled={!draftFeatured}
        onChange={(event) => {
          const next = Number(event.target.value);
          setDraftOrder(Number.isFinite(next) && next >= 0 ? next : 0);
        }}
      />

      {error === undefined ? null : <Alert tone="danger">{error}</Alert>}

      <div>
        <Button
          disabled={!isDirty}
          isLoading={isPending}
          onClick={() => {
            onSave({ isFeatured: draftFeatured, featuredSortOrder: draftOrder });
          }}
        >
          {t('featured.save')}
        </Button>
      </div>
    </Stack>
  );
}
