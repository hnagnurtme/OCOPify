import { subject } from '@casl/ability';
import { ArrowLeft, Check, Circle, Eye, Lightbulb, Pencil, Save, Send } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';

import {
  useCategoryOptions,
  useProvinceOptions,
} from '@/features/vendor-catalog/api/use-catalog-reference';
import {
  useSubmitForReview,
  useWithdrawFromSale,
} from '@/features/vendor-catalog/api/use-product-mutations';
import { certificationExpiry } from '@/features/vendor-catalog/certification';
import { buildProductFormSections } from '@/features/vendor-catalog/components/product-form-sections';
import {
  RejectionAlert,
  isShownRejection,
} from '@/features/vendor-catalog/components/rejection-alert';
import { useMediaQueue } from '@/features/vendor-catalog/hooks/use-media-queue';
import { useProductForm } from '@/features/vendor-catalog/hooks/use-product-form';
import { certificationDraftState, type MediaFailure } from '@/features/vendor-catalog/media-queue';
import {
  Alert,
  Badge,
  Button,
  CanAction,
  Card,
  ConfirmDialog,
  PageHeader,
  PageLoader,
  PageShell,
  ProgressBar,
  Stack,
  buttonVariants,
  useToast,
} from '@/shared/ui';

const PERCENT = 100;

/**
 * What the create page hands to the edit page it redirects to when some files
 * did not go up: the names, so the shop knows what to pick again (DR-0055 §2).
 */
interface UploadIssuesState {
  uploadIssues: MediaFailure[];
}

function isMediaFailure(value: unknown): value is MediaFailure {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    'name' in value &&
    (value.kind === 'image' || value.kind === 'certification') &&
    typeof value.name === 'string'
  );
}

/** Narrowed by a check, not a cast: `location.state` is `any` to the router. */
function readUploadIssues(state: unknown): MediaFailure[] {
  if (typeof state !== 'object' || state === null || !('uploadIssues' in state)) return [];
  const issues: unknown = state.uploadIssues;
  return Array.isArray(issues) ? issues.filter(isMediaFailure) : [];
}

export interface VendorProductFormPageProps {
  /**
   * Read mode: the same screen, every control disabled and the save buttons
   * replaced by the two transitions plus a link into the editable copy. One
   * layout for "xem chi tiết" and "chỉnh sửa" means a shop learns the page
   * once (DR-0031).
   */
  isReadOnly?: boolean;
  /**
   * `admin` is the moderation desk opening the same screen: it reads through
   * the platform's endpoint, goes back to `/admin/products` and offers none of
   * the shop's own transitions (DR-0050).
   */
  audience?: 'vendor' | 'admin';
  /** Extra blocks drawn after the two columns and before the action card, so the card stays the last section. */
  children?: ReactNode;
}

/**
 * "Đăng sản phẩm mới" and "Chỉnh sửa sản phẩm" — Figma `737:29934`, one page
 * for both intents (DR-0030, DR-0032).
 *
 * The page is a destination rather than an overlay because the design asks for
 * one: a back link, an intro row with the state of the file, a two-column body
 * and an action card at the foot. The fields, the publish lock and the two save
 * intents are `useProductForm`'s.
 */
export function VendorProductFormPage({
  isReadOnly = false,
  audience = 'vendor',
  children,
}: VendorProductFormPageProps = {}) {
  const isAdmin = audience === 'admin';
  const backTo = isAdmin ? '/admin/products?tab=pending' : '/vendor/products';
  const { t } = useTranslation('vendorCatalog');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { productId } = useParams<{ productId: string }>();
  const location = useLocation();
  const [isWithdrawOpen, setWithdrawOpen] = useState(false);

  const categories = useCategoryOptions();
  const provinces = useProvinceOptions();
  const queue = useMediaQueue();
  const uploadIssues = readUploadIssues(location.state);

  const controller = useProductForm({
    productId,
    scope: audience,
    queue,
    categoryIds: categories.options.map((option) => option.value),
    onCreatedWithIssues: (createdId, failures) => {
      const state: UploadIssuesState = { uploadIssues: failures };
      showToast({ type: 'info', message: t('toast.createdWithIssues') });
      void navigate(`/vendor/products/${createdId}/edit`, { state });
    },
    onSaved: (message) => {
      showToast({ type: 'success', message });
      void navigate(backTo);
    },
  });
  const { form, product, isEditing, isPublished, isDraft, isSaving } = controller;

  const submitForReview = useSubmitForReview(productId ?? '');
  const withdraw = useWithdrawFromSale(productId ?? '');

  const productSubject =
    product === undefined
      ? undefined
      : subject('Product', { id: product.id, vendorId: product.vendorId, isPublished });

  const sections = buildProductFormSections({
    t,
    form,
    isPublished,
    isReadOnly,
    categories: categories.options,
    provinces: provinces.options,
    product,
    queue,
  });

  /* The checklist reads what is in the inputs right now, not what was last
     saved: a bar that only moves on save tells the shop nothing while it
     types (DR-0030). The two entries it cannot read from the form — the cover
     picture and the certificate — come from the product itself, which is why
     both are unticked while a product is being created. */
  const values = form.watch();
  const currentCertification =
    product?.certifications.find((entry) => entry.isCurrent) ?? product?.certifications[0];

  const checklist = [
    {
      id: 'details',
      label: t('formPage.checklist.details'),
      isDone:
        values.name.trim() !== '' &&
        values.categoryId !== '' &&
        values.originProvinceId !== '' &&
        values.sku.trim() !== '' &&
        values.variantName.trim() !== '',
    },
    {
      id: 'cover',
      label: t('formPage.checklist.cover'),
      isDone: (product?.images.length ?? 0) > 0 || queue.images.length > 0,
    },
    {
      id: 'certification',
      label: t('formPage.checklist.certification'),
      isDone:
        (currentCertification !== undefined &&
          certificationExpiry(currentCertification.expiresAt).state !== 'EXPIRED') ||
        (product === undefined && certificationDraftState(queue.certification) === 'complete'),
    },
    {
      id: 'price',
      label: t('formPage.checklist.price'),
      isDone:
        Number.parseInt(values.priceMinor, 10) > 0 &&
        Number.parseInt(values.stockQuantity, 10) >= 0,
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
      /* The band keeps the section's own breadcrumb and title, exactly as
         Figma `737:29938` draws it; the name of *this* form belongs to the
         intro row below, next to the state of the file. */
      header={<PageHeader title={t('title')} subtitle={t('subtitle')} />}
    >
      <Link
        to={backTo}
        className="text-muted-foreground hover:text-foreground text-body inline-flex w-fit items-center gap-2"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('formPage.back')}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-foreground text-heading font-semibold">
              {isReadOnly
                ? (product?.name ?? t('panel.title'))
                : isEditing
                  ? t('form.editTitle')
                  : t('form.createTitle')}
            </h2>
            <Badge tone="neutral">{statusLabel}</Badge>
          </div>
          <p className="text-muted-foreground text-body">
            {isReadOnly
              ? t('panel.description')
              : isEditing
                ? t('form.editDescription')
                : t('form.createDescription')}
          </p>
        </div>

        {/* "Xem trước" opens the public page, so it exists only once there is
            one: a draft has no published URL, and a button that leads to a 404
            is worse than no button (DR-0033). */}
        {isEditing && isPublished && product !== undefined ? (
          <a
            className={buttonVariants({ variant: 'outline' })}
            href={`/products/${product.slug}`}
            target="_blank"
            rel="noreferrer"
          >
            <Eye className="size-4" aria-hidden="true" />
            {t('formPage.preview')}
          </a>
        ) : null}
      </div>

      {/* Q37: the platform's reasons, on the page where the shop fixes them.
          Read and edit mode alike — editing is what the reasons are for. */}
      {product !== undefined && isShownRejection(product.status, product.rejection) ? (
        <RejectionAlert rejection={product.rejection} />
      ) : null}

      {/* The read-only footer submits from here, not through the form hook. A
          422 means the product is still in the temporary category (Q68). */}
      {submitForReview.error === null ? null : (
        <Alert tone="danger">
          {submitForReview.error.status === 422
            ? t('error.categoryRequired')
            : t('error.saveFailed')}
        </Alert>
      )}

      {/* The asterisk notice belongs to a form being filled in; in read mode
          there is nothing to fill in and the line would be instructions for a
          screen the shop is not on. */}
      {isReadOnly ? null : <Alert tone="success">{t('formPage.requiredNotice')}</Alert>}

      <form noValidate onSubmit={controller.submit}>
        <Stack gap="loose">
          {/* Two columns from `xl`, in a ratio of 2:1 rather than Figma's
              648px + 300px: a width fixed at the call site is what rule 11
              §B3 forbids, and the ratio holds the same shape. */}
          <div className="grid gap-5 xl:grid-cols-3">
            <Stack gap="loose" className="xl:col-span-2">
              {uploadIssues.length === 0 ? null : (
                <Alert tone="warning" title={t('error.uploadIssuesTitle')}>
                  <ul className="list-disc pl-4">
                    {uploadIssues.map((issue) => (
                      <li key={`${issue.kind}-${issue.name}`}>
                        {t(`error.uploadIssue.${issue.kind}`, { name: issue.name })}
                      </li>
                    ))}
                  </ul>
                </Alert>
              )}

              {controller.hasSaveError ? (
                <Alert tone="danger">
                  {controller.hasCategoryRequiredError
                    ? t('error.categoryRequired')
                    : t('error.saveFailed')}
                </Alert>
              ) : null}

              {sections.map((section) => (
                <Card key={section.id}>
                  <Stack gap="normal">
                    <div>
                      <h3 className="text-foreground text-heading font-semibold">
                        {section.title}
                      </h3>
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
                  <h3 className="text-foreground text-heading font-semibold">
                    {t('formPage.publishing.title')}
                  </h3>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-label">
                      {t('formPage.publishing.statusLabel')}
                    </span>
                    <Badge tone="neutral">{statusLabel}</Badge>
                  </div>
                  <p className="text-muted-foreground text-label">
                    {t('formPage.publishing.afterApproval')}
                  </p>
                  <p className="text-muted-foreground text-label">
                    {t('formPage.publishing.hint')}
                  </p>
                </Stack>
              </Card>

              <Card>
                <Stack gap="normal">
                  <h3 className="text-foreground text-heading font-semibold">
                    {t('formPage.checklist.title')}
                  </h3>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-label">
                      {t('formPage.checklist.progress', {
                        done: doneCount,
                        total: checklist.length,
                      })}
                    </span>
                    <span className="text-primary text-label font-semibold">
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
                    <h3 className="text-foreground text-heading font-semibold">
                      {t('formPage.tips.title')}
                    </h3>
                  </div>
                  <p className="text-muted-foreground text-label">{t('formPage.tips.body')}</p>
                </Stack>
              </Card>
            </Stack>
          </div>

          {children}

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-foreground text-body font-semibold">
                  {t('formPage.readiness.title')}
                </p>
                <p className="text-muted-foreground text-label">{t('formPage.readiness.hint')}</p>
              </div>
              {isReadOnly ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Link className={buttonVariants({ variant: 'outline' })} to={backTo}>
                    {t('formPage.back')}
                  </Link>

                  {isAdmin ? null : (
                    <Link
                      className={buttonVariants({ variant: 'outline' })}
                      to={`/vendor/products/${productId ?? ''}/edit`}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                      {t('actions.edit')}
                    </Link>
                  )}

                  {/* Each transition is legal in exactly one state, so the one
                      that is not offered is hidden rather than greyed out:
                      `PENDING_REVIEW → PENDING_REVIEW` is not a transition the
                      trigger allows (DR-0012 Q7, Q17). */}
                  {isDraft && !isAdmin ? (
                    <CanAction
                      I="update"
                      {...(productSubject === undefined ? {} : { this: productSubject })}
                      mode="disable"
                      reason={t('panel.submitOnlyDraft')}
                    >
                      <Button
                        isLoading={submitForReview.isPending}
                        onClick={() => {
                          submitForReview.mutate(undefined, {
                            onSuccess: () => {
                              showToast({ type: 'success', message: t('toast.submitted') });
                            },
                          });
                        }}
                      >
                        <Send className="size-4" aria-hidden="true" />
                        {t('actions.submit')}
                      </Button>
                    </CanAction>
                  ) : null}

                  {isPublished && !isAdmin ? (
                    <CanAction
                      I="update"
                      {...(productSubject === undefined ? {} : { this: productSubject })}
                      mode="disable"
                      reason={t('panel.withdrawOnlyPublished')}
                    >
                      <Button
                        variant="outline"
                        onClick={() => {
                          setWithdrawOpen(true);
                        }}
                      >
                        {t('actions.withdraw')}
                      </Button>
                    </CanAction>
                  ) : null}
                </div>
              ) : (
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
                    variant="outline"
                    isLoading={isSaving}
                    onClick={() => {
                      controller.setIntent('save');
                    }}
                  >
                    <Save className="size-4" aria-hidden="true" />
                    {isEditing && !isDraft ? t('form.submitEdit') : t('form.saveDraft')}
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
                      <Send className="size-4" aria-hidden="true" />
                      {t('form.submitForReview')}
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          </Card>
        </Stack>
      </form>

      {isWithdrawOpen ? (
        <ConfirmDialog
          title={t('panel.withdrawTitle')}
          message={t('panel.withdrawMessage')}
          confirmLabel={t('panel.withdrawConfirm')}
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          isPending={withdraw.isPending}
          onCancel={() => {
            setWithdrawOpen(false);
          }}
          onConfirm={() => {
            withdraw.mutate(undefined, {
              onSuccess: () => {
                setWithdrawOpen(false);
                showToast({ type: 'success', message: t('toast.withdrawn') });
              },
            });
          }}
        />
      ) : null}
    </PageShell>
  );
}
