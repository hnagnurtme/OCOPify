import { ChevronRight, Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { HeaderNotificationDropdown } from '@/features/home';
import { IconButton } from '@/shared/ui';

import { LanguageToggle } from './language-toggle';
import { navEntryFor } from './nav';
import { ThemeToggle } from './theme-toggle';
import { UserMenu } from './user-menu';

interface HeaderProps {
  onOpenSidebar: () => void;
}

/**
 * The app bar: the drawer trigger below `lg`, where the page sits, and the
 * controls that belong to the session rather than to any one page.
 *
 * The page's own title is not here — it belongs to `PageHeader` inside the
 * page, which is where the page's actions are too. A title in the bar has to be
 * fed by every route and goes stale the moment one forgets. The trail is a
 * different thing: it is read from the nav registry, so it cannot go stale, and
 * on a detail page it says where the record sits while the `h1` names it.
 */
export function Header({ onOpenSidebar }: HeaderProps) {
  const { t } = useTranslation('nav');
  const location = useLocation();
  const entry = navEntryFor(location.pathname);
  // Only shops are sent notifications here; platform desks work from their queues.
  const hasShop = useAuthStore((state) => state.sessionContext?.activeVendorId != null);

  return (
    <header className="border-border bg-card h-appbar sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b px-4">
      <div className="flex min-w-0 items-center gap-2">
        <IconButton
          className="lg:hidden"
          size="sm"
          variant="ghost"
          label={t('openSidebar')}
          icon={<Menu className="size-4" />}
          onClick={onOpenSidebar}
        />

        {entry === undefined ? null : (
          <nav aria-label={t('breadcrumbLabel')} className="hidden min-w-0 items-center sm:flex">
            <ol className="text-label flex min-w-0 items-center gap-1">
              {entry.group === undefined ? null : (
                <>
                  <li className="text-muted-foreground truncate font-medium">
                    {t(`groups.${entry.group}`)}
                  </li>
                  <li aria-hidden="true" className="text-foreground-disabled flex">
                    <ChevronRight className="size-4" />
                  </li>
                </>
              )}
              <li aria-current="page" className="text-foreground truncate font-semibold">
                {t(entry.labelKey)}
              </li>
            </ol>
          </nav>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {hasShop ? <HeaderNotificationDropdown /> : null}
        <LanguageToggle />
        <ThemeToggle />
        {/* A hairline, not a `Divider`: that primitive is an `<hr>`, and a rule
            between two buttons is decoration rather than a break in content. */}
        <span aria-hidden="true" className="bg-border mx-1 h-5 w-px" />
        <UserMenu />
      </div>
    </header>
  );
}
