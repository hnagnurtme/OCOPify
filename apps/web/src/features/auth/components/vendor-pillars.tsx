import { BarChart3, CheckCircle2, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function VendorPillars() {
  const { t } = useTranslation('auth');

  return (
    <div className="space-y-4 pt-4">
      <div className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
        <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-white" />
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-white">
            {t('banner.vendor.pillars.inventory.title')}
          </h3>
          <p className="text-xs leading-relaxed text-white/80">
            {t('banner.vendor.pillars.inventory.desc')}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
        <Truck className="mt-0.5 h-5 w-5 shrink-0 text-white" />
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-white">
            {t('banner.vendor.pillars.logistics.title')}
          </h3>
          <p className="text-xs leading-relaxed text-white/80">
            {t('banner.vendor.pillars.logistics.desc')}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white" />
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-white">
            {t('banner.vendor.pillars.settlement.title')}
          </h3>
          <p className="text-xs leading-relaxed text-white/80">
            {t('banner.vendor.pillars.settlement.desc')}
          </p>
        </div>
      </div>
    </div>
  );
}
