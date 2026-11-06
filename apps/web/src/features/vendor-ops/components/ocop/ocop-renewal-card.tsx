import { FileCheck2, Send } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  DOCUMENT_MIME_TYPES,
  rejectionFor,
  uploadVendorMedia,
} from '@/features/vendor-ops/api/upload-vendor-media';
import {
  useRenewOcopCertification,
  useResubmitOcopRenewal,
} from '@/features/vendor-ops/api/use-ocop-certifications';
import type { OcopCertification } from '@/features/vendor-ops/types';
import {
  Alert,
  Button,
  Card,
  Input,
  StepChain,
  UploadProgress,
  useToast,
  type StepChainEntry,
  type StepChainState,
} from '@/shared/ui';

interface FormValues {
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
}

/** A date input gives a day; the API wants an instant. */
function toIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

export interface OcopRenewalCardProps {
  /** The certificate being renewed. */
  certification: OcopCertification;
  /** The open renewal that points at it, when one was already submitted. */
  openRenewal: OcopCertification | undefined;
}

/**
 * Figma `497:42643`: "Nộp hồ sơ gia hạn", three steps and a submit button.
 *
 * Three differences from the drawing, all from DR-0054: one document, not
 * three (the row holds one `document_asset_id`); the number, authority and
 * dates are asked for, because a renewal is a new certificate and the platform
 * cannot verify a file without them; and there is no "Lưu nháp", because the
 * API has no draft state for a star certificate: a submitted renewal is
 * `PENDING` at once.
 */
export function OcopRenewalCard({ certification, openRenewal }: OcopRenewalCardProps) {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const renew = useRenewOcopCertification();
  const resubmit = useResubmitOcopRenewal();

  const [documentAssetId, setDocumentAssetId] = useState<string | null>(null);
  const [documentName, setDocumentName] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      certificateNumber: '',
      issuingAuthority: certification.issuingAuthority,
      issuedAt: '',
      expiresAt: '',
    },
  });

  const values = watch();
  const hasFields =
    values.certificateNumber.trim() !== '' &&
    values.issuingAuthority.trim() !== '' &&
    values.issuedAt !== '' &&
    values.expiresAt !== '';

  async function onPickDocument(file: File): Promise<void> {
    const rejection = rejectionFor(file, 'CERTIFICATION_DOCUMENT');
    if (rejection !== null) {
      setUploadError(
        rejection === 'too-large'
          ? t('certifications.upload.tooLarge')
          : t('certifications.upload.wrongType'),
      );
      return;
    }

    setUploadError(null);
    setUploadPercent(0);
    setIsUploading(true);
    try {
      const asset = await uploadVendorMedia(file, 'CERTIFICATION_DOCUMENT', setUploadPercent);
      setDocumentAssetId(asset.id);
      setDocumentName(file.name);
    } catch {
      setUploadError(t('certifications.upload.failed'));
    } finally {
      setIsUploading(false);
    }
  }

  function onSubmit(form: FormValues): void {
    if (documentAssetId === null) {
      setUploadError(t('certifications.errors.documentRequired'));
      return;
    }
    // A renewal the platform sent back is corrected in place; a first one is created.
    const send = openRenewal?.status === 'NEED_INFO' ? resubmit : renew;
    send.mutate(
      {
        id: openRenewal?.status === 'NEED_INFO' ? openRenewal.id : certification.id,
        body: {
          certificateNumber: form.certificateNumber.trim(),
          issuingAuthority: form.issuingAuthority.trim(),
          issuedAt: toIso(form.issuedAt),
          expiresAt: toIso(form.expiresAt),
          documentAssetId,
        },
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('ocop.renewal.submitted') });
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  const isNeedInfo = openRenewal?.status === 'NEED_INFO';
  const isWaiting = openRenewal !== undefined && !isNeedInfo;

  const steps: [StepChainState, StepChainState, StepChainState] = isWaiting
    ? ['done', 'done', 'waiting']
    : documentAssetId === null
      ? ['current', 'pending', 'pending']
      : hasFields
        ? ['done', 'done', 'current']
        : ['done', 'current', 'pending'];

  const entries: StepChainEntry[] = [
    { id: 'upload', label: t('ocop.renewal.steps.upload'), state: steps[0] },
    { id: 'check', label: t('ocop.renewal.steps.check'), state: steps[1] },
    { id: 'submit', label: t('ocop.renewal.steps.submit'), state: steps[2] },
  ];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-foreground text-heading">{t('ocop.renewal.title')}</h2>
        <p className="text-muted-foreground text-caption">
          {t('ocop.renewal.subtitle', {
            name: certification.productName,
            number: certification.certificateNumber,
          })}
        </p>
      </div>

      <StepChain label={t('ocop.renewal.stepsLabel')} entries={entries} />

      {isWaiting ? <Alert tone="info">{t('ocop.renewal.waiting')}</Alert> : null}
      {isNeedInfo ? (
        <Alert tone="warning">
          {t('ocop.renewal.needInfo', { note: openRenewal.reviewNote ?? '' })}
        </Alert>
      ) : null}

      {isWaiting ? null : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            void handleSubmit(onSubmit)(event);
          }}
        >
          <Input
            label={t('certifications.fields.number')}
            error={errors.certificateNumber?.message}
            {...register('certificateNumber', {
              required: t('certifications.errors.numberRequired'),
            })}
          />
          <Input
            label={t('certifications.fields.authority')}
            error={errors.issuingAuthority?.message}
            {...register('issuingAuthority', {
              required: t('certifications.errors.authorityRequired'),
            })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="date"
              label={t('certifications.fields.issuedAt')}
              error={errors.issuedAt?.message}
              {...register('issuedAt', { required: t('certifications.errors.datesRequired') })}
            />
            <Input
              type="date"
              label={t('certifications.fields.expiresAt')}
              error={errors.expiresAt?.message}
              {...register('expiresAt', {
                required: t('certifications.errors.datesRequired'),
                validate: (value, form) =>
                  new Date(value).getTime() > new Date(form.issuedAt).getTime() ||
                  t('certifications.errors.dateOrder'),
              })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-foreground text-label font-semibold">
              {t('certifications.fields.document')}
            </p>
            {documentName === null ? null : (
              <p className="text-success text-label inline-flex items-center gap-2">
                <FileCheck2 className="size-4" aria-hidden="true" />
                {documentName}
              </p>
            )}
            <div>
              <Button
                variant="outline"
                size="sm"
                isLoading={isUploading}
                onClick={() => {
                  inputRef.current?.click();
                }}
              >
                {t('certifications.upload.label')}
              </Button>
            </div>
            <p className="text-muted-foreground text-caption">{t('certifications.upload.hint')}</p>
            {isUploading ? (
              <UploadProgress
                status="uploading"
                percent={uploadPercent}
                fileName={t('certifications.upload.uploading')}
                progressLabel={t('common.uploading')}
                retryLabel={t('common.retry')}
                removeLabel={t('common.remove')}
              />
            ) : null}
            {uploadError === null ? null : <Alert tone="danger">{uploadError}</Alert>}
            <input
              ref={inputRef}
              type="file"
              accept={DOCUMENT_MIME_TYPES.join(',')}
              className="sr-only"
              aria-label={t('certifications.upload.label')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                const input = inputRef.current;
                if (input !== null) input.value = '';
                if (file !== undefined) void onPickDocument(file);
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-success text-label font-semibold">
              {documentAssetId !== null && hasFields ? t('ocop.renewal.ready') : null}
            </p>
            <Button type="submit" isLoading={renew.isPending || resubmit.isPending}>
              <Send className="size-4" aria-hidden="true" />
              {isNeedInfo ? t('ocop.renewal.resubmit') : t('certifications.actions.submit')}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
