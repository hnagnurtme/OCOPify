import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { OCOP_MAX_STARS, OCOP_MIN_STARS } from '@repo/shared-types';

import type { ApplicationDocument, ApplicationProduct } from '@/features/vendor-onboarding/types';
import { ConfirmActionButton } from '@/shared/components';
import { Button, DateTimeField, EmptyState, Input, Select, Stack } from '@/shared/ui';

import { DocumentSlot, type LocalFile } from './document-slot';

export interface CertificateDraft {
  productName: string;
  starRating: string;
  /** Số quyết định; the reviewer checks it against the scan (DR-0055 Q63). */
  certificateNumber: string;
  issuingAuthority: string;
  issuedDate: string;
  expiresAt: string;
  /** The uploaded OCOP decision this certificate links to; `''` until one is. */
  documentFileId: string;
}

export interface CertificationStepProps {
  products: readonly ApplicationProduct[];
  /** The row being added or edited; `undefined` while the list is just shown. */
  draft: CertificateDraft | undefined;
  draftErrors: Partial<Record<keyof CertificateDraft, string>>;
  isReadOnly: boolean;
  isSaving: boolean;
  onDraftChange: (field: keyof CertificateDraft, value: string) => void;
  onStartDraft: () => void;
  onSaveDraft: () => void;
  onCancelDraft: () => void;
  onRemove: (productId: string) => void;
  /** The application's documents, for each certificate's decision scan. */
  documents: readonly ApplicationDocument[];
  /** The decision picked for the draft in this session; supplies its preview. */
  draftFile?: LocalFile | undefined;
  onUploadDecision: (file: File) => void;
}

/*
 * A saved certificate and the one being typed share one panel (Figma
 * 222:10695): a near-white surface with its own edge, the heading on a rule.
 */
const PANEL = 'border-border bg-background rounded-surface border p-5';
const PANEL_HEADING =
  'text-body text-foreground border-border mb-4 flex items-center gap-2 border-b pb-3 font-medium';

const STAR_OPTIONS = Array.from(
  { length: OCOP_MAX_STARS - OCOP_MIN_STARS + 1 },
  (_, index) => OCOP_MIN_STARS + index,
);

/**
 * Step 3: the OCOP certificates.
 *
 * Each card is a row on the server, not a line in a client-side array — a
 * cooperative may declare ten products, and holding them in form state means
 * one lost connection discards all ten. Adding writes immediately; the draft
 * below is only the row being typed.
 */
export function CertificationStep({
  products,
  draft,
  draftErrors,
  isReadOnly,
  isSaving,
  onDraftChange,
  onStartDraft,
  onSaveDraft,
  onCancelDraft,
  onRemove,
  documents,
  draftFile,
  onUploadDecision,
}: CertificationStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  return (
    <Stack gap="loose">
      {/* `tabIndex={-1}`: the step has no single control to blame for "no
          certificate yet", so the missing-item link focuses the heading. */}
      <header id="certification" tabIndex={-1}>
        <h1 className="text-title sm:text-heading text-foreground">{t('certification.title')}</h1>
        <p className="text-body text-muted-foreground mt-1">{t('certification.subtitle')}</p>
      </header>

      {products.length === 0 && draft === undefined ? (
        <EmptyState
          icon={<ShieldCheck className="size-6" aria-hidden="true" />}
          title={t('certification.empty')}
          description={t('certification.emptyHint')}
        />
      ) : null}

      {products.map((product, index) => (
        <section key={product.id} className={PANEL}>
          <div className={PANEL_HEADING}>
            <ShieldCheck className="text-primary size-4" aria-hidden="true" />
            <h2>{t('certification.cardTitle', { index: index + 1 })}</h2>
            <div className="flex-1" />
            {isReadOnly ? null : (
              <ConfirmActionButton
                isIconOnly
                size="sm"
                variant="ghost"
                icon={Trash2}
                label={t('certification.remove')}
                confirm={{
                  title: t('certification.remove'),
                  message: product.productName,
                  tone: 'danger',
                }}
                onConfirm={() => {
                  onRemove(product.id);
                }}
              />
            )}
          </div>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-label text-muted-foreground">{t('certification.productName')}</dt>
              <dd className="text-body text-foreground">{product.productName}</dd>
            </div>
            <div>
              <dt className="text-label text-muted-foreground">{t('certification.starRating')}</dt>
              <dd className="text-body text-foreground">
                {t('certification.stars', { count: product.starRating })}
              </dd>
            </div>
            <div>
              <dt className="text-label text-muted-foreground">
                {t('certification.certificateNumber')}
              </dt>
              <dd className="text-body text-foreground">
                {(product.certificateNumber ?? '') === '' ? (
                  <span className="text-destructive">{t('certification.missingValue')}</span>
                ) : (
                  product.certificateNumber
                )}
              </dd>
            </div>
            <div>
              <dt className="text-label text-muted-foreground">
                {t('certification.issuingAuthority')}
              </dt>
              <dd className="text-body text-foreground">
                {(product.issuingAuthority ?? '') === '' ? (
                  <span className="text-destructive">{t('certification.missingValue')}</span>
                ) : (
                  product.issuingAuthority
                )}
              </dd>
            </div>
          </dl>

          {/* The decision this product was certified by, shown as filed. */}
          <div className="mt-4">
            {product.documentFileId === null ? (
              <p className="text-label text-muted-foreground">{t('certification.noDocument')}</p>
            ) : (
              <DocumentSlot
                label={t('certification.document')}
                documentType="OCOP_CERTIFICATE"
                documentId={product.documentFileId}
                documents={documents}
                isReadOnly
                onUpload={() => undefined}
              />
            )}
          </div>
        </section>
      ))}

      {draft === undefined ? (
        isReadOnly ? null : (
          /* A dashed outline rather than a solid button: it adds a row, it does
             not advance the wizard, and the two must not look alike. */
          <Button
            variant="outline"
            isFullWidth
            className="border-primary border-dashed"
            onClick={onStartDraft}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('certification.add')}
          </Button>
        )
      ) : (
        /*
         * One certificate as Figma 222:10687 lays it out: its own numbered
         * panel, the name across the top, stars beside the validity window, and
         * the decision scan under them.
         */
        <section className={PANEL}>
          <h2 className={PANEL_HEADING}>
            <ShieldCheck className="text-primary size-4" aria-hidden="true" />
            {t('certification.cardTitle', { index: products.length + 1 })}
          </h2>

          <Stack gap="normal">
            <Input
              label={t('certification.productName')}
              placeholder={t('certification.productNamePlaceholder')}
              value={draft.productName}
              error={draftErrors.productName}
              onChange={(event) => {
                onDraftChange('productName', event.target.value);
              }}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('certification.certificateNumber')}
                placeholder={t('certification.certificateNumberPlaceholder')}
                value={draft.certificateNumber}
                error={draftErrors.certificateNumber}
                onChange={(event) => {
                  onDraftChange('certificateNumber', event.target.value);
                }}
              />
              <Input
                label={t('certification.issuingAuthority')}
                placeholder={t('certification.issuingAuthorityPlaceholder')}
                value={draft.issuingAuthority}
                error={draftErrors.issuingAuthority}
                onChange={(event) => {
                  onDraftChange('issuingAuthority', event.target.value);
                }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('certification.starRating')}
                value={draft.starRating}
                error={draftErrors.starRating}
                options={STAR_OPTIONS.map((stars) => ({
                  value: String(stars),
                  label: t('certification.stars', { count: stars }),
                }))}
                onChange={(event) => {
                  onDraftChange('starRating', event.target.value);
                }}
              />

              {/* Side by side, because the pair is one fact — a validity window —
                  and reading them a column apart invites swapping them. */}
              <div className="grid grid-cols-2 gap-2">
                <DateTimeField
                  label={t('certification.issuedDate')}
                  mode="date"
                  value={draft.issuedDate}
                  error={draftErrors.issuedDate}
                  onChange={(event) => {
                    onDraftChange('issuedDate', event.target.value);
                  }}
                />
                <DateTimeField
                  label={t('certification.expiresAt')}
                  mode="date"
                  value={draft.expiresAt}
                  error={draftErrors.expiresAt}
                  onChange={(event) => {
                    onDraftChange('expiresAt', event.target.value);
                  }}
                />
              </div>
            </div>

            <DocumentSlot
              label={t('certification.document')}
              documentType="OCOP_CERTIFICATE"
              documentId={draft.documentFileId === '' ? null : draft.documentFileId}
              documents={documents}
              localFile={draftFile}
              error={draftErrors.documentFileId}
              isReadOnly={false}
              onUpload={(file) => {
                onUploadDecision(file);
              }}
            />

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onCancelDraft}>
                {t('certification.cancel')}
              </Button>
              <Button isLoading={isSaving} onClick={onSaveDraft}>
                {t('certification.save')}
              </Button>
            </div>
          </Stack>
        </section>
      )}
    </Stack>
  );
}
