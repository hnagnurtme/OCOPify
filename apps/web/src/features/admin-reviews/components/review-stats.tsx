import { EyeOff, MessageSquare, MessagesSquare, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAdminReviewStats } from '@/features/admin-reviews/api/use-admin-reviews';
import { formatCount, formatRating } from '@/features/admin-reviews/format';
import { Alert, Button, StatTile } from '@/shared/ui';

/**
 * "Chỉ số đánh giá" (Figma `504:52097`, DR-0042 §6), re-read for
 * post-moderation (Q38). Four tiles, each from `GET admin/reviews/stats`:
 *
 * - "Chờ kiểm duyệt" has no meaning when nothing waits, so the first tile is
 *   what arrived in the last seven days, with Figma's "có ảnh" hint kept.
 * - "Gắn cờ tự động" has no source (no AI, no OCR — Lệch #37); the 1–2 star
 *   reviews still public are the nearest thing an admin can act on.
 * - "Đã duyệt hôm nay" becomes "Đã ẩn": the only decision on this screen.
 * - "Khiếu nại nhà bán" has no source either; the total and the public average
 *   take its place.
 */
export function ReviewStats() {
  const { t, i18n } = useTranslation('adminReviews');
  const stats = useAdminReviewStats();
  const count = (value: number | undefined) =>
    value === undefined ? '' : formatCount(i18n.language, value);

  if (stats.isError) {
    return (
      <Alert
        tone="danger"
        title={t('stats.error')}
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void stats.refetch();
            }}
          >
            {t('actions.retry')}
          </Button>
        }
      >
        <p>{t('stats.errorHint')}</p>
      </Alert>
    );
  }

  const data = stats.data;

  return (
    <section aria-labelledby="review-stats-heading" className="space-y-4">
      <h2 id="review-stats-heading" className="text-heading text-foreground font-semibold">
        {t('stats.heading')}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={t('stats.recent')}
          value={count(data?.newLast7DaysCount)}
          hint={
            data === undefined
              ? undefined
              : t('stats.recentHint', { count: data.newWithMediaLast7DaysCount })
          }
          icon={MessageSquare}
          iconTone="warning"
          isLoading={stats.isPending}
        />
        <StatTile
          label={t('stats.lowRating')}
          value={count(data?.lowRatingLast7DaysCount)}
          hint={t('stats.lowRatingHint')}
          icon={TriangleAlert}
          iconTone="danger"
          isLoading={stats.isPending}
        />
        <StatTile
          label={t('stats.hidden')}
          value={count(data?.hiddenCount)}
          hint={
            data === undefined
              ? undefined
              : t('stats.hiddenHint', { count: data.hiddenLast7DaysCount })
          }
          icon={EyeOff}
          iconTone="neutral"
          isLoading={stats.isPending}
        />
        <StatTile
          label={t('stats.total')}
          value={count(data?.totalCount)}
          hint={
            data === undefined
              ? undefined
              : data.averageRating === null
                ? t('stats.averageNone')
                : t('stats.averageHint', {
                    rating: formatRating(i18n.language, data.averageRating),
                  })
          }
          icon={MessagesSquare}
          iconTone="info"
          isLoading={stats.isPending}
        />
      </div>
    </section>
  );
}
