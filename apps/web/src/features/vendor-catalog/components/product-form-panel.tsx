import { useTranslation } from 'react-i18next';

import {
  useCategoryOptions,
  useProvinceOptions,
} from '@/features/vendor-catalog/api/use-catalog-reference';
import { buildProductFormSections } from '@/features/vendor-catalog/components/product-form-sections';
import { useProductForm } from '@/features/vendor-catalog/hooks/use-product-form';
import { Alert, Button, SidePanel, Stack, StickyFormBar } from '@/shared/ui';

export interface ProductFormPanelProps {
  /** `undefined` creates; a uuid edits that product. */
  productId: string | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function SectionHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h3 className="text-foreground text-heading font-semibold">{title}</h3>
      <p className="text-muted-foreground text-label">{hint}</p>
    </div>
  );
}

/**
 * The quick edit: the same form as `/vendor/products/new`, in a panel over the
 * list, for a shop changing one price without losing its place in the table.
 *
 * Everything it knows about products — the fields, the publish lock, the two
 * save intents — comes from `useProductForm` and `buildProductFormSections`,
 * which the full page uses too (DR-0030).
 */
export function ProductFormPanel({ productId, onClose, onSaved }: ProductFormPanelProps) {
  const { t } = useTranslation('vendorCatalog');
  const categories = useCategoryOptions();
  const provinces = useProvinceOptions();

  const controller = useProductForm({ productId, onSaved });
  const { form, isEditing, isPublished, isDraft, isSaving } = controller;

  const sections = buildProductFormSections({
    t,
    form,
    isPublished,
    categories: categories.options,
    provinces: provinces.options,
  });

  /*
   * An edit form rendered before its product arrives is a form full of blanks,
   * and a fast hand can submit those blanks over a real product. The panel
   * opens either way — the shop sees the title and the close button straight
   * away — but the fields wait for their values.
   */
  if (controller.isLoadingDetail) {
    return (
      <SidePanel
        title={t('form.editTitle')}
        closeLabel={t('actions.close')}
        onClose={onClose}
        width="lg"
      >
        <p className="text-muted-foreground text-body">{t('panel.loading')}</p>
      </SidePanel>
    );
  }

  return (
    <SidePanel
      title={isEditing ? t('form.editTitle') : t('form.createTitle')}
      description={isEditing ? t('form.editDescription') : t('form.createDescription')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      width="lg"
      closeOnOverlayClick={false}
      isFlush
    >
      {/* `isFlush` plus a column layout, so the action bar is a child of the
          form rather than a sibling reaching it through `form="..."`: the two
          behave the same in a browser, and only one of them submits in jsdom. */}
      <form noValidate className="flex h-full flex-col" onSubmit={controller.submit}>
        <Stack gap="loose" className="min-h-0 flex-1 overflow-y-auto p-4">
          {controller.hasSaveError ? <Alert tone="danger">{t('error.saveFailed')}</Alert> : null}

          {sections.map((section) => (
            <Stack key={section.id} gap="normal">
              <SectionHeading title={section.title} hint={section.hint} />
              {section.fields}
            </Stack>
          ))}
        </Stack>

        <StickyFormBar>
          <Button variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            variant={isDraft ? 'outline' : 'primary'}
            isLoading={isSaving}
            onClick={() => {
              controller.setIntent('save');
            }}
          >
            {/* A published product is not a draft, so saving it is "Lưu thay
                đổi"; a draft says what it is. */}
            {isEditing ? (isDraft ? t('form.saveDraft') : t('form.submitEdit')) : t('form.submit')}
          </Button>
          {/* Only a draft can be submitted, and only an existing one: a product
              being created has no id to send yet, and the platform queue is
              not where a half-filled form belongs. */}
          {isEditing && isDraft ? (
            <Button
              type="submit"
              isLoading={isSaving || controller.isSubmittingForReview}
              onClick={() => {
                controller.setIntent('submit');
              }}
            >
              {t('form.submitForReview')}
            </Button>
          ) : null}
        </StickyFormBar>
      </form>
    </SidePanel>
  );
}
