import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';

import { DemoNotice } from '@/app/components/demo-notice';
import { Header } from '@/app/navigation/header';
import { Sidebar } from '@/app/navigation/sidebar';
import { useWorkspaceTheme } from '@/app/theme/use-theme';
import { cn } from '@/lib/utils';
import { Drawer } from '@/shared/ui';

import { useSidebarCollapsed } from './use-sidebar-collapsed';

const CONTENT_ID = 'main-content';

/**
 * The frame every signed-in working page sits in: one sidebar, one header, and
 * the page itself. Below `lg` the sidebar is a drawer — a 16rem column leaves a
 * phone nothing to work in, and the officer reviewing a hồ sơ on a phone is a
 * real case.
 */
export function AppLayout() {
  useWorkspaceTheme();
  const { t } = useTranslation('nav');
  const location = useLocation();
  const { isCollapsed, toggle } = useSidebarCollapsed();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  return (
    /*
      `relative h-dvh overflow-hidden` with scroll contained inside `main`:
      `relative` is required so `position: absolute` descendants (such as
      `.sr-only` chart tables and headings) stay within this containing block
      instead of escaping into `<html>` and making the whole viewport scroll
      past `100dvh`.
    */
    <div className="bg-background relative h-dvh overflow-hidden">
      {/* First tab stop on every page: skipping a repeated sidebar is a WCAG requirement. */}
      <a
        href={`#${CONTENT_ID}`}
        className="text-primary focus:bg-card focus:shadow-overlay focus:rounded-control sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:p-3"
      >
        {t('skipToContent')}
      </a>

      <div className="flex h-full">
        <aside
          className={cn(
            'border-border bg-card hidden h-full shrink-0 border-r lg:block',
            // The rail is a resize, not a page change: animating the width is
            // what tells the reader the menu folded rather than reloaded.
            'transition-[width] duration-200 ease-out motion-reduce:transition-none',
            isCollapsed ? 'w-rail' : 'w-sidebar',
          )}
        >
          <Sidebar isCollapsed={isCollapsed} onToggleCollapsed={toggle} />
        </aside>

        <Drawer
          isOpen={isDrawerOpen}
          onClose={() => {
            setIsDrawerOpen(false);
          }}
          label={t('sidebarLabel')}
        >
          <Sidebar
            isCollapsed={false}
            onToggleCollapsed={toggle}
            onNavigate={() => {
              setIsDrawerOpen(false);
            }}
          />
        </Drawer>

        <div className="flex h-full min-w-0 flex-1 flex-col">
          <DemoNotice />
          <Header
            onOpenSidebar={() => {
              setIsDrawerOpen(true);
            }}
          />
          {/*
            Keyed by pathname so focus and scroll start fresh on each page: a
            shared frame otherwise leaves the reader half-way down the last one.
          */}
          <main
            id={CONTENT_ID}
            key={location.pathname}
            className="relative grid min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain"
          >
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
