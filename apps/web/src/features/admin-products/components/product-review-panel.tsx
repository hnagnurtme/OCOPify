import { Info, Star } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useArchiveProduct,
  useUpdateAdminProduct,
} from '@/features/admin-products/api/use-admin-product-mutations';
import { useAdminProductDetail } from '@/features/admin-products/api/use-admin-products';
import { formatDate, formatPrice } from '@/features/admin-products/format';
import {
  isActionLegal,
  toProductStatus,
  type AdminProductDetail,
} from '@/features/admin-products/types';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataList,
  ErrorState,
  SidePanel,
  Stack,
  StatusChip,
  useToast,
  type DataListEntry,
} from '@/shared/ui';

import { FeaturedEditor } from './featured-editor';

export interface ProductReviewPanelProps {
  productId: string;
  onClose: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-foreground text-heading font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/**
 * A note that explains why a region of the panel is read-only. A sentence, not
 * a disabled control: an upload box that cannot upload promises a feature that
 * does not exist, and one line saying who owns the region is shorter and true.
 */
function ReadOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground text-label flex items-start gap-2">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * What a reviewer has to see before publishing: the attributes, every variant,
 * the OCOP certificates and the images — the four regions the seven publication
 * checks read (`product-publication.service.ts`).
 *
 * `SidePanel` rather than `Dialog`: the row that opened it stays where it was,
 * and `useModalBehaviour` returns focus to that row's link on close, so the two
 * publication buttons of that same row are one Escape away. That is why this
 * panel does not repeat them (DR-0018, decision 12).
 */
export function ProductReviewPanel({ productId, onClose }: ProductReviewPanelProps) {
  const { t, i18n } = useTranslation('adminProducts');
  const { showToast } = useToast();
  const [isArchiveOpen, setArchiveOpen] = useState(false);

  const detail = useAdminProductDetail(productId);
  const archive = useArchiveProduct();
  const update = useUpdateAdminProduct();

  const product: AdminProductDetail | undefined = detail.data;
  const status = product === undefined ? null : toProductStatus(product.status);

  const entries: readonly DataListEntry[] =
    product === undefined
      ? []
      : [
          { id: 'name', label: t('panel.fields.name'), value: product.name },
          { id: 'slug', label: t('panel.fields.slug'), value: product.slug },
          {
            id: 'vendor',
            label: t('panel.fields.vendor'),
            value: product.vendor.displayName,
          },
          { id: 'category', label: t('panel.fields.category'), value: product.category.name },
          { id: 'province', label: t('panel.fields.province'), value: product.originProvince.name },
          {
            id: 'status',
            label: t('panel.fields.status'),
            value: (
              <StatusChip
                tone={
                  status === 'PUBLISHED'
                    ? 'success'
                    : status === 'PENDING_REVIEW'
                      ? 'warning'
                      : 'neutral'
                }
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
        ];

  return (
    <SidePanel
      title={t('panel.title')}
      description={t('panel.description')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      width="lg"
      footer={
        product === undefined ? null : (
          <Button
            variant="destructive"
            disabled={!isActionLegal('archive', status)}
            {...(isActionLegal('archive', status) ? {} : { title: t('actions.archiveBlocked') })}
            onClick={() => {
              setArchiveOpen(true);
            }}
          >
            {t('actions.archive')}
          </Button>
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
          {/* A refused archive says why, verbatim, and stays on screen: the
              reason is a sentence from the service, not a status code. */}
          {archive.error === null ? null : <Alert tone="danger">{archive.error.message}</Alert>}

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
                  {variant.shelfLifeDays === null ? null : (
                    <p className="text-muted-foreground text-label tabular-nums">
                      {t('panel.variantShelfLife', { days: variant.shelfLifeDays })}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('panel.certificationsTitle')}>
            {product.certifications.length === 0 ? (
              <p className="text-muted-foreground text-body">{t('panel.certificationsEmpty')}</p>
            ) : (
              <ul className="divide-border divide-y">
                {product.certifications.map((certification) => (
                  <li key={certification.id} className="space-y-1 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Star className="text-ocop-star size-4" aria-hidden="true" />
                      <span className="text-foreground font-semibold">
                        {t('ocop.stars', { count: certification.starRating })}
                      </span>
                      {certification.isCurrent ? (
                        <Badge tone="primary">{t('panel.certificationCurrent')}</Badge>
                      ) : null}
                      <Badge tone={certification.status === 'VERIFIED' ? 'success' : 'neutral'}>
                        {certification.status === 'VERIFIED'
                          ? t('panel.certificationStatus.VERIFIED')
                          : certification.status === 'REVOKED'
                            ? t('panel.certificationStatus.REVOKED')
                            : t('panel.certificationStatus.PENDING')}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-label">
                      {t('panel.certificationNumber')}: {certification.certificateNumber} ·{' '}
                      {t('panel.certificationAuthority')}: {certification.issuingAuthority}
                    </p>
                    <p className="text-muted-foreground text-label tabular-nums">
                      {t('panel.certificationExpiry')}:{' '}
                      {formatDate(i18n.language, certification.expiresAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <ReadOnlyNote>{t('panel.certificationsReadOnly')}</ReadOnlyNote>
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

          <Section title={t('featured.title')}>
            <FeaturedEditor
              isFeatured={product.isFeatured}
              featuredSortOrder={product.featuredSortOrder}
              isPending={update.isPending}
              {...(update.error === null ? {} : { error: update.error.message })}
              onSave={(next) => {
                update.mutate(
                  { id: productId, body: next },
                  {
                    onSuccess: () => {
                      showToast({ type: 'success', message: t('toast.featuredSaved') });
                    },
                  },
                );
              }}
            />
          </Section>
        </Stack>
      )}

      {isArchiveOpen ? (
        <ConfirmDialog
          title={t('panel.archiveTitle')}
          message={t('panel.archiveMessage')}
          confirmLabel={t('actions.archive')}
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          isPending={archive.isPending}
          onCancel={() => {
            setArchiveOpen(false);
          }}
          onConfirm={() => {
            archive.mutate(
              { id: productId },
              {
                onSuccess: () => {
                  setArchiveOpen(false);
                  showToast({ type: 'success', message: t('toast.archived') });
                  onClose();
                },
              },
            );
          }}
        />
      ) : null}
    </SidePanel>
  );
}
