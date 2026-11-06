import { ImagePlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  IMAGE_MIME_TYPES,
  rejectionFor,
  uploadVendorMedia,
} from '@/features/vendor-ops/api/upload-vendor-media';
import type { VendorMediaPurpose, VendorProfileImage } from '@/features/vendor-ops/types';
import { cn } from '@/lib/utils';
import { Alert, Button, Stack, UploadProgress } from '@/shared/ui';

interface BrandingImageFieldProps {
  label: string;
  buttonLabel: string;
  /** `logo` is the round mark centred over its button; `cover` the wide banner. */
  shape: 'logo' | 'cover';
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
  shape,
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
  const isLogo = shape === 'logo';

  const button = (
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
  );

  return (
    <Stack gap="tight" className={isLogo ? 'items-center' : undefined}>
      <p className={cn('text-muted-foreground text-label', isLogo && 'text-center')}>{label}</p>

      {shownUrl === null ? (
        <div
          className={cn(
            'bg-muted text-muted-foreground border-border flex items-center justify-center border border-dashed',
            isLogo ? 'rounded-pill size-24' : 'rounded-surface h-36 w-full',
          )}
        >
          <ImagePlus className="size-6" aria-hidden="true" />
        </div>
      ) : (
        <img
          src={shownUrl}
          alt={current?.altText ?? label}
          className={cn(
            'border-border border',
            isLogo
              ? 'rounded-pill size-24 object-cover'
              : 'rounded-surface max-h-72 w-auto max-w-full',
          )}
        />
      )}

      <div className={cn('space-y-1.5', isLogo && 'text-center')}>
        {button}
        {isLogo ? null : (
          <p className="text-muted-foreground text-label">{t('settings.logo.hint')}</p>
        )}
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
