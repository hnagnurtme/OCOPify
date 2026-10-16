import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';

import { Header } from '@/app/navigation/header';
import { Sidebar } from '@/app/navigation/sidebar';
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
  const { t } = useTranslation('nav');
  const location = useLocation();
  const { isCollapsed, toggle } = useSidebarCollapsed();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  return (
    /*
      `h-dvh` with the scroll inside `main`, not `min-h-screen` with the scroll
      on the body: it keeps the app bar in place on every long page instead of
      relying on `sticky`, and it lets a page divide the height it is given.
    */
    <div className="bg-background h-dvh overflow-hidden">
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
            className="grid min-h-0 min-w-0 flex-1 overflow-y-auto"
          >
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
