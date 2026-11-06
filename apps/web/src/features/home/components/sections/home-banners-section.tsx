import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useBanners } from '@/features/home/api/use-banners';
import type { BannerCta, BannerItem } from '@/features/home/types';
import { BANNER_ACTION_CLASS, BannerSlide } from '@/shared/components/banner-slide';

import { resolveBannerLink } from './banner-href';

const AUTOPLAY_MS = 6000;
const SWIPE_PX = 50;

/** The contract renders a nullable column as `unknown`; these are the real shapes. */
interface SlideImage {
  url: string;
  altText: string;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

interface BannerCarouselProps {
  banners: readonly BannerItem[];
}

function BannerCarousel({ banners }: BannerCarouselProps) {
  const { t } = useTranslation('home');
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const swipeStart = useRef<number | null>(null);

  const count = banners.length;
  const canSlide = count > 1;
  const go = (next: number): void => {
    setIndex((next + count) % count);
  };

  useEffect(() => {
    if (!canSlide || isPaused || prefersReducedMotion()) return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, AUTOPLAY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [canSlide, isPaused, count]);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t('banners.carouselLabel')}
      className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8"
      onMouseEnter={() => {
        setIsPaused(true);
      }}
      onMouseLeave={() => {
        setIsPaused(false);
      }}
      onFocus={() => {
        setIsPaused(true);
      }}
      onBlur={() => {
        setIsPaused(false);
      }}
    >
      <div className="rounded-overlay border-border group relative overflow-hidden border">
        <div
          className="flex touch-pan-y transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${String(index * 100)}%)` }}
          onPointerDown={(event) => {
            swipeStart.current = event.clientX;
          }}
          onPointerUp={(event) => {
            if (swipeStart.current === null) return;
            const delta = event.clientX - swipeStart.current;
            swipeStart.current = null;
            if (Math.abs(delta) >= SWIPE_PX) go(delta < 0 ? index + 1 : index - 1);
          }}
          onPointerCancel={() => {
            swipeStart.current = null;
          }}
        >
          {banners.map((banner, position) => {
            const isActive = position === index;
            const cta = banner.cta as BannerCta | null;
            const link = resolveBannerLink(cta);
            const desktop = banner.desktopImage as SlideImage;
            const mobile = banner.mobileImage as SlideImage | null;
            const tabIndex = isActive ? undefined : -1;
            const label = cta?.label ?? '';

            const body: ReactNode =
              link === null ? null : (
                <span className="contents">
                  <span>{label}</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              );
            const action =
              link === null ? null : link.isExternal ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={tabIndex}
                  className={BANNER_ACTION_CLASS}
                >
                  {body}
                </a>
              ) : (
                <Link to={link.href} tabIndex={tabIndex} className={BANNER_ACTION_CLASS}>
                  {body}
                </Link>
              );

            return (
              <div
                key={banner.id}
                role="group"
                aria-roledescription="slide"
                aria-label={t('banners.slideLabel', { current: position + 1, total: count })}
                aria-hidden={!isActive}
                className="w-full shrink-0"
              >
                <BannerSlide
                  title={banner.title}
                  description={banner.description}
                  desktopUrl={desktop.url}
                  mobileUrl={mobile?.url ?? null}
                  alt={desktop.altText === '' ? banner.title : desktop.altText}
                  loading={position === 0 ? 'eager' : 'lazy'}
                  action={action}
                  wrapPicture={
                    link === null
                      ? undefined
                      : (picture) =>
                          link.isExternal ? (
                            <a
                              href={link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              tabIndex={-1}
                              aria-hidden="true"
                              draggable={false}
                            >
                              {picture}
                            </a>
                          ) : (
                            <Link to={link.href} tabIndex={-1} aria-hidden="true" draggable={false}>
                              {picture}
                            </Link>
                          )
                  }
                />
              </div>
            );
          })}
        </div>

        {canSlide ? (
          <>
            <button
              type="button"
              aria-label={t('banners.previous')}
              onClick={() => {
                go(index - 1);
              }}
              className="bg-card/90 text-foreground shadow-xs hover:bg-card rounded-pill absolute left-3 top-[calc(50%-2rem)] hidden size-10 items-center justify-center transition-opacity sm:inline-flex sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('banners.next')}
              onClick={() => {
                go(index + 1);
              }}
              className="bg-card/90 text-foreground shadow-xs hover:bg-card rounded-pill absolute right-3 top-[calc(50%-2rem)] hidden size-10 items-center justify-center transition-opacity sm:inline-flex sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      {canSlide ? (
        <div className="mt-3 flex justify-center gap-2">
          {banners.map((banner, position) => (
            <button
              key={banner.id}
              type="button"
              aria-label={t('banners.goTo', { position: position + 1 })}
              aria-current={position === index}
              onClick={() => {
                go(position);
              }}
              className={
                position === index
                  ? 'bg-primary rounded-pill h-2 w-6 transition-all'
                  : 'bg-border hover:bg-foreground-secondary rounded-pill size-2 transition-all'
              }
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/**
 * "Banner quảng bá" — the carousel the admin fills at `/admin/storefront`,
 * below the stories. The editorial hero above stays fixed; this block is the
 * part that changes. It renders nothing until there is a published banner, so
 * an empty or failed request leaves no gap in the page.
 */
export function HomeBannersSection() {
  const banners = useBanners();
  if (banners.data === undefined || banners.data.length === 0) return null;
  return <BannerCarousel banners={banners.data} />;
}
