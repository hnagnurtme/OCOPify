import { Check, Coins } from 'lucide-react';
import { useState } from 'react';

import { usePurchaseVendorAiPack } from '@/features/ai-assistant/api/use-ai-assistant';
import type {
  PurchaseVendorAiPackDto,
  VendorAiPackageItem,
  VendorAiQuotaDetails,
} from '@/features/ai-assistant/types';
import { cn } from '@/lib/utils';
import { Button, Dialog, Spinner, useToast } from '@/shared/ui';

export interface VendorAiPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotaDetails?: VendorAiQuotaDetails | undefined;
  isLoading?: boolean | undefined;
}

const DEFAULT_PACKAGES: VendorAiPackageItem[] = [
  {
    planCode: 'AI_PACK_30',
    name: 'Gói Cơ Bản',
    description: 'Tra cứu báo cáo bán hàng & phân tích hoạt động định kỳ cho gian hàng',
    creditsAdded: 30,
    priceMinor: 49_000,
    currencyCode: 'VND',
  },
  {
    planCode: 'AI_PACK_100',
    name: 'Gói Tiêu Chuẩn',
    description: 'Phân tích xu hướng tiêu dùng & lập kế hoạch kinh doanh gian hàng hiệu quả',
    creditsAdded: 100,
    priceMinor: 129_000,
    currencyCode: 'VND',
    highlight: 'PHỔ BIẾN NHẤT',
  },
  {
    planCode: 'AI_PACK_300',
    name: 'Gói Tăng Trưởng',
    description: 'Tối ưu hóa doanh số toàn diện & đón đầu mùa vụ lễ hội cao điểm',
    creditsAdded: 300,
    priceMinor: 299_000,
    currencyCode: 'VND',
    highlight: 'TIẾT KIỆM NHẤT',
  },
];

const PACKAGE_FEATURES: Record<string, string[]> = {
  AI_PACK_30: [
    '+30 lượt hỏi AIPify vào tài khoản',
    'Chi phí chuẩn ~1.633 đ / lượt hỏi',
    'Lượt hỏi không giới hạn thời hạn sử dụng',
    'Đầy đủ tính năng phân tích & tư vấn của AIPify',
  ],
  AI_PACK_100: [
    '+100 lượt hỏi AIPify vào tài khoản',
    'Tiết kiệm ~20% chi phí (~1.290 đ / lượt)',
    'Lượt hỏi không giới hạn thời hạn sử dụng',
    'Đầy đủ tính năng phân tích & tư vấn của AIPify',
  ],
  AI_PACK_300: [
    '+300 lượt hỏi AIPify vào tài khoản',
    'Tiết kiệm ~40% chi phí (chỉ ~997 đ / lượt)',
    'Lượt hỏi không giới hạn thời hạn sử dụng',
    'Đầy đủ tính năng phân tích & tư vấn của AIPify',
  ],
};

function formatVnd(amountMinor: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

export function VendorAiPackageModal({
  isOpen,
  onClose,
  quotaDetails,
  isLoading = false,
}: VendorAiPackageModalProps) {
  const { showToast } = useToast();
  const purchaseMutation = usePurchaseVendorAiPack();
  const [purchasingPlanCode, setPurchasingPlanCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const packages = quotaDetails?.packages ?? DEFAULT_PACKAGES;
  const quota = quotaDetails?.quota;

  const handlePurchase = (planCode: PurchaseVendorAiPackDto['planCode']) => {
    setPurchasingPlanCode(planCode);
    purchaseMutation.mutate(
      { planCode },
      {
        onSuccess: (data) => {
          if (data.checkoutUrl) {
            showToast({
              type: 'info',
              title: 'Chuyển hướng PayOS',
              message: 'Đang chuyển hướng sang cổng thanh toán PayOS để quét mã VietQR...',
            });
            window.location.assign(data.checkoutUrl);
            return;
          }
          setPurchasingPlanCode(null);
          showToast({
            type: 'success',
            title: 'Thanh toán thành công',
            message: `Gian hàng đã được cộng +${String(data.purchase.creditsAdded)} lượt AIPify!`,
          });
          onClose();
        },
        onError: (error) => {
          setPurchasingPlanCode(null);
          showToast({
            type: 'error',
            title: 'Khởi tạo thanh toán thất bại',
            message:
              error.message || 'Có lỗi xảy ra khi tạo giao dịch thanh toán. Vui lòng thử lại.',
          });
        },
      },
    );
  };

  return (
    <Dialog
      title="Mua thêm lượt hỏi AI"
      closeLabel="Đóng modal mua gói AI"
      onClose={onClose}
      width="lg"
    >
      <div className="text-foreground space-y-6">
        {/* Current Quota Status Bar */}
        <div className="border-border/80 bg-muted/60 flex items-center justify-between rounded-xl border p-3.5 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="bg-primary/10 text-primary flex size-7 items-center justify-center rounded-lg">
              <Coins className="size-4" />
            </div>
            <span className="text-foreground font-semibold">Số lượt AI hiện có của gian hàng:</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Còn lại:</span>
            <span
              className={cn(
                'rounded-md px-2.5 py-0.5 font-bold',
                (quota?.remainingCredits ?? 0) <= 0
                  ? 'border-destructive/20 bg-destructive/10 text-destructive border'
                  : (quota?.remainingCredits ?? 0) <= 3
                    ? 'border-warning/20 bg-warning/10 text-warning border'
                    : 'border-primary/20 bg-primary/10 text-primary border',
              )}
            >
              {quota?.remainingCredits ?? 0} lượt
            </span>
          </div>
        </div>

        {/* 3 Packages Pricing Cards Grid */}
        <div className="grid grid-cols-1 gap-5 pt-1 sm:grid-cols-3">
          {packages.map((pkg) => {
            const isPopular = pkg.planCode === 'AI_PACK_100';
            const isThisPurchasing =
              purchaseMutation.isPending && purchasingPlanCode === pkg.planCode;
            const isAnyPurchasing = purchaseMutation.isPending;

            return (
              <div
                key={pkg.planCode}
                className={cn(
                  'relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-2xl border p-6 transition-all',
                  isPopular
                    ? 'border-primary bg-primary/[0.04] ring-primary/20 shadow-floating scale-[1.02] ring-2'
                    : 'border-border/80 bg-card hover:border-primary/40 hover:shadow-floating',
                )}
              >
                {/* Diagonal Corner Ribbon */}
                {pkg.highlight && (
                  <div className="pointer-events-none absolute right-0 top-0 z-10 size-36 overflow-hidden">
                    <div
                      className={cn(
                        'shadow-raised absolute -right-[44px] top-[32px] w-[175px] rotate-45 py-1 text-center text-[10px] font-bold uppercase tracking-wide text-white',
                        isPopular ? 'bg-primary' : 'bg-terracotta',
                      )}
                      style={{
                        background: isPopular
                          ? 'linear-gradient(135deg, #168a5b 0%, #006a43 100%)'
                          : 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)',
                        color: '#ffffff',
                        boxShadow: isPopular
                          ? '0 2px 6px rgba(0, 106, 67, 0.4)'
                          : '0 2px 6px rgba(194, 65, 12, 0.4)',
                      }}
                    >
                      {pkg.highlight}
                    </div>
                  </div>
                )}

                <div>
                  <h3 className="text-foreground text-lg font-bold">{pkg.name}</h3>
                  <p className="text-caption text-muted-foreground mt-1.5 line-clamp-2 min-h-[36px] leading-relaxed">
                    {pkg.description}
                  </p>

                  {/* Highlighted Credit Box */}
                  <div className="border-border/60 bg-muted/60 my-5 rounded-xl border p-4 text-center">
                    <span className="text-primary block text-4xl font-black tracking-tight">
                      +{pkg.creditsAdded}
                    </span>
                    <span className="text-muted-foreground mt-1 block text-xs font-semibold">
                      lượt hỏi AIPify
                    </span>
                  </div>

                  {/* Feature Checklist */}
                  <ul className="text-muted-foreground mb-6 space-y-2 text-xs">
                    {(
                      PACKAGE_FEATURES[pkg.planCode] ?? [
                        `+${String(pkg.creditsAdded)} lượt hỏi AIPify vào tài khoản`,
                        'Lượt hỏi không giới hạn thời hạn sử dụng',
                        'Đầy đủ tính năng phân tích & tư vấn của AIPify',
                      ]
                    ).map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="text-primary mt-0.5 size-3.5 shrink-0" />
                        <span className="leading-snug">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto">
                  {/* Price & Cost Per Turn */}
                  <div className="border-border/60 border-t pt-4">
                    <div className="text-foreground text-2xl font-black">
                      {formatVnd(pkg.priceMinor)}
                    </div>
                    <div className="text-muted-foreground mt-0.5 text-[11px]">
                      ~ {Math.round(pkg.priceMinor / pkg.creditsAdded).toLocaleString('vi-VN')} ₫ /
                      lượt
                    </div>
                  </div>

                  {/* Action CTA Button */}
                  <Button
                    variant={isPopular ? 'primary' : 'outline'}
                    size="lg"
                    className="shadow-xs mt-4 w-full cursor-pointer font-bold"
                    disabled={isAnyPurchasing || isLoading}
                    onClick={() => {
                      handlePurchase(pkg.planCode);
                    }}
                  >
                    {isThisPurchasing ? (
                      <>
                        <Spinner className="mr-1.5 size-4" />
                        Đang xử lý...
                      </>
                    ) : (
                      'Thanh toán ngay'
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
