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
        bg: 'bg-emerald-600',
        text: 'text-emerald-700',
        border: 'border-emerald-200',
        lightBg: 'bg-emerald-50',
        icon: <Truck className="h-6 w-6 text-white" />,
        tag: 'Freeship',
      };
    }
    if (voucher.voucherType === 'VENDOR') {
      return {
        bg: 'bg-amber-600',
        text: 'text-amber-700',
        border: 'border-amber-200',
        lightBg: 'bg-amber-50',
        icon: <Store className="h-6 w-6 text-white" />,
        tag: voucher.vendorName ?? 'Cửa hàng',
      };
    }
    return {
      bg: 'bg-[#15803D]',
      text: 'text-[#15803D]',
      border: 'border-emerald-200',
      lightBg: 'bg-emerald-50',
      icon: <Ticket className="h-6 w-6 text-white" />,
      tag: 'OCOPify',
    };
  };

  return (
    <div>
      {/* 1. Header */}
      <div className="flex items-center justify-between pb-3">
        <h1 className="text-xl font-bold text-gray-900">{t('vouchers.title')}</h1>
        <button
          type="button"
          onClick={() => {
            showToast({
              type: 'info',
              message: 'Mã voucher được tự động áp dụng tại giỏ hàng khi đạt giá trị tối thiểu',
            });
          }}
          className="text-sm text-gray-500 transition-colors hover:underline"
        >
          {t('vouchers.learnMore')}
        </button>
      </div>

      {/* 2. Voucher Input Box */}
      <div className="my-4 bg-[#F8F9FA] p-3">
        <form onSubmit={handleSaveCode} className="flex gap-3">
          <input
            type="text"
            value={voucherCodeInput}
            onChange={(e) => {
              setVoucherCodeInput(e.target.value.toUpperCase());
            }}
            placeholder={t('vouchers.inputPlaceholder')}
            className="flex-1 rounded-sm border border-gray-200 bg-white px-4 py-2 text-sm uppercase text-gray-900 outline-none placeholder:text-gray-400 focus:border-gray-300"
          />
          <button
            type="submit"
            disabled={!voucherCodeInput.trim()}
            className="rounded-sm bg-gray-300 px-6 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-400 disabled:opacity-50"
          >
            {t('vouchers.saveBtn')}
          </button>
        </form>
      </div>

      {/* 3. Tabs */}
      <div className="flex border-b border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
            }}
            className={cn(
              'mr-8 border-b-2 py-3 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'border-[#1E4D2B] text-[#1E4D2B]'
                : 'border-transparent text-gray-600 hover:text-gray-900',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 4. Voucher Tickets Grid */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
        </div>
      ) : vouchers.length === 0 ? (
        <div className="py-16 text-center text-sm text-gray-500">{t('vouchers.noVouchers')}</div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {vouchers.map((v) => {
            const theme = getVoucherTheme(v);
            const destinationUrl = v.vendorSlug ? `/vendors/${v.vendorSlug}` : '/cart';

            return (
              <div
                key={v.id}
                className="flex items-stretch overflow-hidden rounded-sm border border-gray-200 bg-white"
              >
                {/* Left Ticket Stub */}
                <div
                  className={cn(
                    'flex w-28 shrink-0 flex-col items-center justify-center p-3 text-center text-white',
                    theme.bg,
                  )}
                >
                  {theme.icon}
                  <span className="mt-1 line-clamp-2 px-1 text-[11px] font-bold leading-tight">
                    {theme.tag}
                  </span>
                </div>

                {/* Ticket Details */}
                <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="line-clamp-1 text-sm font-bold text-gray-900">{v.title}</h3>
                      <span className="rounded border border-emerald-600 px-1.5 py-0.5 text-[10px] text-emerald-600">
                        {t('vouchers.limitedQuantity')}
                      </span>
                    </div>
                    {v.description && (
                      <p className="mt-1 line-clamp-1 text-xs text-gray-500">{v.description}</p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-400">
                      {v.isExpiringSoon ? (
                        <span className="text-red-500">Sắp hết hạn: {v.expiresAt}</span>
                      ) : (
                        <span>Có hiệu lực đến {v.expiresAt}</span>
                      )}
                    </span>

                    <Link
                      to={destinationUrl}
                      className="rounded-sm bg-[#1E4D2B] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#166534]"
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
