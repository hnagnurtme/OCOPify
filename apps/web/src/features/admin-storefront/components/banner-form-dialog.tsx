import { useTranslation } from 'react-i18next';

import { useAdminBannerDetail } from '@/features/admin-storefront/api/use-banners';
import type { AdminBannerDetail } from '@/features/admin-storefront/types';
import { Button, Dialog, ErrorState, Skeleton } from '@/shared/ui';

import { BannerForm } from './banner-form';

export interface BannerFormDialogProps {
  /** `undefined` adds a banner; an id edits that one. */
  bannerId: string | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * "Thêm Banner mới" (`447:20386`) and "Chỉnh sửa Banner" (`449:22130`).
 *
 * Editing reads the detail first: the list carries neither the description,
 * the mobile picture nor the CTA, and a form that opened blank on those would
 * clear them on save.
 */
export function BannerFormDialog({ bannerId, onClose, onSaved }: BannerFormDialogProps) {
  const { t } = useTranslation('adminStorefront');
  const isEditing = bannerId !== undefined;
  const detail = useAdminBannerDetail(bannerId);

  function body() {
    if (!isEditing) return <BannerForm detail={undefined} onCancel={onClose} onSaved={onSaved} />;
    if (detail.isError) {
      return (
        <ErrorState
          isInline
          title={t('banners.form.detailFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void detail.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      );
    }
    if (detail.data === undefined) {
      return (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label={t('common.loading')}>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      );
    }
    const loaded: AdminBannerDetail = detail.data;
    return <BannerForm key={loaded.id} detail={loaded} onCancel={onClose} onSaved={onSaved} />;
  }

  return (
    <Dialog
      title={isEditing ? t('banners.form.editTitle') : t('banners.form.createTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      width="md"
      closeOnOverlayClick={false}
    >
      {body()}
    </Dialog>
  );
}
