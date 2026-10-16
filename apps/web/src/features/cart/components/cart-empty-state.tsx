import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function CartEmptyState() {
  const { t } = useTranslation('cart');

  return (
    <div className="shadow-xs rounded-overlay border-border flex flex-col items-center justify-center border bg-white px-6 py-16 text-center">
      <div className="rounded-overlay bg-primary-subtle text-primary flex size-20 items-center justify-center">
        <ShoppingBag className="size-10" />
      </div>

      <h2 className="text-heading text-foreground mt-5 font-bold">{t('empty.title')}</h2>
      <p className="text-label text-muted-foreground mt-2 max-w-md leading-relaxed">
        {t('empty.description')}
      </p>

      <Link
        to="/"
        className="rounded-overlay bg-primary text-label shadow-raised hover:bg-primary-hover mt-6 flex items-center gap-2 px-6 py-3 font-bold text-white transition-all active:scale-[0.99]"
      >
        <span>{t('empty.cta')}</span>
        <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
