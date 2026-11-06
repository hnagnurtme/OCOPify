import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { ComplianceSummary } from '@/features/compliance-review/api/use-compliance-summary';
import { Alert, Card, Skeleton, buttonVariants } from '@/shared/ui';

type Urgent = ComplianceSummary['urgentApplications'][number];

export interface UrgentApplicationsCardProps {
  items: readonly Urgent[] | undefined;
  isLoading: boolean;
}

/**
 * "Hồ sơ cần xử lý gấp" (Figma `225:11948`): hồ sơ past their review deadline,
 * the longest overdue first. Same predicate as the queue's "quá hạn" filter,
 * which the footer link opens.
 */
export function UrgentApplicationsCard({ items, isLoading }: UrgentApplicationsCardProps) {
  const { t } = useTranslation('compliance');

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-heading text-foreground">{t('overview.urgent.title')}</h2>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : items === undefined || items.length === 0 ? (
        <Alert tone="success">{t('overview.urgent.empty')}</Alert>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.id}>
                <Alert
                  tone="danger"
                  title={item.legalName}
                  action={
                    <Link
                      to={`/compliance/applications/${item.id}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {t('overview.urgent.action')}
                    </Link>
                  }
                >
                  <p>{t('overview.urgent.overdue', { count: item.overdueHours })}</p>
                </Alert>
              </li>
            ))}
          </ul>
          <Link
            to="/compliance/applications?overdue=true"
            className="text-label text-primary self-start hover:underline"
          >
            {t('overview.urgent.viewAll')}
          </Link>
        </>
      )}
    </Card>
  );
}
