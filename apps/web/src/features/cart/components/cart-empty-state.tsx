import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function CartEmptyState() {
  const { t } = useTranslation('cart');

  return (
    <div className="shadow-xs flex flex-col items-center justify-center rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-50 text-[#1E6915]">
        <ShoppingBag className="h-10 w-10" />
      </div>

      <h2 className="mt-5 text-xl font-bold text-[#151E19]">{t('empty.title')}</h2>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-[#66736B]">
        {t('empty.description')}
      </p>

      <Link
        to="/"
        className="mt-6 flex items-center gap-2 rounded-xl bg-[#1E6915] px-6 py-3 text-xs font-bold text-white shadow-sm transition-all hover:bg-[#165010] active:scale-[0.99]"
      >
        <span>{t('empty.cta')}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
