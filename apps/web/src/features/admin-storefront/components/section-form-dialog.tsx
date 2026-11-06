import { useTranslation } from 'react-i18next';

import { useSectionForm } from '@/features/admin-storefront/hooks/use-section-form';
import { SELECTION_MODES } from '@/features/admin-storefront/schemas/section-form.schema';
import {
  HOME_SECTION_DISPLAY_TYPES,
  HOME_SECTION_MAX_ITEMS,
  type AdminHomeSection,
} from '@/features/admin-storefront/types';
import { Alert, Button, Dialog, Input, NumberField, Select } from '@/shared/ui';

import { SectionProductPicker } from './section-product-picker';

export interface SectionFormDialogProps {
  /** `undefined` adds a section; a section edits that one. */
  section: AdminHomeSection | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

const FORM_ID = 'home-section-form';

/**
 * "Thêm Phân khu mới" (`449:24958`) — and the same four fields for "Sửa",
 * which Figma does not draw separately. A carousel also gets the product
 * picker; a flash sale or brand block renders from its own source and has
 * nothing to pick (Q39), which the dialog says instead of hiding silently.
 */
export function SectionFormDialog({ section, onClose, onSaved }: SectionFormDialogProps) {
  const { t } = useTranslation('adminStorefront');
  const { form, picked, setPicked, submitError, isSubmitting, onSubmit } = useSectionForm(
    section,
    onSaved,
    onClose,
  );
  const {
    register,
    watch,
    formState: { errors },
  } = form;
  const displayType = watch('displayType');
  const maxItemsText = watch('maxItems');
  const maxItems = /^\d+$/.test(maxItemsText.trim()) ? Number(maxItemsText) : null;

  return (
    <Dialog
      title={section === undefined ? t('sections.form.createTitle') : t('sections.form.editTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      width="md"
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" disabled={isSubmitting} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} isLoading={isSubmitting}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id={FORM_ID}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <Input
          label={t('sections.form.title')}
          placeholder={t('sections.form.titlePlaceholder')}
          isRequired
          error={errors.title?.message}
          {...register('title')}
        />
        <Select
          label={t('sections.form.displayType')}
          isRequired
          options={HOME_SECTION_DISPLAY_TYPES.map((value) => ({
            value,
            label: t(`sections.displayType.${value}`),
          }))}
          error={errors.displayType?.message}
          {...register('displayType')}
        />
        <NumberField
          label={t('sections.form.maxItems')}
          placeholder={t('sections.form.maxItemsPlaceholder')}
          hint={t('sections.form.maxItemsHint', { max: HOME_SECTION_MAX_ITEMS })}
          isRequired
          inputMode="numeric"
          error={errors.maxItems?.message}
          {...register('maxItems')}
        />
        <Select
          label={t('sections.form.selectionMode')}
          options={SELECTION_MODES.map((value) => ({
            value,
            label: t(`sections.selectionMode.${value}`),
          }))}
          hint={t('sections.form.selectionModeHint')}
          {...register('selectionMode')}
        />

        {displayType === 'CAROUSEL' ? (
          <SectionProductPicker
            value={picked}
            onChange={setPicked}
            maxItems={maxItems}
            isDisabled={isSubmitting}
          />
        ) : (
          <Alert tone="info">{t(`sections.form.sourceHint.${displayType}`)}</Alert>
        )}

        {submitError === null ? null : <Alert tone="danger">{submitError}</Alert>}
      </form>
    </Dialog>
  );
}
