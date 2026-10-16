import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/ui';

import { UserMenu } from './user-menu';

interface HeaderProps {
  onOpenSidebar: () => void;
}

/**
 * The app bar: the drawer trigger below `lg`, and the account menu.
 *
 * The page's own title is not here — it belongs to `PageHeader` inside the
 * page, which is where the page's actions are too. A title in the bar has to be
 * fed by every route and goes stale the moment one forgets.
 */
export function Header({ onOpenSidebar }: HeaderProps) {
  const { t } = useTranslation('nav');

  return (
    <header className="border-border bg-card h-appbar flex shrink-0 items-center justify-between gap-2 border-b px-4">
      <IconButton
        className="lg:hidden"
        size="sm"
        variant="ghost"
        label={t('openSidebar')}
        icon={<Menu className="size-4" />}
        onClick={onOpenSidebar}
      />

      {/* Pushes the account menu right on `lg`, where the trigger is hidden. */}
      <div className="hidden lg:block" />

      <UserMenu />
    </header>
  );
}
