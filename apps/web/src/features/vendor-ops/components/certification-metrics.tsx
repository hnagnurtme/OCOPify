import { BadgeCheck, Clock3 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { Card } from '@/shared/ui';

export interface CertificationMetricsProps {
  /** Every certificate the shop holds, not the ones on this page. */
  total: number;
  /** The server's own count of certificates inside the 30-day window. */
  expiringSoon: number;
}

interface Metric {
  id: string;
  icon: LucideIcon;
  tone: string;
  value: number;
  label: string;
}

/**
 * Figma `497:42567`: the strip of counters above the certificate list.
 *
 * Two tiles, not the four Figma draws. `Đang hiệu lực` and `Đã hết hạn` can
 * only be counted over the twenty rows of the current page, which is wrong on
 * every page but the last, and `Sản phẩm bị ẩn` has no field behind it at all
 * (DR-0030). Both numbers here are the server's, over the whole shop.
 */
export function CertificationMetrics({ total, expiringSoon }: CertificationMetricsProps) {
  const { t } = useTranslation('vendorOps');

  const metrics: Metric[] = [
    {
      id: 'total',
      icon: BadgeCheck,
      tone: 'bg-primary-light text-primary',
      value: total,
      label: t('certifications.metrics.total'),
    },
    {
      id: 'expiringSoon',
      icon: Clock3,
      tone: 'bg-warning-light text-warning',
      value: expiringSoon,
      label: t('certifications.metrics.expiringSoon'),
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {metrics.map((metric) => (
        <Card key={metric.id}>
          <div className="flex items-center gap-3">
            <span
              className={cn('rounded-inner flex size-10 items-center justify-center', metric.tone)}
            >
              <metric.icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-foreground text-title font-bold">{metric.value}</p>
              <p className="text-muted-foreground text-caption">{metric.label}</p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
