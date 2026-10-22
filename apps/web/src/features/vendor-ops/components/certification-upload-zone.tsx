import { FilePlus2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button, Stack } from '@/shared/ui';

export interface CertificationUploadZoneProps {
  onStart: () => void;
}

/**
 * The dashed panel that starts a new certificate (Figma `Upload-Zone`).
 *
 * Figma draws it as a drop target. It is a button instead: the scan cannot be
 * stored on its own — the upload needs the type, the number and the authority
 * that the form panel collects, and the file goes to the private bucket only
 * once a draft owns it (DR-0023). A rectangle that accepts a dropped file and
 * then asks for five fields anyway is a promise the surface cannot keep, so the
 * panel does the asking first (DR-0028).
 */
export function CertificationUploadZone({ onStart }: CertificationUploadZoneProps) {
  const { t } = useTranslation('vendorOps');

  return (
    <div className="border-primary bg-card rounded-overlay flex flex-col items-center justify-center gap-3 border border-dashed p-8 text-center">
      <span className="text-primary">
        <FilePlus2 className="size-8" aria-hidden="true" />
      </span>

      <Stack gap="tight">
        <p className="text-foreground text-heading">{t('certifications.uploadZone.title')}</p>
        <p className="text-muted-foreground text-body">{t('certifications.uploadZone.hint')}</p>
      </Stack>

      <Button onClick={onStart}>{t('certifications.uploadZone.action')}</Button>
    </div>
  );
}
