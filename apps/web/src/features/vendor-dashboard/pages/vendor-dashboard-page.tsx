import { useTranslation } from 'react-i18next';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { EmptyState, PageHeader, PageShell } from '@/shared/ui';

/**
 * The gian hàng landing page.
 *
 * A placeholder with a real frame rather than a "Coming Soon" string: the route
 * has to exist for an approved application to land somewhere, and the shell
 * around it — sidebar, header band, guard — is what this commit is proving. The
 * panels themselves (products, orders, payouts) are separate work.
 */
export function VendorDashboardPage() {
  const { t } = useTranslation('nav');
  const user = useAuthStore((state) => state.user);
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  return (
    <PageShell
      width="full"
      header={
        /* The prop is spread rather than passed as `undefined`: the shell's
           props are exactly-optional, so an explicit undefined is a type error
           and not the same thing as omitting it. */
        <PageHeader
          title={t('vendorDashboard')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
          {...(user === null ? {} : { subtitle: user.fullName })}
        />
      }
    >
      <EmptyState title={t('vendorDashboard')} description={t('comingSoon')} />
    </PageShell>
  );
}
