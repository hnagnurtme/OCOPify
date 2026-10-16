import { subject } from '@casl/ability';
import { Info, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCategoryOptions } from '@/features/vendor-catalog/api/use-catalog-reference';
import {
  useSubmitForReview,
  useWithdrawFromSale,
} from '@/features/vendor-catalog/api/use-product-mutations';
import { useVendorProductDetail } from '@/features/vendor-catalog/api/use-vendor-products';
import { certificationExpiry } from '@/features/vendor-catalog/certification';
import { formatDate, formatPrice } from '@/features/vendor-catalog/format';
import { toProductStatus, type VendorProductDetail } from '@/features/vendor-catalog/types';
import {
  Badge,
  Button,
  CanAction,
  ConfirmDialog,
  DataList,
  ErrorState,
  SidePanel,
  Stack,
  StatusChip,
  useToast,
  type DataListEntry,
} from '@/shared/ui';

export interface ProductDetailPanelProps {
  productId: string;
  onClose: () => void;
  /** Opens the edit form for the same product, from inside the panel. */
  onEdit: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-foreground text-heading font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/**
 * A note that explains why a region of the panel is read-only.
 *
 * It is a sentence, not a disabled control. An upload box that cannot upload
 * and a form that cannot submit both promise a feature that does not exist;
 * one line saying who to ask is shorter and true (DR-0012, Q18).
 */
function ReadOnlyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground text-label flex items-start gap-2">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * One product, read first and acted on second.
 *
 * `SidePanel` rather than `Dialog`: the row that opened it stays where it was,
 * and `useModalBehaviour` returns focus to that row's link on close, so a
 * keyboard walk down the table is not interrupted
 * (`plan/02-vendor-catalog.md` §9).
 */
export function ProductDetailPanel({ productId, onClose, onEdit }: ProductDetailPanelProps) {
  const { t, i18n } = useTranslation('vendorCatalog');
  const { showToast } = useToast();
  const { nameById } = useCategoryOptions();
  const [isWithdrawOpen, setWithdrawOpen] = useState(false);

  const detail = useVendorProductDetail(productId);
  const submit = useSubmitForReview(productId);
  const withdraw = useWithdrawFromSale(productId);

  const product: VendorProductDetail | undefined = detail.data;
  const status = product === undefined ? null : toProductStatus(product.status);
  const isDraft = status === 'DRAFT';
  const isPublished = status === 'PUBLISHED';

  const entries: readonly DataListEntry[] =
    product === undefined
      ? []
      : [
          { id: 'name', label: t('panel.fields.name'), value: product.name },
          { id: 'slug', label: t('panel.fields.slug'), value: product.slug },
          {
            id: 'category',
            label: t('panel.fields.category'),
            value:
              product.category.name !== ''
                ? product.category.name
                : nameById.get(product.categoryId),
          },
          {
            id: 'province',
            label: t('panel.fields.province'),
            value: product.originProvince.name,
          },
          {
            id: 'status',
            label: t('panel.fields.status'),
            value: (
              <StatusChip
                tone={isPublished ? 'success' : status === 'PENDING_REVIEW' ? 'warning' : 'neutral'}
                label={status === null ? t('status.unknown') : t(`status.${status}`)}
              />
            ),
          },
          {
            id: 'publishedAt',
            label: t('panel.fields.publishedAt'),
            value: formatDate(i18n.language, product.publishedAt),
          },
          {
            id: 'updatedAt',
            label: t('panel.fields.updatedAt'),
            value: formatDate(i18n.language, product.updatedAt),
          },
          {
            id: 'summary',
            label: t('panel.fields.summary'),
            value: product.summary,
            isStacked: true,
          },
          /*
           * `isFeatured` is a platform editorial tool, printed and never offered
           * as a control: a shop that can promote itself onto the home page is
           * the one bug this screen must not have (plan §5.5).
           */
          ...(product.isFeatured
            ? [
                {
                  id: 'featured',
                  label: t('panel.fields.featured'),
                  value: t('panel.featuredYes', { order: product.featuredSortOrder }),
                },
              ]
            : []),
        ];

  const productSubject =
    product === undefined
      ? undefined
      : subject('Product', {
          id: product.id,
          vendorId: product.vendorId,
          isPublished,
        });

  return (
    <SidePanel
      title={t('panel.title')}
      description={t('panel.description')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      width="lg"
      footer={
        product === undefined ? null : (
          <>
            <Button variant="outline" onClick={onEdit}>
              {t('actions.edit')}
            </Button>

            {/* Shown only where it is legal. `PENDING_REVIEW → PENDING_REVIEW`
                is not a transition the trigger allows, so hiding it is honest
                rather than defensive. */}
            {isDraft ? (
              <CanAction
                I="update"
                {...(productSubject === undefined ? {} : { this: productSubject })}
                mode="disable"
                reason={t('panel.submitOnlyDraft')}
              >
                <Button
                  isLoading={submit.isPending}
                  onClick={() => {
                    submit.mutate(undefined, {
                      onSuccess: () => {
                        showToast({ type: 'success', message: t('toast.submitted') });
                      },
                    });
                  }}
                >
                  {t('actions.submit')}
                </Button>
              </CanAction>
            ) : null}

            {isPublished ? (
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
          </>
        )
      }
    >
      {detail.isPending ? (
        <p className="text-muted-foreground text-body">{t('panel.loading')}</p>
      ) : detail.isError || product === undefined ? (
        <ErrorState
          isInline
          title={t('error.detailTitle')}
          description={t('error.description')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void detail.refetch();
              }}
            >
              {t('actions.retry')}
            </Button>
          }
        />
      ) : (
        <Stack gap="loose">
          <DataList entries={entries} fallback={t('panel.notPublished')} />

          <Section title={t('panel.variantsTitle')}>
            <ul className="divide-border divide-y">
              {product.variants.map((variant) => (
                <li key={variant.id} className="space-y-1 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-foreground font-semibold">{variant.name}</span>
                    <span className="text-muted-foreground text-label font-mono">
                      {variant.sku}
                    </span>
                    {variant.isDefault ? (
                      <Badge tone="primary">{t('panel.variantDefault')}</Badge>
                    ) : null}
                    {variant.isActive ? null : (
                      <Badge tone="danger">{t('panel.variantInactive')}</Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground text-label tabular-nums">
                    {formatPrice(i18n.language, variant.priceMinor)} ·{' '}
                    {t('panel.variantStock', { count: variant.stockQuantity })}
                  </p>
                  {variant.packagingSpec === null ? null : (
                    <p className="text-muted-foreground text-label">
                      {t('panel.variantPackaging')}: {variant.packagingSpec}
                    </p>
                  )}
                  {variant.netWeightGrams === null || variant.grossWeightGrams === null ? null : (
                    <p className="text-muted-foreground text-label tabular-nums">
                      {t('panel.variantWeight', {
                        net: variant.netWeightGrams,
                        gross: variant.grossWeightGrams,
                      })}
                    </p>
                  )}
                  {variant.lengthCm === null ||
                  variant.widthCm === null ||
                  variant.heightCm === null ? null : (
                    <p className="text-muted-foreground text-label tabular-nums">
                      {t('panel.variantDimensions', {
                        length: variant.lengthCm,
                        width: variant.widthCm,
                        height: variant.heightCm,
                      })}
                    </p>
                  )}
                  {variant.shelfLifeDays === null ? null : (
                    <p className="text-muted-foreground text-label tabular-nums">
                      {t('panel.variantShelfLife', { days: variant.shelfLifeDays })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('certification.listTitle')}>
            {product.certifications.length === 0 ? (
              <p className="text-muted-foreground text-body">{t('certification.listEmpty')}</p>
            ) : (
              <ul className="divide-border divide-y">
                {product.certifications.map((certification) => {
                  const expiry = certificationExpiry(certification.expiresAt);

                  return (
                    <li key={certification.id} className="space-y-1 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Star className="text-ocop-star size-4" aria-hidden="true" />
                        <span className="text-foreground font-semibold">
                          {t('ocop.stars', { count: certification.starRating })}
                        </span>
                        <Badge
                          tone={
                            expiry.state === 'EXPIRED'
                              ? 'danger'
                              : expiry.state === 'EXPIRING'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {t(`certification.state.${expiry.state}`)}
                        </Badge>
                        <Badge tone={certification.status === 'VERIFIED' ? 'success' : 'neutral'}>
                          {certification.status === 'VERIFIED'
                            ? t('certification.status.VERIFIED')
                            : certification.status === 'REVOKED'
                              ? t('certification.status.REVOKED')
                              : t('certification.status.PENDING')}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground text-label">
                        {t('certification.number')}: {certification.certificateNumber} ·{' '}
                        {t('certification.authority')}: {certification.issuingAuthority}
                      </p>
                      <p className="text-muted-foreground text-label">
                        {t('certification.validity')}:{' '}
                        {formatDate(i18n.language, certification.expiresAt)} ·{' '}
                        {expiry.state === 'EXPIRED'
                          ? t('certification.expired')
                          : t('certification.remaining', { days: expiry.daysRemaining })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            <ReadOnlyNote>{t('certification.readOnly')}</ReadOnlyNote>
          </Section>

          <Section title={t('panel.imagesTitle')}>
            {product.images.length === 0 ? (
              <p className="text-muted-foreground text-body">{t('panel.imagesEmpty')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {product.images.map((image) => (
                  <li key={image.id}>
                    {image.image === null ? null : (
                      <img
                        src={image.image.url}
                        alt={image.altText ?? image.image.altText}
                        className="border-border rounded-surface size-20 border object-cover"
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
            <ReadOnlyNote>{t('panel.imagesReadOnly')}</ReadOnlyNote>
          </Section>
        </Stack>
      )}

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
    </SidePanel>
  );
}
