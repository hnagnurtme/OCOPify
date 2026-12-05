import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { ADMIN_DASHBOARD_LINKS } from '@/features/admin-dashboard/endpoints';
import { formatCount, formatRateBps } from '@/features/admin-dashboard/format';
import type { DashboardQueueCounts } from '@/features/admin-dashboard/types';
import {
  Alert,
  Button,
  Card,
  ErrorState,
  Skeleton,
  buttonVariants,
  type AlertTone,
} from '@/shared/ui';

export interface ActionQueueCardProps {
  counts: DashboardQueueCounts;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

interface QueueRow {
  id: string;
  tone: AlertTone;
  title: string;
  detail: string | null;
  actionLabel: string;
  to: string;
}

/**
 * "Cảnh báo cần xử lý" (DR-0042 §1). Figma draws two rows — products waiting
 * and shops over the cancellation threshold; the plan's other two queues
 * (applications, facility certificates) follow with the same shape. A row with
 * nothing waiting is left out; when every row is, one quiet line says so.
 *
 * Figma's "Thời hạn SLA 24h sắp kết thúc." is dropped: product review has no
 * SLA (Lệch #7).
 */
export function ActionQueueCard({ counts, isLoading, isError, onRetry }: ActionQueueCardProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;

  const rows: QueueRow[] = [];

  if (counts.pendingProducts !== null && counts.pendingProducts > 0) {
    rows.push({
      id: 'products',
      tone: 'warning',
      title: t('queue.products.title', {
        count: counts.pendingProducts,
        formatted: formatCount(language, counts.pendingProducts),
      }),
      detail: null,
      actionLabel: t('queue.products.action'),
      to: ADMIN_DASHBOARD_LINKS.PENDING_PRODUCTS,
    });
  }

  if (counts.violatingVendors !== null && counts.violatingVendors > 0) {
    rows.push({
      id: 'violations',
      tone: 'danger',
      title: t('queue.violations.title', {
        count: counts.violatingVendors,
        formatted: formatCount(language, counts.violatingVendors),
      }),
      detail:
        counts.violationAboveBps === null
          ? null
          : t('queue.violations.detail', {
              threshold: formatRateBps(language, counts.violationAboveBps),
            }),
      actionLabel: t('queue.violations.action'),
      to: ADMIN_DASHBOARD_LINKS.VIOLATING_VENDORS,
    });
  }

  if (counts.awaitingApplications !== null && counts.awaitingApplications > 0) {
    rows.push({
      id: 'applications',
      tone: 'warning',
      title: t('queue.applications.title', {
        count: counts.awaitingApplications,
        formatted: formatCount(language, counts.awaitingApplications),
      }),
      detail:
        counts.overdueApplications !== null && counts.overdueApplications > 0
          ? t('queue.applications.overdue', {
              count: counts.overdueApplications,
              formatted: formatCount(language, counts.overdueApplications),
            })
          : null,
      actionLabel: t('queue.applications.action'),
      to: ADMIN_DASHBOARD_LINKS.VENDOR_APPLICATIONS,
    });
  }

  if (counts.pendingCertifications !== null && counts.pendingCertifications > 0) {
    rows.push({
      id: 'certifications',
      tone: 'info',
      title: t('queue.certifications.title', {
        count: counts.pendingCertifications,
        formatted: formatCount(language, counts.pendingCertifications),
      }),
      detail: null,
      actionLabel: t('queue.certifications.action'),
      to: ADMIN_DASHBOARD_LINKS.VENDOR_CERTIFICATIONS,
    });
  }

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-heading text-foreground font-semibold">{t('queue.title')}</h2>
        <p className="text-muted-foreground text-label">{t('queue.subtitle')}</p>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : isError ? (
        <ErrorState
          isInline
          title={t('queue.loadFailed')}
          action={
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <Alert tone="success">{t('queue.empty')}</Alert>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Alert
                tone={row.tone}
                title={row.title}
                action={
                  <Link
                    to={row.to}
                    className={buttonVariants({
                      size: 'sm',
                      variant: row.tone === 'danger' ? 'destructive' : 'primary',
                    })}
                  >
                    {row.actionLabel}
                  </Link>
                }
              >
                {row.detail === null ? null : <p>{row.detail}</p>}
              </Alert>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
