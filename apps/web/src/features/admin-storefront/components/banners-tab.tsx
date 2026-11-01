import { Images, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useArchiveBanner,
  usePublishBanner,
  useUnpublishBanner,
} from '@/features/admin-storefront/api/use-banner-mutations';
import { useAdminBanners } from '@/features/admin-storefront/api/use-banners';
import type { AdminBannerSummary } from '@/features/admin-storefront/types';
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Skeleton,
  Stack,
  useToast,
} from '@/shared/ui';

import { BannerCard, type BannerAction } from './banner-card';
import { BannerFormDialog } from './banner-form-dialog';
import { TabHeading } from './tab-heading';

type ConfirmAction = Exclude<BannerAction, 'edit'>;

interface PendingConfirm {
  banner: AdminBannerSummary;
  action: ConfirmAction;
}

/** `undefined`: closed; `null`: adding; an id: editing. */
type FormTarget = string | null | undefined;

const SKELETON_TILES = ['a', 'b', 'c', 'd'] as const;

/**
 * "Banner Trang chủ" (`396:18447`). Hide, show and delete each go through one
 * `ConfirmDialog` owned here, so only one can be open and the card stays dumb.
 *
 * A refusal (409 / 422) is printed in an `Alert` that stays until the next
 * action, not in a toast: the sentence names what to fix — the CTA target is
 * no longer public, the picture is not published — and a toast takes it away
 * before it is read (DR-0018 decision 9).
 */
export function BannersTab() {
  const { t } = useTranslation('adminStorefront');
  const { showToast } = useToast();
  const banners = useAdminBanners();
  const publish = usePublishBanner();
  const unpublish = useUnpublishBanner();
  const archive = useArchiveBanner();

  const [formTarget, setFormTarget] = useState<FormTarget>(undefined);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [refusal, setRefusal] = useState<{ name: string; detail: string } | null>(null);

  const isMutating = publish.isPending || unpublish.isPending || archive.isPending;
  const now = new Date();

  function onAction(banner: AdminBannerSummary, action: BannerAction): void {
    setRefusal(null);
    if (action === 'edit') setFormTarget(banner.id);
    else setConfirm({ banner, action });
  }

  function onConfirm(): void {
    if (confirm === null) return;
    const { banner, action } = confirm;
    const mutation = action === 'hide' ? unpublish : action === 'show' ? publish : archive;
    mutation.mutate(
      { id: banner.id },
      {
        onSuccess: () => {
          setConfirm(null);
          showToast({ type: 'success', message: t(`banners.toast.${action}`) });
        },
        onError: (error) => {
          setConfirm(null);
          setRefusal({ name: banner.title, detail: error.message });
        },
      },
    );
  }

  function content() {
    if (banners.isError) {
      return (
        <ErrorState
          title={t('banners.loadFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void banners.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      );
    }
    if (banners.data === undefined) {
      return (
        <div
          className="grid gap-4 md:grid-cols-2"
          aria-busy="true"
          aria-label={t('common.loading')}
        >
          {SKELETON_TILES.map((key) => (
            <Skeleton key={key} className="aspect-video w-full" />
          ))}
        </div>
      );
    }
    if (banners.data.items.length === 0) {
      return (
        <EmptyState
          icon={<Images className="size-8" aria-hidden="true" />}
          title={t('banners.empty.title')}
          description={t('banners.empty.description')}
        />
      );
    }
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {banners.data.items.map((banner) => (
          <BannerCard
            key={banner.id}
            banner={banner}
            now={now}
            isPending={isMutating && confirm?.banner.id === banner.id}
            onAction={(action) => {
              onAction(banner, action);
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <Stack gap="normal">
      <TabHeading
        title={t('banners.title')}
        description={t('banners.description')}
        action={
          <Button
            onClick={() => {
              setRefusal(null);
              setFormTarget(null);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('banners.add')}
          </Button>
        }
      />

      {refusal === null ? null : (
        <Alert tone="danger" title={t('banners.refusal', { name: refusal.name })}>
          {refusal.detail}
        </Alert>
      )}

      {content()}

      {formTarget === undefined ? null : (
        <BannerFormDialog
          bannerId={formTarget ?? undefined}
          onClose={() => {
            setFormTarget(undefined);
          }}
          onSaved={(message) => {
            setFormTarget(undefined);
            showToast({ type: 'success', message });
          }}
        />
      )}

      {confirm === null ? null : (
        <ConfirmDialog
          title={t(`banners.confirm.${confirm.action}.title`)}
          message={t(`banners.confirm.${confirm.action}.message`, { name: confirm.banner.title })}
          confirmLabel={t(`banners.confirm.${confirm.action}.confirm`)}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          tone={confirm.action === 'delete' ? 'danger' : 'default'}
          isPending={isMutating}
          onConfirm={onConfirm}
          onCancel={() => {
            setConfirm(null);
          }}
        />
      )}
    </Stack>
  );
}
