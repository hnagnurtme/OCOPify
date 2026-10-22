import { ChevronDown, House, LogOut, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { cn } from '@/lib/utils';
import { Avatar, FOCUS_RING } from '@/shared/ui';

/**
 * Who is signed in, and the actions that belong beside that: back to the
 * storefront, and sign out.
 *
 * A `<details>` rather than a dropdown library, but the native element only
 * toggles on its own `<summary>`: it does not close on Esc, on a click outside
 * or on navigation. The three listeners below do that, so an open menu never
 * stays over the page it led to.
 */
export function UserMenu() {
  const { t } = useTranslation('nav');
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const closeMenu = () => {
    detailsRef.current?.removeAttribute('open');
  };

  // Close when pathname changes
  useEffect(() => {
    if (detailsRef.current?.open) {
      detailsRef.current.removeAttribute('open');
    }
  }, [location.pathname]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (detailsRef.current?.open && !detailsRef.current.contains(event.target as Node)) {
        detailsRef.current.removeAttribute('open');
      }
    }
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, []);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && detailsRef.current?.open) {
        detailsRef.current.removeAttribute('open');
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (user === null) return null;

  return (
    <details ref={detailsRef} className="group relative">
      <summary
        aria-label={t('userMenu.label')}
        className={cn(
          'text-label rounded-control flex cursor-pointer list-none items-center gap-2 p-1 pr-2',
          'hover:bg-muted marker:hidden',
          FOCUS_RING,
        )}
      >
        <Avatar name={user.fullName} />
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.fullName}
            className="size-5 rounded-full object-cover"
          />
        ) : (
          <UserRound className="text-muted-foreground size-4" aria-hidden="true" />
        )}
        {/* The name is the label on a wide screen and the avatar's tooltip on a
            narrow one, so the bar does not wrap on a phone. */}
        <span className="text-foreground hidden max-w-40 truncate font-medium sm:inline">
          {user.fullName}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="text-muted-foreground hidden size-4 transition-transform group-open:rotate-180 sm:block"
        />
      </summary>

      <div className="border-border bg-card shadow-overlay rounded-surface absolute right-0 z-20 mt-1 w-56 border p-1">
        {/* The identity block repeats the name on purpose: below `sm` the
            summary shows the avatar alone, and a menu that opens on an unnamed
            disc tells the reader nothing about whose account it belongs to. */}
        <div className="border-border flex items-center gap-2 border-b px-2 pb-2 pt-1.5">
          <Avatar name={user.fullName} size="md" />
          <span className="min-w-0">
            <span className="text-label text-foreground block truncate font-semibold">
              {user.fullName}
            </span>
            <span className="text-caption text-muted-foreground block truncate font-medium normal-case">
              {user.email}
            </span>
          </span>
        </div>

        <Link
          to="/"
          onClick={closeMenu}
          className={cn(
            'text-body text-foreground hover:bg-muted rounded-control mt-1 flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left transition-colors',
            FOCUS_RING,
          )}
        >
          <House className="size-4" aria-hidden="true" />
          {t('backToStorefront')}
        </Link>

        <button
          type="button"
          onClick={() => {
            closeMenu();
            clearAuth();
          }}
          className={cn(
            'text-body text-foreground-secondary hover:bg-destructive-light hover:text-destructive',
            'rounded-control mt-1 flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left transition-colors',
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
