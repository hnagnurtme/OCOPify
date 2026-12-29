import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';

import { env } from '@/config/env';

/**
 * Tells every visitor that orders, reviews and sales on this deployment are
 * simulated (plan/17 §2, DR-0070). Not dismissible: the seeded reviews stay on
 * the page after a reader would have closed it.
 */
export function DemoNotice() {
  const { t } = useTranslation('common');
  if (!env.VITE_DEMO_NOTICE) return null;

  return (
    <p
      role="note"
      className="bg-warning-50 text-warning-800 border-warning-200 text-label shrink-0 border-b px-4 py-2 text-center font-semibold"
    >
      {t('demoNotice')}
    </p>
  );
}

/** Frame of the pages that scroll the document. `AppLayout` places its own. */
export function DemoNoticeLayout() {
  return (
    <>
      <DemoNotice />
      <Outlet />
    </>
  );
}
