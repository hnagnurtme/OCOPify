import { ShieldCheck, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/entities/session';
import { cn } from '@/lib/utils';

interface WorkspaceBadgeProps {
  /** Rail mode: the icon tile alone, with the name as its tooltip. */
  isCollapsed: boolean;
}

/**
 * Which workspace the menu below belongs to.
 *
 * The same sidebar serves a platform officer and a gian hàng owner, and the two
 * menus differ only by which rows they contain — which is no help to a person
 * holding both, or to one reading a screenshot in a bug report. This names the
 * context once, at the top, so the rows underneath are read in it.
 *
 * The gian hàng's own name is not here: the session carries `activeVendorId`
 * and the membership role, not a display name, and fetching one for a label
 * would put a request in the shell that every page then waits behind.
 */
export function WorkspaceBadge({ isCollapsed }: WorkspaceBadgeProps) {
  const { t } = useTranslation('nav');
  const role = useAuthStore((state) => state.user?.role);
  const activeVendorRole = useAuthStore((state) => state.sessionContext?.activeVendorRole ?? null);
  const platformDesk = useAuthStore((state) => state.sessionContext?.platformDesk ?? null);

  const isAdmin = role === 'PLATFORM_ADMIN';
  const hasVendor = activeVendorRole !== null;

  // A customer with no membership sees neither group, so neither does this.
  if (!isAdmin && !hasVendor) return null;

  const Icon = isAdmin ? ShieldCheck : Store;
  const name = isAdmin ? t('workspace.admin') : t('workspace.vendor');
  // Desk staff are named by their desk, as the Figma sidebars do (DR-0043).
  const adminDetail =
    platformDesk === null ? t('workspace.adminDetail') : t(`workspace.desks.${platformDesk}`);
  const detail = isAdmin ? adminDetail : t(`workspace.roles.${activeVendorRole ?? 'STAFF'}`);

  return (
    <div
      className={cn(
        'border-border bg-muted rounded-surface mx-2 mb-1 mt-3 flex items-center border',
        isCollapsed ? 'justify-center p-1.5' : 'gap-2.5 p-2',
      )}
      title={isCollapsed ? `${name} · ${detail}` : undefined}
    >
      <span className="bg-card text-primary rounded-control border-border flex size-7 shrink-0 items-center justify-center border">
        <Icon className="size-4" aria-hidden="true" />
      </span>

      {isCollapsed ? null : (
        <span className="min-w-0">
          <span className="text-label text-foreground block truncate font-semibold">{name}</span>
          <span className="text-caption text-muted-foreground block truncate font-medium normal-case">
            {detail}
          </span>
        </span>
      )}
    </div>
  );
}
