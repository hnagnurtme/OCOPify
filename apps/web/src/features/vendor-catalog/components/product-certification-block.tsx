import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useDeclareProductCertification } from '@/features/vendor-catalog/api/use-product-media-mutations';
import { CertificationCard } from '@/features/vendor-catalog/components/certification-card';
import { CertificationDraftFields } from '@/features/vendor-catalog/components/certification-draft-fields';
import type { MediaQueue } from '@/features/vendor-catalog/hooks/use-media-queue';
import {
  BLANK_CERTIFICATION_DRAFT,
  certificationDraftIssue,
  toDeclareBody,
  type CertificationDraft,
} from '@/features/vendor-catalog/media-queue';
import type { VendorProductCertification } from '@/features/vendor-catalog/types';
import { uploadVendorMedia } from '@/features/vendor-ops';
import { Alert, Button, Stack, UploadProgress, buttonVariants, useToast } from '@/shared/ui';

/** A declaration the platform has not finished with: a second one is a 409 (Q69). */
function isOpen(certification: VendorProductCertification): boolean {
  return (
    !certification.isCurrent &&
    (certification.status === 'PENDING' || certification.status === 'NEED_INFO')
  );
}

export interface ProductCertificationBlockProps {
  productId: string | undefined;
  /** Newest-current first, as the form orders them. */
  certifications: readonly VendorProductCertification[];
  queue: MediaQueue;
  isReadOnly: boolean;
}

/**
 * The certificate block of the product form (DR-0055 §3, §4).
 *
 * A product with no current certificate can declare one here; it is stored as
 * `PENDING` and the platform verifies it from the compliance queue. A product
 * that already has one is renewed from the certificates screen instead — the
 * API answers 409 to a second declaration — so this block points there rather
 * than offering a form that can only fail.
 */
export function ProductCertificationBlock({
  productId,
  certifications,
  queue,
  isReadOnly,
}: ProductCertificationBlockProps) {
  const { t } = useTranslation('vendorCatalog');
  const { showToast } = useToast();
  const declare = useDeclareProductCertification();

  const [localDraft, setLocalDraft] = useState<CertificationDraft>(BLANK_CERTIFICATION_DRAFT);
  const [fileError, setFileError] = useState<string | undefined>(undefined);
  const [gap, setGap] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | null>(null);

  const isEditing = productId !== undefined;
  const hasCurrent = certifications.some((entry) => entry.isCurrent);
  const hasOpen = certifications.some(isOpen);

  const draft = isEditing ? localDraft : queue.certification;

  function change(patch: Partial<CertificationDraft>): void {
    setGap(null);
    if (isEditing) setLocalDraft((current) => ({ ...current, ...patch }));
    else queue.changeCertification(patch);
  }

  /** Why the draft cannot go yet, in words; `null` when it can. */
  function wordsFor(value: CertificationDraft, allowEmpty: boolean): string | null {
    const issue = certificationDraftIssue(value, allowEmpty);
    return issue === null ? null : t(`certification.errors.${issue}`);
  }

  async function onDeclare(): Promise<void> {
    if (productId === undefined) return;

    const issue = wordsFor(localDraft, false);
    const file = localDraft.file;
    if (issue !== null || file === null) {
      setGap(issue ?? t('certification.errors.incomplete'));
      return;
    }

    setPercent(0);
    try {
      const asset = await uploadVendorMedia(file, 'CERTIFICATION_DOCUMENT', setPercent);
      await declare.mutateAsync({ productId, body: toDeclareBody(localDraft, asset.id) });
      setLocalDraft(BLANK_CERTIFICATION_DRAFT);
      showToast({ type: 'success', message: t('certification.toast.declared') });
    } catch {
      setGap(t('certification.errors.declareFailed'));
    } finally {
      setPercent(null);
    }
  }

  const createGap =
    isEditing || !queue.hasCertificationGap ? null : wordsFor(queue.certification, true);

  return (
    <Stack gap="normal">
      {certifications.length === 0 ? (
        isEditing || isReadOnly ? (
          <p className="text-muted-foreground text-body">{t('certification.listEmpty')}</p>
        ) : null
      ) : (
        <Stack gap="snug">
          {certifications.map((certification) => (
            <CertificationCard key={certification.id} certification={certification} />
          ))}
        </Stack>
      )}

      {isReadOnly ? null : hasCurrent ? (
        <Alert
          tone="info"
          action={
            <Link
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
              to="/vendor/certifications"
            >
              {t('certification.renewAction')}
            </Link>
          }
        >
          {t('certification.hasCurrent')}
        </Alert>
      ) : hasOpen ? (
        <Alert tone="info">{t('certification.awaitingReview')}</Alert>
      ) : (
        <Stack gap="normal">
          <p className="text-muted-foreground text-label">
            {isEditing ? t('certification.declareHint') : t('certification.queuedHint')}
          </p>

          <CertificationDraftFields
            draft={draft}
            onChange={change}
            fileError={fileError}
            onFileError={setFileError}
            isDisabled={percent !== null || queue.isSending}
          />

          {percent === null ? null : (
            <UploadProgress
              status="uploading"
              percent={percent}
              fileName={draft.file?.name ?? ''}
              progressLabel={t('images.uploading')}
              retryLabel={t('images.retry')}
              removeLabel={t('images.cancel')}
            />
          )}

          {(isEditing ? gap : createGap) === null ? null : (
            <Alert tone="danger">{isEditing ? gap : createGap}</Alert>
          )}

          {isEditing ? (
            <div>
              <Button
                variant="outline"
                size="sm"
                isLoading={percent !== null}
                onClick={() => {
                  void onDeclare();
                }}
              >
                {t('certification.declareAction')}
              </Button>
            </div>
          ) : null}
        </Stack>
      )}
    </Stack>
  );
}
