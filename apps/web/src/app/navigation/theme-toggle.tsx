import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/app/theme/use-theme';
import { IconButton } from '@/shared/ui';

/**
 * Light or dark, in one click.
 *
 * The icon shows the theme being switched *to*, which is the convention every
 * reader already knows from their phone: a moon means "go dark", not "it is
 * dark". The label says the same thing in words for a screen reader.
 */
export function ThemeToggle() {
  const { t } = useTranslation('nav');
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';

  return (
    <IconButton
      size="sm"
      variant="ghost"
      label={isDark ? t('theme.toLight') : t('theme.toDark')}
      title={isDark ? t('theme.toLight') : t('theme.toDark')}
      icon={isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      onClick={toggle}
    />
  );
}
