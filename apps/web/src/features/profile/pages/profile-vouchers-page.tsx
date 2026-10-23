import { Package, Store, Ticket } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { useUserVouchers } from '@/features/profile/api';
import type { UserVoucherItem } from '@/features/profile/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

type VoucherTab = 'ALL' | 'PLATFORM' | 'VENDOR';

function formatVoucherExpiry(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = String(d.getFullYear());
    return `${day}.${month}.${year}`;
  } catch {
    return dateStr;
  }
}

export function ProfileVouchersPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const validTabs: VoucherTab[] = ['ALL', 'PLATFORM', 'VENDOR'];
  const tabParam = searchParams.get('tab') as VoucherTab | null;
  const activeTab: VoucherTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'ALL';

  const handleTabChange = (tab: VoucherTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'ALL') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        return next;
      },
      { replace: true },
    );
  };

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
        bg: 'bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8]',
        text: 'text-[#2563EB]',
        icon: <Package className="h-6 w-6 text-white" />,
        tag: 'Freeship',
        subtag: null,
      };
    }
    if (voucher.voucherType === 'VENDOR') {
      return {
        bg: 'bg-gradient-to-br from-[#F97316] to-[#EA580C]',
        text: 'text-[#EA580C]',
        icon: <Store className="h-6 w-6 text-white" />,
        tag: voucher.vendorName ?? 'Gian hàng HTX',
        subtag: null,
      };
    }
    return {
      bg: 'bg-gradient-to-br from-[#1E6915] to-[#14532D]',
      text: 'text-[#166534]',
      icon: <Ticket className="h-6 w-6 text-white" />,
      tag: 'OCOPify',
      subtag: 'Toàn Sàn',
    };
  };

  return (
    <div>
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-3">
        <h1 className="text-foreground text-xl font-bold">{t('vouchers.title')}</h1>
        <button
          type="button"
          onClick={() => {
            showToast({
              type: 'info',
              message: 'Mã voucher được tự động áp dụng tại giỏ hàng khi đạt giá trị tối thiểu',
            });
          }}
          className="text-muted-foreground text-sm transition-colors hover:underline"
        >
          {t('vouchers.learnMore')}
        </button>
      </div>

      {/* 2. Voucher Input Box */}
      <div className="bg-muted/20 my-4 rounded-xl p-3.5">
        <form onSubmit={handleSaveCode} className="flex gap-3">
          <input
            type="text"
            value={voucherCodeInput}
            onChange={(e) => {
              setVoucherCodeInput(e.target.value.toUpperCase());
            }}
            placeholder={t('vouchers.inputPlaceholder')}
            className="border-border/80 text-foreground placeholder:text-muted-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 flex-1 rounded-lg border bg-white px-4 py-2 text-sm uppercase outline-none transition-all focus:ring-1"
          />
          <button
            type="submit"
            disabled={!voucherCodeInput.trim()}
            className="bg-primary text-primary-foreground hover:bg-primary-hover disabled:bg-muted disabled:text-muted-foreground rounded-lg px-6 py-2 text-sm font-medium transition-colors disabled:opacity-50"
          >
            {t('vouchers.saveBtn')}
          </button>
        </form>
      </div>

      {/* 3. Tabs */}
      <div className="border-border/60 flex border-b">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              handleTabChange(tab.key);
            }}
            className={cn(
              'text-body mr-8 border-b-2 py-3 font-medium transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary font-semibold'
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
          <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        </div>
      ) : vouchers.length === 0 ? (
        <div className="text-muted-foreground py-16 text-center text-sm">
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
                className="border-border/70 shadow-2xs hover:border-border-strong hover:shadow-xs relative flex items-stretch overflow-hidden rounded-xl border bg-white transition-all"
              >
                {/* Left Ticket Stub */}
                <div
                  className={cn(
                    'relative flex w-28 shrink-0 select-none flex-col items-center justify-center p-3 text-center text-white sm:w-32',
                    theme.bg,
                  )}
                >
                  <div className="backdrop-blur-xs shadow-xs flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
                    {theme.icon}
                  </div>
                  <span className="drop-shadow-xs mt-2 line-clamp-2 px-1 text-xs font-bold leading-tight">
                    {theme.tag}
                  </span>
                  {theme.subtag && (
                    <span className="mt-0.5 text-[10px] font-medium text-white/90">
                      {theme.subtag}
                    </span>
                  )}

                  {/* Dashed ticket separator line */}
                  <div className="absolute bottom-0 right-0 top-0 border-r-2 border-dashed border-white/40" />

                  {/* Top & bottom circular ticket notches */}
                  <div className="border-border/60 absolute -right-2 -top-2 h-4 w-4 rounded-full border bg-white" />
                  <div className="border-border/60 absolute -bottom-2 -right-2 h-4 w-4 rounded-full border bg-white" />
                </div>

                {/* Ticket Details */}
                <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-foreground line-clamp-1 text-sm font-bold">{v.title}</h3>
                      <span
                        className={cn(
                          'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium',
                          v.isExpiringSoon
                            ? 'border-destructive/30 bg-destructive/10 text-destructive'
                            : 'border-primary/40 bg-primary-light text-primary',
                        )}
                      >
                        {v.badgeLabel ?? t('vouchers.limitedQuantity')}
                      </span>
                    </div>
                    {v.description && (
                      <p className="text-muted-foreground mt-1 line-clamp-1 text-xs">
                        {v.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-muted-foreground text-xs">
                      {v.isExpiringSoon ? (
                        <span className="text-destructive font-medium">
                          Sắp hết hạn: {formatVoucherExpiry(v.expiresAt)}
                        </span>
                      ) : (
                        <span>Có hiệu lực đến {formatVoucherExpiry(v.expiresAt)}</span>
                      )}
                    </span>

                    <Link
                      to={destinationUrl}
                      className="bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors active:scale-95"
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
