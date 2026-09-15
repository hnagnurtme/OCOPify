import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileCheck2,
  QrCode,
  Truck,
  BarChart3,
  CheckCircle2,
  ShieldCheck,
  Building2,
} from 'lucide-react';

interface LoginHeroBannerProps {
  role: 'customer' | 'vendor';
}

export function LoginHeroBanner({ role }: LoginHeroBannerProps): React.JSX.Element {
  const { t } = useTranslation('auth');

  if (role === 'customer') {
    return (
      <div className="from-primary via-primary to-primary-active text-primary-foreground relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br p-8 lg:p-10">
        <div className="relative z-10 space-y-6">
          <div className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
            {t('banner.customer.badge')}
          </div>
          <div className="space-y-3">
            <h2 className="text-2xl font-bold leading-tight text-white lg:text-3xl">
              {t('banner.customer.title')}
            </h2>
            <p className="text-sm leading-relaxed text-white/80">{t('banner.customer.subtitle')}</p>
          </div>

          <div className="space-y-4 pt-4">
            <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
              <FileCheck2 className="h-5 w-5 shrink-0 text-white" />
              <span className="text-sm font-medium text-white">
                {t('banner.customer.pillars.p1')}
              </span>
            </div>
            <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
              <QrCode className="h-5 w-5 shrink-0 text-white" />
              <span className="text-sm font-medium text-white">
                {t('banner.customer.pillars.p2')}
              </span>
            </div>
            <div className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/10 p-3.5 backdrop-blur-sm">
              <Truck className="h-5 w-5 shrink-0 text-white" />
              <span className="text-sm font-medium text-white">
                {t('banner.customer.pillars.p3')}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm">
              <Building2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">{t('banner.customer.attribution')}</p>
              <p className="text-[11px] text-white/75">{t('banner.customer.attributionSub')}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Banner dành cho Chủ Gian Hàng / HTX
  return (
    <div className="from-primary via-primary to-primary-active text-primary-foreground relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br p-8 lg:p-10">
      <div className="relative z-10 space-y-6">
        <div className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide backdrop-blur-md">
          {t('banner.vendor.badge')}
        </div>
        <div className="space-y-3">
          <h2 className="text-2xl font-bold leading-tight text-white lg:text-3xl">
            {t('banner.vendor.title')}
          </h2>
          <p className="text-sm leading-relaxed text-white/80">{t('banner.vendor.subtitle')}</p>
        </div>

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
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-8 text-xs text-white/80">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-white" />
          <span>{t('banner.vendor.footer.standard')}</span>
        </div>
        <span className="font-mono text-[11px] text-white/70">
          {t('banner.vendor.footer.version')}
        </span>
      </div>
    </div>
  );
}
