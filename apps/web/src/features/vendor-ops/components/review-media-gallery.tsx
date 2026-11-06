import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { Dialog, IconButton } from '@/shared/ui';

export interface ReviewMedia {
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl?: string | undefined;
}

/**
 * The photos a buyer attached to a review: a row of thumbnails, each opening a
 * preview over the page.
 *
 * The preview steps through the whole set so a shop checking a complaint about
 * a damaged parcel reads every photo without closing and reopening. Arrow keys
 * move between them; Escape and the close button belong to `Dialog`.
 */
export function ReviewMediaGallery({
  media,
  reviewerName,
}: {
  media: readonly ReviewMedia[];
  reviewerName: string;
}) {
  const { t } = useTranslation('vendorOps');
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const current = openIndex === null ? undefined : media[openIndex];
  const isOpen = openIndex !== null;
  const count = media.length;

  /* The dialog owns Escape; the arrows are the only keys added here. */
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'ArrowLeft')
        setOpenIndex((index) => (index === null ? null : (index - 1 + count) % count));
      if (event.key === 'ArrowRight')
        setOpenIndex((index) => (index === null ? null : (index + 1) % count));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, count]);

  if (media.length === 0) return null;

  function step(delta: number): void {
    setOpenIndex((index) =>
      index === null ? null : (index + delta + media.length) % media.length,
    );
  }

  return (
    <>
      <ul className="flex flex-wrap gap-2" aria-label={t('reviews.media.list')}>
        {media.map((item, index) => (
          <li key={item.url}>
            <button
              type="button"
              aria-label={t('reviews.media.open', { index: index + 1, total: media.length })}
              onClick={() => {
                setOpenIndex(index);
              }}
              className="rounded-inner border-border bg-muted focus-visible:ring-ring relative block size-20 overflow-hidden border transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2"
            >
              <img
                src={item.thumbnailUrl ?? item.url}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            </button>
          </li>
        ))}
      </ul>

      {current === undefined ? null : (
        <Dialog
          title={t('reviews.media.title', { name: reviewerName })}
          closeLabel={t('reviews.media.close')}
          width="lg"
          onClose={() => {
            setOpenIndex(null);
          }}
        >
          <div
            role="group"
            aria-label={t('reviews.media.position', {
              index: (openIndex ?? 0) + 1,
              total: media.length,
            })}
            className="flex flex-col gap-3"
          >
            <div className="bg-muted rounded-surface relative flex items-center justify-center overflow-hidden">
              <img
                src={current.url}
                alt={t('reviews.media.alt', { name: reviewerName })}
                className="max-h-[60vh] w-full object-contain"
              />
              {media.length > 1 ? (
                <>
                  <IconButton
                    label={t('reviews.media.previous')}
                    className="absolute left-2 top-1/2 -translate-y-1/2"
                    icon={<ChevronLeft className="size-5" aria-hidden="true" />}
                    onClick={() => {
                      step(-1);
                    }}
                  />
                  <IconButton
                    label={t('reviews.media.next')}
                    className="absolute right-2 top-1/2 -translate-y-1/2"
                    icon={<ChevronRight className="size-5" aria-hidden="true" />}
                    onClick={() => {
                      step(1);
                    }}
                  />
                </>
              ) : null}
            </div>

            {media.length > 1 ? (
              <ul className="flex flex-wrap justify-center gap-2">
                {media.map((item, index) => (
                  <li key={item.url}>
                    <button
                      type="button"
                      aria-label={t('reviews.media.open', {
                        index: index + 1,
                        total: media.length,
                      })}
                      aria-current={index === openIndex ? 'true' : undefined}
                      onClick={() => {
                        setOpenIndex(index);
                      }}
                      className={cn(
                        'rounded-inner relative block size-14 overflow-hidden border-2 transition-opacity',
                        index === openIndex
                          ? 'border-primary'
                          : 'border-transparent opacity-60 hover:opacity-100',
                      )}
                    >
                      <img
                        src={item.thumbnailUrl ?? item.url}
                        alt=""
                        className="size-full object-cover"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Dialog>
      )}
    </>
  );
}
