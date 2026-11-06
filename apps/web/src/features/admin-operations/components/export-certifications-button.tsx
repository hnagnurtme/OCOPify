import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useExportCertifications } from '@/features/admin-operations/api/use-export-certifications';
import type { CertificationFilter } from '@/features/admin-operations/types';
import { Button, useToast } from '@/shared/ui';

export interface ExportCertificationsButtonProps {
  /** The filters on screen: the file holds what the table shows, every page of it. */
  filter: CertificationFilter;
}

/** "Xuất danh sách" (DR-0042 §7): outline, download icon, toast either way. */
export function ExportCertificationsButton({ filter }: ExportCertificationsButtonProps) {
  const { t } = useTranslation('adminOperations');
  const { showToast } = useToast();
  const exporter = useExportCertifications();

  return (
    <Button
      variant="outline"
      isLoading={exporter.isPending}
      onClick={() => {
        exporter.mutate(filter, {
          onSuccess: (result) => {
            showToast({
              type: 'success',
              message: t('certifications.export.done', { count: result.rowCount }),
            });
          },
          onError: () => {
            showToast({ type: 'error', message: t('certifications.export.failed') });
          },
        });
      }}
    >
      <Download className="size-4" aria-hidden="true" />
      {t('certifications.export.action')}
    </Button>
  );
}
