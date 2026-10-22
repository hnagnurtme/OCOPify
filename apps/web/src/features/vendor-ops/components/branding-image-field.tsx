import { ImagePlus } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  IMAGE_MIME_TYPES,
  rejectionFor,
  uploadVendorMedia,
} from '@/features/vendor-ops/api/upload-vendor-media';
import type { VendorMediaPurpose, VendorProfileImage } from '@/features/vendor-ops/types';
import { Alert, Button, Stack, UploadProgress } from '@/shared/ui';

interface BrandingImageFieldProps {
  label: string;
  buttonLabel: string;
  /**
   * The shop's name and its verified pill, which Figma `497:42335` puts where
   * the field label would otherwise sit. With a heading the label becomes the
   * accessible name of the file input and nothing more, so the block does not
   * print two titles over one image.
   */
  heading?: ReactNode;
  purpose: Extract<VendorMediaPurpose, 'STORE_LOGO' | 'STORE_COVER'>;
  current: VendorProfileImage | null;
  /** The new asset id, handed back so the form sends it with the rest. */
  onUploaded: (assetId: string, previewUrl: string) => void;
}

/**
 * "Thay logo".
 *
 * The image goes up on its own, before the form is saved: an upload is slow
 * and a form save is not, and tying them together means a shop that fixes a
 * typo also waits for a 4 MB photo. The id it returns is held by the form and
 * sent with `PATCH vendor/profile`, where the server checks the asset belongs
 * to this shop and was uploaded as branding (plan/07 §5).
 *
 * The type and size check runs before the request, so a doomed upload never
 * starts (DR-0001).
 */
export function BrandingImageField({
  label,
  buttonLabel,
  heading,
  purpose,
  current,
  onUploaded,
}: BrandingImageFieldProps) {
  const { t } = useTranslation('vendorOps');
  const inputRef = useRef<HTMLInputElement>(null);
  const [percent, setPercent] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function onPick(file: File): Promise<void> {
    const rejection = rejectionFor(file, purpose);
    if (rejection !== null) {
      setError(
        rejection === 'too-large'
          ? t('certifications.upload.tooLarge')
          : t('certifications.upload.wrongType'),
      );
      return;
    }

    setError(null);
    setPercent(0);
    setIsUploading(true);

    try {
      const asset = await uploadVendorMedia(file, purpose, setPercent);
      const url = asset.publicUrl ?? null;
      setPreview(url);
      onUploaded(asset.id, url ?? '');
    } catch {
      setError(t('settings.logo.failed'));
    } finally {
      setIsUploading(false);
    }
  }

  const shownUrl = preview ?? current?.url ?? null;

  return (
    <Stack gap="tight">
      {heading === undefined ? (
        <p className="text-foreground text-label font-semibold">{label}</p>
      ) : null}

      <div className="flex items-center gap-4">
        {shownUrl === null ? (
          <div className="bg-muted text-muted-foreground rounded-surface flex size-20 shrink-0 items-center justify-center">
            <ImagePlus className="size-6" aria-hidden="true" />
          </div>
        ) : (
          <img
            src={shownUrl}
            alt={current?.altText ?? label}
            className="rounded-surface border-border size-20 shrink-0 border object-cover"
          />
        )}

        <div className="space-y-1.5">
          {heading}
          <p className="text-muted-foreground text-label">{t('settings.logo.hint')}</p>
          <Button
            variant="outline"
            size="sm"
            isLoading={isUploading}
            onClick={() => {
              inputRef.current?.click();
            }}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>

      {isUploading ? (
        <UploadProgress
          status="uploading"
          percent={percent}
          fileName={t('settings.logo.uploading')}
          progressLabel={t('common.uploading')}
          retryLabel={t('common.retry')}
          removeLabel={t('common.remove')}
        />
      ) : null}

      {error === null ? null : <Alert tone="danger">{error}</Alert>}

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_MIME_TYPES.join(',')}
        className="sr-only"
        aria-label={buttonLabel}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Reset the control so picking the same file twice fires again.
          const input = inputRef.current;
          if (input !== null) input.value = '';
          if (file !== undefined) void onPick(file);
        }}
      />
    </Stack>
  );
}
