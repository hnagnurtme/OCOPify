import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { CONTROL_HEIGHT, FOCUS_RING } from '@/shared/ui';

const STORAGE_KEY = 'ocopify_lang';

/**
 * Vietnamese or English, as a two-letter switch.
 *
 * A two-value choice is a button, not a dropdown: a select costs a click to
 * open and a second to choose, for a control whose whole range fits in the
 * space the trigger already takes.
 */
export function LanguageToggle() {
  const { t, i18n } = useTranslation('nav');
  const isVietnamese = i18n.resolvedLanguage !== 'en';
  const next = isVietnamese ? 'en' : 'vi';

  const switchLanguage = () => {
    void i18n.changeLanguage(next);
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // A forgotten preference is not worth failing a click over.
    }
  };

  return (
    <button
      type="button"
      onClick={switchLanguage}
      aria-label={t('language.switchTo', { language: t(`language.${next}`) })}
      title={t('language.switchTo', { language: t(`language.${next}`) })}
      className={cn(
        'text-label text-muted-foreground hover:bg-muted hover:text-foreground rounded-control',
        'inline-flex cursor-pointer items-center px-2 font-semibold uppercase transition-colors',
        CONTROL_HEIGHT.sm,
        FOCUS_RING,
      )}
    >
      {isVietnamese ? 'VI' : 'EN'}
    </button>
  );
}
