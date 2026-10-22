import { Store, Ticket, Truck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useUserVouchers } from '@/features/profile/api';
import type { UserVoucherItem } from '@/features/profile/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

type VoucherTab = 'ALL' | 'PLATFORM' | 'VENDOR';

export function ProfileVouchersPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<VoucherTab>('ALL');
  const [voucherCodeInput, setVoucherCodeInput] = useState('');

  const { data: vouchers = [], isLoading } = useUserVouchers(activeTab);

  const tabs: { key: VoucherTab; label: string }[] = [
    { key: 'ALL', label: t('vouchers.tabs.all') },
    { key: 'PLATFORM', label: t('vouchers.tabs.platform') },
    { key: 'VENDOR', label: t('vouchers.tabs.vendor') },
  ];

  const handleSaveCode = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!voucherCodeInput.trim()) return;

    showToast({ type: 'success', message: t('vouchers.saveSuccess') });
    setVoucherCodeInput('');
  };

  const getVoucherTheme = (voucher: UserVoucherItem) => {
    if (voucher.voucherType === 'FREESHIP') {
      return {
        bg: 'bg-primary',
        text: 'text-primary',
        border: 'border-primary-light',
        lightBg: 'bg-primary-subtle',
        icon: <Truck className="size-6 text-white" />,
        tag: 'Freeship',
      };
    }
    if (voucher.voucherType === 'VENDOR') {
      return {
        bg: 'bg-warning',
        text: 'text-warning',
        border: 'border-warning-border',
        lightBg: 'bg-warning-light',
        icon: <Store className="size-6 text-white" />,
        tag: voucher.vendorName ?? 'HTX',
      };
    }
    return {
      bg: 'bg-primary',
      text: 'text-primary',
      border: 'border-primary-light',
      lightBg: 'bg-primary-subtle',
      icon: <Ticket className="size-6 text-white" />,
      tag: 'OCOPify',
    };
  };

  return (
    <div>
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-3">
        <h1 className="text-heading text-foreground font-bold">{t('vouchers.title')}</h1>
        <button
          type="button"
          onClick={() => {
            showToast({
              type: 'info',
              message: 'Mã voucher được tự động áp dụng tại giỏ hàng khi đạt giá trị tối thiểu',
            });
          }}
          className="text-body text-muted-foreground transition-colors hover:underline"
        >
          {t('vouchers.learnMore')}
        </button>
      </div>

      {/* 2. Voucher Input Box */}
      <div className="bg-muted my-4 p-3">
        <form onSubmit={handleSaveCode} className="flex gap-3">
          <input
            type="text"
            value={voucherCodeInput}
            onChange={(e) => {
              setVoucherCodeInput(e.target.value.toUpperCase());
            }}
            placeholder={t('vouchers.inputPlaceholder')}
            className="rounded-inner border-border text-body text-foreground placeholder:text-foreground-disabled focus:border-border-strong flex-1 border bg-white px-4 py-2 uppercase outline-none"
          />
          <button
            type="submit"
            disabled={!voucherCodeInput.trim()}
            className="rounded-inner bg-foreground-disabled text-body text-muted-foreground hover:bg-foreground-disabled px-6 py-2 font-medium transition-colors disabled:opacity-50"
          >
            {t('vouchers.saveBtn')}
          </button>
        </form>
      </div>

      {/* 3. Tabs */}
      <div className="border-border flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'text-body mr-8 border-b-2 py-3 font-medium transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary'
                : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 4. Voucher Tickets Grid */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="rounded-pill border-primary size-8 animate-spin border-2 border-t-transparent" />
        </div>
      ) : vouchers.length === 0 ? (
        <div className="text-body text-muted-foreground py-16 text-center">
          {t('vouchers.noVouchers')}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {vouchers.map((v) => {
            const theme = getVoucherTheme(v);
            const destinationUrl = v.vendorSlug ? `/vendors/${v.vendorSlug}` : '/cart';

            return (
              <div
                key={v.id}
                className="rounded-inner border-border flex items-stretch overflow-hidden border bg-white"
              >
                {/* Left Ticket Stub */}
                <div
                  className={cn(
                    'flex w-28 shrink-0 flex-col items-center justify-center p-3 text-center text-white',
                    theme.bg,
                  )}
                >
                  {theme.icon}
                  <span className="text-caption mt-1 line-clamp-2 px-1 font-bold leading-tight">
                    {theme.tag}
                  </span>
                </div>

                {/* Ticket Details */}
                <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-body text-foreground line-clamp-1 font-bold">
                        {v.title}
                      </h3>
                      <span className="border-primary text-caption text-primary rounded border px-1.5 py-0.5">
                        {t('vouchers.limitedQuantity')}
                      </span>
                    </div>
                    {v.description && (
                      <p className="text-label text-muted-foreground mt-1 line-clamp-1">
                        {v.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-label text-foreground-disabled">
                      {v.isExpiringSoon ? (
                        <span className="text-destructive">Sắp hết hạn: {v.expiresAt}</span>
                      ) : (
                        <span>Có hiệu lực đến {v.expiresAt}</span>
                      )}
                    </span>

                    <Link
                      to={destinationUrl}
                      className="rounded-inner bg-primary text-label text-primary-foreground hover:bg-primary-hover px-4 py-1.5 font-medium transition-colors"
                    >
                      {t('vouchers.useNow')}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
