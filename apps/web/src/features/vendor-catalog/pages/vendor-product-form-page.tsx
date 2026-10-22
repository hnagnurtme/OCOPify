import { ArrowLeft, Check, Circle, Lightbulb } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import {
  useCategoryOptions,
  useProvinceOptions,
} from '@/features/vendor-catalog/api/use-catalog-reference';
import { buildProductFormSections } from '@/features/vendor-catalog/components/product-form-sections';
import { useProductForm } from '@/features/vendor-catalog/hooks/use-product-form';
import {
  Alert,
  Badge,
  Button,
  Card,
  PageHeader,
  PageLoader,
  PageShell,
  ProgressBar,
  Stack,
  useToast,
} from '@/shared/ui';

const PERCENT = 100;

/**
 * "Đăng sản phẩm mới" — Figma `737:29934`, as a page rather than as a panel.
 *
 * The page exists because the design asks for one: a back link, its own title
 * strip, a two-column body and an action card at the foot are a destination,
 * not an overlay over a table (DR-0030). The fields, the publish lock and the
 * two save intents are the panel's, through `useProductForm`.
 */
export function VendorProductFormPage() {
  const { t } = useTranslation('vendorCatalog');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { productId } = useParams<{ productId: string }>();

  const categories = useCategoryOptions();
  const provinces = useProvinceOptions();

  const controller = useProductForm({
    productId,
    onSaved: (message) => {
      showToast({ type: 'success', message });
      void navigate('/vendor/products');
    },
  });
  const { form, isEditing, isPublished, isDraft, isSaving } = controller;

  const sections = buildProductFormSections({
    t,
    form,
    isPublished,
    categories: categories.options,
    provinces: provinces.options,
  });

  /* The checklist reads what is in the inputs right now, not what was last
     saved: a bar that only moves on save tells the shop nothing while it
     types (DR-0030). */
  const values = form.watch();
  const checklist = [
    { id: 'name', label: t('formPage.checklist.name'), isDone: values.name.trim() !== '' },
    {
      id: 'classification',
      label: t('formPage.checklist.classification'),
      isDone: values.categoryId !== '' && values.originProvinceId !== '',
    },
    {
      id: 'variant',
      label: t('formPage.checklist.variant'),
      isDone: values.sku.trim() !== '' && values.variantName.trim() !== '',
    },
    {
      id: 'price',
      label: t('formPage.checklist.price'),
      isDone: Number.parseInt(values.priceMinor, 10) > 0,
    },
    {
      id: 'story',
      label: t('formPage.checklist.story'),
      isDone: values.summary.trim() !== '' || values.description.trim() !== '',
    },
  ];
  const doneCount = checklist.filter((entry) => entry.isDone).length;
  const donePercent = Math.round((doneCount / checklist.length) * PERCENT);

  if (controller.isLoadingDetail) return <PageLoader />;

  const statusLabel = isEditing
    ? isPublished
      ? t('formPage.status.published')
      : isDraft
        ? t('formPage.status.draft')
        : t('formPage.status.inReview')
    : t('formPage.status.draft');

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={isEditing ? t('form.editTitle') : t('form.createTitle')}
          subtitle={isEditing ? t('form.editDescription') : t('form.createDescription')}
          titleAdornment={<Badge tone="neutral">{statusLabel}</Badge>}
        />
      }
    >
      <Link
        to="/vendor/products"
        className="text-muted-foreground hover:text-foreground text-body inline-flex w-fit items-center gap-2"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('formPage.back')}
      </Link>

      <Alert tone="info">{t('formPage.requiredNotice')}</Alert>

      <form noValidate onSubmit={controller.submit}>
        <Stack gap="loose">
          {/* Two columns from `xl`, in a ratio of 2:1 rather than Figma's
              648px + 300px: a width fixed at the call site is what rule 11
              §B3 forbids, and the ratio holds the same shape. */}
          <div className="grid gap-5 xl:grid-cols-3">
            <Stack gap="loose" className="xl:col-span-2">
              {controller.hasSaveError ? (
                <Alert tone="danger">{t('error.saveFailed')}</Alert>
              ) : null}

              {sections.map((section) => (
                <Card key={section.id}>
                  <Stack gap="normal">
                    <div>
                      <h2 className="text-foreground text-heading font-semibold">
                        {section.title}
                      </h2>
                      <p className="text-muted-foreground text-label">{section.hint}</p>
                    </div>
                    {section.fields}
                  </Stack>
                </Card>
              ))}
            </Stack>

            <Stack gap="loose">
              <Card>
                <Stack gap="snug">
                  <h2 className="text-foreground text-heading font-semibold">
                    {t('formPage.publishing.title')}
                  </h2>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-label">
                      {t('formPage.publishing.statusLabel')}
                    </span>
                    <Badge tone="neutral">{statusLabel}</Badge>
                  </div>
                  <p className="text-muted-foreground text-label">
                    {t('formPage.publishing.hint')}
                  </p>
                </Stack>
              </Card>

              <Card>
                <Stack gap="normal">
                  <h2 className="text-foreground text-heading font-semibold">
                    {t('formPage.checklist.title')}
                  </h2>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-label">
                      {t('formPage.checklist.progress', {
                        done: doneCount,
                        total: checklist.length,
                      })}
                    </span>
                    <span className="text-foreground text-label font-semibold">
                      {t('formPage.checklist.percent', { percent: donePercent })}
                    </span>
                  </div>
                  <ProgressBar
                    value={doneCount}
                    total={checklist.length}
                    label={t('formPage.checklist.title')}
                  />
                  <ul className="space-y-2">
                    {checklist.map((entry) => (
                      <li key={entry.id} className="flex items-center gap-2">
                        {entry.isDone ? (
                          <Check className="text-primary size-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Circle
                            className="text-muted-foreground size-4 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span className="text-foreground text-label">{entry.label}</span>
                      </li>
                    ))}
                  </ul>
                </Stack>
              </Card>

              <Card className="bg-primary-subtle">
                <Stack gap="snug">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="text-primary size-4" aria-hidden="true" />
                    <h2 className="text-foreground text-heading font-semibold">
                      {t('formPage.tips.title')}
                    </h2>
                  </div>
                  <p className="text-muted-foreground text-label">{t('formPage.tips.body')}</p>
                </Stack>
              </Card>
            </Stack>
          </div>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-foreground text-body font-semibold">
                  {t('formPage.readiness.title')}
                </p>
                <p className="text-muted-foreground text-label">{t('formPage.readiness.hint')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigate('/vendor/products');
                  }}
                >
                  {t('actions.cancel')}
                </Button>
                <Button
                  type="submit"
                  variant={isDraft || !isEditing ? 'outline' : 'primary'}
                  isLoading={isSaving}
                  onClick={() => {
                    controller.setIntent('save');
                  }}
                >
                  {isEditing
                    ? isDraft
                      ? t('form.saveDraft')
                      : t('form.submitEdit')
                    : t('form.saveDraft')}
                </Button>
                {/* Submitting needs an id, so a product being created saves
                    first and is sent for review from the list or this page
                    reopened on it. */}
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
              </div>
            </div>
          </Card>
        </Stack>
      </form>
    </PageShell>
  );
}
