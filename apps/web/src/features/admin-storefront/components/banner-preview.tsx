import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  BANNER_ACTION_CLASS,
  BANNER_RECOMMENDED_SIZE,
  BannerSlide,
} from '@/shared/components/banner-slide';

/** A browser URL for a picked file, released when the file changes or the form closes. */
function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (file === null) {
      setUrl(null);
      return undefined;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
    };
  }, [file]);
  return url;
}

export interface BannerPreviewProps {
  title: string;
  description: string;
  /** `null` when the banner has no button. */
  ctaLabel: string | null;
  desktopFile: File | null;
  mobileFile: File | null;
  /** The saved pictures, shown until a new file replaces them. */
  currentDesktopUrl: string | null;
  currentMobileUrl: string | null;
}

/**
 * What the visitor will see, drawn with the same component the home page uses:
 * the laptop layout and the phone layout side by side, from the form as it
 * stands — a picked file shows at once, before anything is uploaded.
 */
export function BannerPreview({
  title,
  description,
  ctaLabel,
  desktopFile,
  mobileFile,
  currentDesktopUrl,
  currentMobileUrl,
}: BannerPreviewProps) {
  const { t } = useTranslation('adminStorefront');
  const pickedDesktop = useObjectUrl(desktopFile);
  const pickedMobile = useObjectUrl(mobileFile);
  const desktopUrl = pickedDesktop ?? currentDesktopUrl;
  const mobileUrl = pickedMobile ?? currentMobileUrl;
  const name = title.trim() === '' ? t('banners.preview.untitled') : title.trim();

  if (desktopUrl === null) {
    return (
      <section aria-label={t('banners.preview.title')} className="space-y-2">
        <h3 className="text-foreground text-label font-medium">{t('banners.preview.title')}</h3>
        <p className="bg-muted text-muted-foreground text-label rounded-inner p-4 text-center">
          {t('banners.preview.empty', { desktop: BANNER_RECOMMENDED_SIZE.desktop })}
        </p>
      </section>
    );
  }

  const action =
    ctaLabel === null || ctaLabel.trim() === '' ? null : (
      <span className={BANNER_ACTION_CLASS}>
        {ctaLabel.trim()}
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    );

  return (
    <section aria-label={t('banners.preview.title')} className="space-y-3">
      <h3 className="text-foreground text-label font-medium">{t('banners.preview.title')}</h3>

      <figure className="space-y-1">
        <figcaption className="text-muted-foreground text-caption">
          {t('banners.preview.desktop', { size: BANNER_RECOMMENDED_SIZE.desktop })}
        </figcaption>
        <div className="rounded-overlay border-border overflow-hidden border">
          <BannerSlide
            variant="desktop"
            title={name}
            description={description}
            desktopUrl={desktopUrl}
            mobileUrl={mobileUrl}
            alt={name}
            action={action}
          />
        </div>
      </figure>

      <figure className="space-y-1">
        <figcaption className="text-muted-foreground text-caption">
          {t('banners.preview.mobile', { size: BANNER_RECOMMENDED_SIZE.mobile })}
        </figcaption>
        <div className="rounded-overlay border-border mx-auto w-72 overflow-hidden border">
          <BannerSlide
            variant="mobile"
            title={name}
            description={description}
            desktopUrl={desktopUrl}
            mobileUrl={mobileUrl}
            alt={name}
            action={action}
          />
        </div>
        {mobileUrl === null ? (
          <p className="text-muted-foreground text-caption text-center">
            {t('banners.preview.noMobile')}
          </p>
        ) : null}
      </figure>
    </section>
  );
}
