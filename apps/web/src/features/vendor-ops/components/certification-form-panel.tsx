import { FileCheck2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  DOCUMENT_MIME_TYPES,
  rejectionFor,
  uploadVendorMedia,
} from '@/features/vendor-ops/api/upload-vendor-media';
import {
  useCreateCertification,
  useUpdateCertification,
} from '@/features/vendor-ops/api/use-certifications';
import { CERTIFICATION_TYPES, type VendorCertification } from '@/features/vendor-ops/types';
import {
  Alert,
  Button,
  Input,
  Select,
  SidePanel,
  Stack,
  StickyFormBar,
  UploadProgress,
} from '@/shared/ui';

interface FormValues {
  certificationType: (typeof CERTIFICATION_TYPES)[number];
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
}

function toDateInput(iso: string): string {
  return iso.slice(0, 10);
}

/** A date input gives a day; the API wants an instant. */
function toIso(day: string): string {
  return new Date(`${day}T00:00:00`).toISOString();
}

interface CertificationFormPanelProps {
  /** `undefined` means "new"; a record means "edit that draft". */
  certification: VendorCertification | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * The form behind "Khai hồ sơ mới" and "Sửa hồ sơ".
 *
 * A certificate always starts as a draft — the server refuses anything else,
 * and so does `trg_vendor_certifications_vendor_insert_guard` — so this panel
 * saves a draft and the card then offers "Nộp hồ sơ gia hạn" separately. Two
 * buttons, two acts: saving is not submitting (plan/07 §3.3).
 *
 * The scan uploads on its own, before the form is saved, and only its id is
 * sent. The file goes to the private bucket and stays `PENDING` until the
 * platform reviews the certificate (DR-0025 Q27).
 */
export function CertificationFormPanel({
  certification,
  onClose,
  onSaved,
}: CertificationFormPanelProps) {
  const { t } = useTranslation('vendorOps');
  const isEditing = certification !== undefined;
  const inputRef = useRef<HTMLInputElement>(null);

  const createCertification = useCreateCertification();
  const updateCertification = useUpdateCertification();

  const [documentAssetId, setDocumentAssetId] = useState<string | null>(
    certification?.documentAssetId ?? null,
  );
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues:
      certification === undefined
        ? {
            certificationType: 'FOOD_SAFETY',
            certificateNumber: '',
            issuingAuthority: '',
            issuedAt: '',
            expiresAt: '',
          }
        : {
            certificationType: certification.certificationType,
            certificateNumber: certification.certificateNumber,
            issuingAuthority: certification.issuingAuthority,
            issuedAt: toDateInput(certification.issuedAt),
            expiresAt: toDateInput(certification.expiresAt),
          },
  });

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
    } catch {
      setUploadError(t('certifications.upload.failed'));
    } finally {
      setIsUploading(false);
    }
  }

  async function onSubmit(values: FormValues): Promise<void> {
    if (documentAssetId === null) {
      setUploadError(t('certifications.errors.documentRequired'));
      return;
    }

    const body = {
      certificationType: values.certificationType,
      certificateNumber: values.certificateNumber.trim(),
      issuingAuthority: values.issuingAuthority.trim(),
      issuedAt: toIso(values.issuedAt),
      expiresAt: toIso(values.expiresAt),
      documentAssetId,
    };

    if (isEditing) {
      await updateCertification.mutateAsync({ id: certification.id, body });
      onSaved(t('certifications.toast.updated'));
      return;
    }

    await createCertification.mutateAsync(body);
    onSaved(t('certifications.toast.created'));
  }

  const isSaving = createCertification.isPending || updateCertification.isPending;
  const saveError = createCertification.error ?? updateCertification.error;

  return (
    <SidePanel
      title={isEditing ? t('certifications.actions.edit') : t('certifications.actions.create')}
      closeLabel={t('certifications.actions.close')}
      onClose={onClose}
      width="lg"
      closeOnOverlayClick={false}
      isFlush
    >
      <form
        noValidate
        className="flex h-full flex-col"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="loose" className="min-h-0 flex-1 overflow-y-auto p-4">
          {saveError === null ? null : <Alert tone="danger">{saveError.message}</Alert>}

          <Select
            label={t('certifications.fields.type')}
            options={CERTIFICATION_TYPES.map((value) => ({
              value,
              label: t(`certifications.type.${value}`),
            }))}
            {...register('certificationType', {
              required: t('certifications.errors.typeRequired'),
            })}
          />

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
                validate: (value, formValues) =>
                  new Date(value).getTime() > new Date(formValues.issuedAt).getTime() ||
                  t('certifications.errors.dateOrder'),
              })}
            />
          </div>

          <Stack gap="tight">
            <p className="text-foreground text-label font-semibold">
              {t('certifications.fields.document')}
            </p>

            <Stack direction="row" gap="snug">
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
              {documentAssetId === null || isUploading ? null : (
                <span className="text-success text-label inline-flex items-center gap-1">
                  <FileCheck2 className="size-4" aria-hidden="true" />
                  {t('certifications.upload.done')}
                </span>
              )}
            </Stack>

            <p className="text-muted-foreground text-label">{t('certifications.upload.hint')}</p>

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
                // Reset the control so picking the same file twice fires again.
                const input = inputRef.current;
                if (input !== null) input.value = '';
                if (file !== undefined) void onPickDocument(file);
              }}
            />
          </Stack>
        </Stack>

        <StickyFormBar>
          <Button variant="outline" onClick={onClose}>
            {t('certifications.actions.cancel')}
          </Button>
          <Button type="submit" isLoading={isSaving}>
            {t('certifications.actions.saveDraft')}
          </Button>
        </StickyFormBar>
      </form>
    </SidePanel>
  );
}
