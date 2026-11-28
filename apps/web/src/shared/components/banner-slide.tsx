import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Pictures the storefront asks the admin for. Stated once so the admin form's
 * hint, its preview and the home carousel agree on what "fits" means.
 */
export const BANNER_RECOMMENDED_SIZE = {
  desktop: '1920 × 640',
  mobile: '800 × 600',
} as const;

/** Class of the call-to-action pill; the preview borrows it for a button that does nothing. */
export const BANNER_ACTION_CLASS =
  'bg-primary shadow-raised hover:bg-primary-hover text-primary-foreground rounded-overlay text-label inline-flex shrink-0 items-center gap-2 px-4 py-2 font-bold transition-colors';

/**
 * `responsive` follows the viewport, as the home page does. `desktop` and
 * `mobile` pin one layout whatever the viewport is, which is what the admin
 * preview needs to show a phone on a desktop screen.
 */
export type BannerSlideVariant = 'responsive' | 'desktop' | 'mobile';

export interface BannerSlideProps {
  title: string;
  description: string;
  desktopUrl: string;
  /** `null` falls back to the desktop picture on a phone. */
  mobileUrl: string | null;
  alt: string;
  variant?: BannerSlideVariant;
  /** The button, or `null` for a banner without one. */
  action?: ReactNode;
  loading?: 'eager' | 'lazy';
  /** Wraps the picture in a link, an anchor, or nothing. */
  wrapPicture?: ((picture: ReactNode) => ReactNode) | undefined;
  className?: string;
}

function frameClass(variant: BannerSlideVariant, hasMobile: boolean): string {
  if (variant === 'desktop') return 'aspect-3/1';
  if (variant === 'mobile') return hasMobile ? 'aspect-4/3' : 'aspect-2/1';
  return hasMobile ? 'aspect-4/3 sm:aspect-3/1' : 'aspect-2/1 sm:aspect-3/1';
}

/**
 * One banner: a picture frame that never crops it, and a caption under it.
 *
 * The frame has a fixed ratio so a carousel does not change height from slide
 * to slide. The picture sits inside it with `object-contain`, over a blurred
 * copy of itself, so a picture of the wrong shape is shown whole with soft
 * edges rather than cut — the admin sees the same thing in the preview and on
 * the page. Text is never drawn on the picture, where an unknown photograph
 * would decide whether it can be read.
 */
export function BannerSlide({
  title,
  description,
  desktopUrl,
  mobileUrl,
  alt,
  variant = 'responsive',
  action,
  loading = 'lazy',
  wrapPicture,
  className,
}: BannerSlideProps) {
  const hasMobile = mobileUrl !== null && mobileUrl !== '';
  const phoneUrl = hasMobile ? mobileUrl : desktopUrl;
  const pinnedUrl = variant === 'mobile' ? phoneUrl : desktopUrl;

  const picture = (
    <div className={cn('bg-muted relative w-full overflow-hidden', frameClass(variant, hasMobile))}>
      {desktopUrl === '' ? null : (
        <>
          <img
            src={pinnedUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 size-full scale-110 object-cover opacity-70 blur-2xl"
          />
          <picture>
            {variant === 'responsive' && hasMobile ? (
              <source media="(max-width: 639px)" srcSet={mobileUrl} />
            ) : null}
            <img
              src={pinnedUrl}
              alt={alt}
              loading={loading}
              decoding="async"
              className="relative size-full object-contain"
            />
          </picture>
        </>
      )}
    </div>
  );

  return (
    <div className={cn('bg-card flex w-full flex-col', className)}>
      {wrapPicture === undefined ? picture : wrapPicture(picture)}
      <div className="border-border flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-foreground text-body line-clamp-1 font-bold">{title}</p>
          {description === '' ? null : (
            <p className="text-muted-foreground text-label line-clamp-2">{description}</p>
          )}
        </div>
        {action ?? null}
      </div>
    </div>
  );
}
