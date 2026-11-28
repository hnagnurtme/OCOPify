import { House, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { useAbility } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { CONTROL_HEIGHT, CONTROL_SIZE, IconButton, NavItem, OcopifyLogo } from '@/shared/ui';

import { visibleNavEntries, type NavEntry } from './nav';
import { WorkspaceBadge } from './workspace-badge';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  /** Called after a navigation, so the mobile drawer closes itself. */
  onNavigate?: (() => void) | undefined;
}

const GROUP_ORDER = ['vendor', 'admin', 'compliance', 'finance', 'dispute'] as const;

/**
 * The signed-in navigation.
 *
 * Every row comes from `nav.ts` filtered by the caller's ability — there is no
 * `if (role === …)` here. A platform admin and a gian hàng owner see different
 * menus because they hold different abilities, which means a custom membership
 * role added later needs no change to this file.
 *
 * Three bands, top to bottom: the mark, the workspace the rows belong to, and
 * the rows. The collapse control sits in the footer rather than beside the
 * mark, so the rail keeps its emblem instead of trading the brand for a button
 * — and so the control stays in one place in both states.
 */
export function Sidebar({ isCollapsed, onToggleCollapsed, onNavigate }: SidebarProps) {
  const { t } = useTranslation('nav');
  const location = useLocation();
  const ability = useAbility();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const entries = visibleNavEntries(ability, { hasActiveVendor });

  /*
   * One row is current: the visible entry with the longest matching path.
   * `/admin` and `/vendor` are prefixes of every page in their group, so a
   * plain prefix test lit them up next to the row actually open.
   */
  const currentPath = entries
    .filter(
      (entry) => location.pathname === entry.path || location.pathname.startsWith(`${entry.path}/`),
    )
    .sort((a, b) => b.path.length - a.path.length)[0]?.path;

  const isCurrent = (entry: NavEntry): boolean => entry.path === currentPath;

  const renderedGroups = GROUP_ORDER.map((group) => ({
    group,
    groupEntries: entries.filter((entry) => entry.group === group),
  })).filter(({ groupEntries }) => groupEntries.length > 0);

  return (
    <nav aria-label={t('sidebarLabel')} className="bg-card relative flex h-full flex-col">
      <div
        className={cn(
          'border-border h-appbar flex shrink-0 items-center border-b',
          isCollapsed ? 'justify-center px-2' : 'px-4',
        )}
      >
        <OcopifyLogo variant={isCollapsed ? 'emblem' : 'full'} size="sm" />
      </div>

      <WorkspaceBadge isCollapsed={isCollapsed} />

      <div className="flex-1 overflow-y-auto overscroll-y-contain px-2 py-2">
        {renderedGroups.map(({ group, groupEntries }, index) => (
          <section key={group} className={cn(index > 0 && 'border-border mt-3 border-t pt-3')}>
            {/*
              The heading is hidden rather than removed in rail mode: the
              grouping still exists for a screen reader when the icons alone
              give no hint of it. The rule above does the dividing instead.
            */}
            <h2
              className={cn(
                'text-caption text-muted-foreground px-2 pb-1.5 uppercase tracking-wider',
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
        ))}
      </div>

      <div
        className={cn(
          'border-border flex shrink-0 items-center gap-1 border-t p-2',
          isCollapsed ? 'flex-col' : 'justify-between',
        )}
      >
        {/*
          The way back to the shop. A vendor checking how their own product
          reads to a buyer otherwise has to edit the URL, and the admin console
          is the only place in the product with no link home.
        */}
        <Link
          to="/"
          onClick={onNavigate}
          aria-label={isCollapsed ? t('backToStorefront') : undefined}
          title={isCollapsed ? t('backToStorefront') : undefined}
          className={cn(
            'text-label text-muted-foreground hover:bg-muted hover:text-foreground rounded-control',
            'flex items-center gap-2 font-medium transition-colors',
            CONTROL_HEIGHT.sm,
            isCollapsed ? cn(CONTROL_SIZE.sm, 'justify-center') : 'min-w-0 flex-1 px-2',
          )}
        >
          <House className="size-4 shrink-0" aria-hidden="true" />
          {isCollapsed ? null : <span className="truncate">{t('backToStorefront')}</span>}
        </Link>

        <IconButton
          size="sm"
          variant="ghost"
          label={isCollapsed ? t('openSidebar') : t('closeSidebar')}
          title={isCollapsed ? t('openSidebar') : t('closeSidebar')}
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
    </nav>
  );
}
