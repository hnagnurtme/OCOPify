import { ImageOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { AdminBannerSummary } from '@/features/admin-storefront/types';
import { Badge, Button, Card } from '@/shared/ui';

/** What the admin is about to do to one banner; the tab owns the one dialog. */
export type BannerAction = 'edit' | 'hide' | 'show' | 'delete';

export interface BannerCardProps {
  banner: AdminBannerSummary;
  now: Date;
  isPending: boolean;
  onAction: (action: BannerAction) => void;
}

const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 360;

/**
 * One tile of the 2×2 grid (`396:18447`): picture, name, status, order, three
 * actions.
 *
 * "Sửa" stays on a shown banner but is disabled, with the reason printed under
 * the buttons (a `title` on a disabled button never shows): the API edits only
 * a hidden (`DRAFT`) banner, and letting the click through would open a form
 * that can only end in a 409 (DR-0042 deviation #45).
 *
 * The schedule line appears only when the window keeps a shown banner off the
 * home page — "Đang hiển thị" on a banner whose end date passed would be a
 * status the visitor never sees.
 */
export function BannerCard({ banner, now, isPending, onAction }: BannerCardProps) {
  const { t, i18n } = useTranslation('adminStorefront');
  const isShown = banner.status === 'PUBLISHED';
  const startsAt = new Date(banner.startsAt);
  const hasEnded = banner.endsAt !== null && new Date(banner.endsAt).getTime() <= now.getTime();
  const isUpcoming = startsAt.getTime() > now.getTime();
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short' });

  return (
    <Card isFlush className="flex flex-col overflow-hidden">
      <div className="bg-muted text-muted-foreground flex aspect-video items-center justify-center">
        {banner.desktopImage.url === '' ? (
          <ImageOff className="size-8" aria-hidden="true" />
        ) : (
          <img
            src={banner.desktopImage.url}
            alt={banner.title}
            width={banner.desktopImage.width ?? IMAGE_WIDTH}
            height={banner.desktopImage.height ?? IMAGE_HEIGHT}
            loading="lazy"
            className="size-full object-cover"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-foreground text-body font-semibold">{banner.title}</h3>
          <Badge tone={isShown ? 'success' : 'neutral'}>
            {t(`banners.status.${banner.status}`)}
          </Badge>
        </div>

        <p className="text-muted-foreground text-label">
          {t('banners.position', { value: banner.sortOrder })}
        </p>

        {isShown && hasEnded ? (
          <Badge tone="warning" className="self-start">
            {t('banners.schedule.ended')}
          </Badge>
        ) : null}
        {isShown && !hasEnded && isUpcoming ? (
          <Badge tone="info" className="self-start">
            {t('banners.schedule.upcoming', { date: dateFormat.format(startsAt) })}
          </Badge>
        ) : null}

        <div className="mt-auto flex flex-wrap gap-2 pt-2">
          <Button
            size="sm"
            variant="outline"
            disabled={isShown || isPending}
            onClick={() => {
              onAction('edit');
            }}
          >
            {t('banners.actions.edit')}
          </Button>
          <Button
            size="sm"
            variant={isShown ? 'subtle' : 'primary'}
            disabled={isPending}
            onClick={() => {
              onAction(isShown ? 'hide' : 'show');
            }}
          >
            {isShown ? t('banners.actions.hide') : t('banners.actions.show')}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              onAction('delete');
            }}
          >
            {t('banners.actions.delete')}
          </Button>
        </div>
        {isShown ? (
          <p className="text-muted-foreground text-caption">{t('banners.actions.editBlocked')}</p>
        ) : null}
      </div>
    </Card>
  );
}
