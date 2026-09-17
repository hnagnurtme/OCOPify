import { FileCheck2, QrCode, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconText } from '@/shared/ui';

const pillarClassName =
  'border-primary-foreground/15 bg-primary-foreground/10 gap-3.5 rounded-xl border p-3.5 backdrop-blur-sm';
const iconClassName = 'text-primary-foreground h-5 w-5 shrink-0';

export function CustomerBannerPillars() {
  const { t } = useTranslation('auth');

  return (
    <div className="space-y-4 pt-4">
      <IconText icon={<FileCheck2 className={iconClassName} />} className={pillarClassName}>
        <span className="text-primary-foreground text-sm font-medium">
          {t('banner.customer.pillars.p1')}
        </span>
      </IconText>
      <IconText icon={<QrCode className={iconClassName} />} className={pillarClassName}>
        <span className="text-primary-foreground text-sm font-medium">
          {t('banner.customer.pillars.p2')}
        </span>
      </IconText>
      <IconText icon={<Truck className={iconClassName} />} className={pillarClassName}>
        <span className="text-primary-foreground text-sm font-medium">
          {t('banner.customer.pillars.p3')}
        </span>
      </IconText>
    </div>
  );
}
