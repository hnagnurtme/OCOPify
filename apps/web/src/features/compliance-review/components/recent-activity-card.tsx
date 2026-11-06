import {
  CheckCircle2,
  FilePlus2,
  FileText,
  MessageSquareWarning,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { ComplianceSummary } from '@/features/compliance-review/api/use-compliance-summary';
import { formatTimeAgo } from '@/features/compliance-review/format';
import { Card, EmptyState, Skeleton } from '@/shared/ui';

type Activity = ComplianceSummary['recentActivity'][number];

const EVENT_ICONS = {
  APPLICATION_ACCEPTED: CheckCircle2,
  APPLICATION_REJECTED: XCircle,
  APPLICATION_NEED_INFO: MessageSquareWarning,
  APPLICATION_CREATED: FilePlus2,
  APPLICATION_WITHDRAWN: Undo2,
} as const;

function iconFor(eventType: string) {
  return eventType in EVENT_ICONS ? EVENT_ICONS[eventType as keyof typeof EVENT_ICONS] : FileText;
}

export interface RecentActivityCardProps {
  items: readonly Activity[] | undefined;
  isLoading: boolean;
}

/**
 * "Hoạt động gần đây" (Figma `225:11896`): the newest review events across
 * every hồ sơ. Each line links to the hồ sơ it is about.
 */
export function RecentActivityCard({ items, isLoading }: RecentActivityCardProps) {
  const { t, i18n } = useTranslation('compliance');

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-heading text-foreground">{t('overview.activity.title')}</h2>

      {isLoading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : items === undefined || items.length === 0 ? (
        <EmptyState isInline title={t('overview.activity.empty')} />
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {items.map((item) => {
            const Icon = iconFor(item.eventType);
            const when = formatTimeAgo(item.createdAt, i18n.language);
            return (
              <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span className="bg-primary-light text-primary rounded-pill flex size-8 shrink-0 items-center justify-center">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-label text-foreground">
                    {t(`events.${item.eventType}`, { defaultValue: item.eventType })}
                    {': '}
                    <Link
                      className="text-primary hover:underline"
                      to={`/compliance/applications/${item.applicationId}`}
                    >
                      {item.legalName}
                    </Link>
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {item.actorName === null
                      ? when
                      : t('overview.activity.by', { when, actor: item.actorName })}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
