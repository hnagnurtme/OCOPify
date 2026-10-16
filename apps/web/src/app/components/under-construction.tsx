import { Hammer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';

import { NAV_ENTRIES } from '@/app/navigation/nav';
import { EmptyState, PageShell } from '@/shared/ui';

/**
 * The page behind a sidebar entry whose feature is not built yet.
 *
 * It exists because the alternative is worse than it looks: the router ends in
 * a catch-all that redirects to `/`, so a menu row with no route silently
 * bounces the visitor to the storefront, which reads as an account that lost
 * its permissions. Only people who *hold* the permission ever see it, so the
 * group being shown a demo is exactly the group it misleads
 * (docs/ai/decisions/0007-bon-entry-sidebar-chua-co-route.md).
 *
 * The title comes from the registry entry rather than from a prop: the sidebar
 * row and this heading then cannot drift apart when the menu is renamed.
 */
export function UnderConstruction() {
  const { t } = useTranslation('nav');
  const location = useLocation();

  const entry = NAV_ENTRIES.find(
    (candidate) =>
      location.pathname === candidate.path || location.pathname.startsWith(`${candidate.path}/`),
  );

  const title = entry === undefined ? t('sidebarLabel') : t(entry.labelKey);

  return (
    <PageShell width="page" isCentered>
      <EmptyState
        icon={<Hammer aria-hidden="true" className="size-8" />}
        title={title}
        description={t('comingSoon')}
      />
    </PageShell>
  );
}
