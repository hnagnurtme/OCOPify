import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { HeaderBrand } from './header-brand';
import { SupportModal } from './support-modal';

interface AuthHeaderProps {
  className?: string;
}

export function AuthHeader({ className }: AuthHeaderProps) {
  const { t } = useTranslation('auth');
  const [isSupportOpen, setSupportOpen] = useState(false);

  return (
    <header className={cn('bg-card flex w-full items-center justify-between', className)}>
      <HeaderBrand />
      {/*
        A `<button>`, not an anchor: it opens a dialog rather than navigating,
        and `<a href="#">` as a button is the a11y defect this replaces
        (plan §2.5, §9).
      */}
      <button
        type="button"
        className="text-foreground/80 hover:text-primary text-label cursor-pointer font-medium transition-colors"
        onClick={() => {
          setSupportOpen(true);
        }}
      >
        {t('header.needHelp')}
      </button>

      {isSupportOpen ? (
        <SupportModal
          onClose={() => {
            setSupportOpen(false);
          }}
        />
      ) : null}
    </header>
  );
}
