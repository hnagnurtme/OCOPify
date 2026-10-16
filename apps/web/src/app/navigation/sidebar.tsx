import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { useAbility } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { IconButton, NavItem, OcopifyLogo } from '@/shared/ui';

import { visibleNavEntries, type NavEntry } from './nav';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  /** Called after a navigation, so the mobile drawer closes itself. */
  onNavigate?: (() => void) | undefined;
}

const GROUP_ORDER = ['vendor', 'admin'] as const;

/**
 * The signed-in navigation.
 *
 * Every row comes from `nav.ts` filtered by the caller's ability — there is no
 * `if (role === …)` here. A platform admin and a gian hàng owner see different
 * menus because they hold different abilities, which means a custom membership
 * role added later needs no change to this file.
 */
export function Sidebar({ isCollapsed, onToggleCollapsed, onNavigate }: SidebarProps) {
  const { t } = useTranslation('nav');
  const location = useLocation();
  const ability = useAbility();
  const hasActiveVendor = useAuthStore((state) => state.sessionContext?.activeVendorId != null);

  const entries = visibleNavEntries(ability, { hasActiveVendor });

  const isCurrent = (entry: NavEntry): boolean =>
    location.pathname === entry.path || location.pathname.startsWith(`${entry.path}/`);

  return (
    <nav aria-label={t('sidebarLabel')} className="flex h-full flex-col">
      <div
        className={cn(
          'border-border h-appbar flex shrink-0 items-center border-b',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {isCollapsed ? null : <OcopifyLogo className="h-7" />}
        <IconButton
          size="sm"
          variant="ghost"
          label={isCollapsed ? t('openSidebar') : t('closeSidebar')}
          icon={
            isCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )
          }
          onClick={onToggleCollapsed}
        />
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {GROUP_ORDER.map((group) => {
          const groupEntries = entries.filter((entry) => entry.group === group);
          if (groupEntries.length === 0) return null;

          return (
            <section key={group} className="mb-4">
              {/*
                The heading is hidden rather than removed in rail mode: the
                grouping still exists for a screen reader when the icons alone
                give no hint of it.
              */}
              <h2
                className={cn(
                  'text-caption text-muted-foreground px-2 pb-1 uppercase',
                  isCollapsed && 'sr-only',
                )}
              >
                {t(`groups.${group}`)}
              </h2>

              <ul className="space-y-0.5">
                {groupEntries.map((entry) => (
                  <li key={entry.path}>
                    <NavItem
                      to={entry.path}
                      label={t(entry.labelKey)}
                      icon={<entry.icon className="size-4" aria-hidden="true" />}
                      isActive={isCurrent(entry)}
                      isIconOnly={isCollapsed}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </nav>
  );
}
