import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useFeaturedVendors } from '@/features/home/api';
import { VendorCard } from '@/features/home/components/shared';

export function VendorsSection() {
  const { t } = useTranslation('home');
  const { data: vendors = [], isLoading } = useFeaturedVendors(3);

  if (isLoading) {
    return (
      <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="rounded-overlay bg-sunken/50 h-72 w-full animate-pulse" />
      </section>
    );
  }

  if (vendors.length === 0) return null;

  return (
    <section className="max-w-storefront mx-auto px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {/* Header matching Figma vendors.png */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-foreground text-title sm:text-display font-black tracking-tight">
            {t('vendors.title')}
          </h2>
          <p className="text-muted-foreground text-label sm:text-body mt-1">
            {t('vendors.subtitle')}
          </p>
        </div>

        <Link
          to="/vendors"
          className="text-primary text-body inline-flex items-center gap-1 font-bold transition-all hover:underline"
        >
          <span>{t('vendors.viewAll')}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* 3 Vendor Cards matching Figma */}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
        {vendors.map((v) => (
          <VendorCard key={v.id} vendor={v} />
        ))}
      </div>
    </section>
  );
}
