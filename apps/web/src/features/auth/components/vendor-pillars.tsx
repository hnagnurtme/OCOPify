import { BarChart3, CheckCircle2, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const VENDOR_PILLARS = [
  { key: 'inventory', icon: BarChart3 },
  { key: 'logistics', icon: Truck },
  { key: 'settlement', icon: CheckCircle2 },
] as const;

export function VendorPillars() {
  const { t } = useTranslation('auth');

  return (
    <div className="space-y-4 pt-4">
      {VENDOR_PILLARS.map(({ key, icon: Icon }) => (
        <div
          key={key}
          className="border-primary-foreground/15 bg-primary-foreground/10 flex items-start gap-3.5 rounded-xl border p-3.5 backdrop-blur-sm"
        >
          <Icon className="text-primary-foreground mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-0.5">
            <h3 className="text-primary-foreground text-sm font-semibold">
              {t(`banner.vendor.pillars.${key}.title`)}
            </h3>
            <p className="text-primary-foreground/80 text-xs leading-relaxed">
              {t(`banner.vendor.pillars.${key}.desc`)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
