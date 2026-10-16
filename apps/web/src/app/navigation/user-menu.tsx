import { LogOut, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/entities/session';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/shared/ui';

/**
 * Who is signed in, and the one action that belongs beside that: sign out.
 *
 * A `<details>` rather than a dropdown library — this menu has one item, and the
 * native element already closes on Esc, on outside click and on selection,
 * which is most of what a custom popover has to re-implement.
 */
export function UserMenu() {
  const { t } = useTranslation('nav');
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  if (user === null) return null;

  return (
    <details className="group relative">
      <summary
        aria-label={t('userMenu.label')}
        className={cn(
          'text-body rounded-control flex cursor-pointer list-none items-center gap-2 px-2 py-1.5',
          'hover:bg-muted marker:hidden',
          FOCUS_RING,
        )}
      >
        <UserRound className="text-muted-foreground size-4" aria-hidden="true" />
        {/* The name is the label on a wide screen and the avatar's tooltip on a
            narrow one, so the bar does not wrap on a phone. */}
        <span className="hidden max-w-40 truncate sm:inline">{user.fullName}</span>
      </summary>

      <div className="border-border bg-card shadow-overlay rounded-surface absolute right-0 z-20 mt-1 w-56 border p-1">
        <p className="text-caption text-muted-foreground truncate px-2 py-1">{user.email}</p>

        <button
          type="button"
          onClick={clearAuth}
          className={cn(
            'text-body hover:bg-muted rounded-control flex w-full items-center gap-2 px-2 py-1.5 text-left',
            FOCUS_RING,
          )}
        >
          <LogOut className="size-4" aria-hidden="true" />
          {t('userMenu.logout')}
        </button>
      </div>
    </details>
  );
}
