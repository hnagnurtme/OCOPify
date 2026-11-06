import { Check, Copy, QrCode, Sparkles, Zap } from 'lucide-react';
import { useState } from 'react';

import { usePurchaseVendorAiPack } from '@/features/ai-assistant/api/use-ai-assistant';
import type {
  PurchaseVendorAiPackDto,
  VendorAiPackageItem,
  VendorAiQuotaDetails,
} from '@/features/ai-assistant/types';
import { cn } from '@/lib/utils';
import { Badge, Button, Dialog, useToast } from '@/shared/ui';

export interface VendorAiPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotaDetails?: VendorAiQuotaDetails | undefined;
  isLoading?: boolean | undefined;
}

const DEFAULT_PACKAGES: VendorAiPackageItem[] = [
  {
    planCode: 'AI_PACK_30',
    name: 'Gói Khởi Động',
    description: 'Phù hợp trải nghiệm tư vấn & phân tích',
    creditsAdded: 30,
    priceMinor: 49_000,
    currencyCode: 'VND',
  },
  {
    planCode: 'AI_PACK_100',
    name: 'Gói Tiêu Chuẩn',
    description: 'Dành cho gian hàng kinh doanh thường xuyên',
    creditsAdded: 100,
    priceMinor: 129_000,
    currencyCode: 'VND',
    highlight: 'Phổ biến nhất • Tiết kiệm 20%',
  },
  {
    planCode: 'AI_PACK_300',
    name: 'Gói Tăng Trưởng',
    description: 'Tối ưu chi phí cho phân tích chuyên sâu',
    creditsAdded: 300,
    priceMinor: 299_000,
    currencyCode: 'VND',
    highlight: 'Tiết kiệm 40%',
  },
];

const DEFAULT_PAYMENT = {
  bankName: 'MBBank (Ngân hàng Quân Đội)',
  bankCode: 'MB',
  accountNumber: '090123456789',
  accountHolder: 'CONG TY CO PHAN OCOPIFY VIET NAM',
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

  const [selectedPlanCode, setSelectedPlanCode] =
    useState<PurchaseVendorAiPackDto['planCode']>('AI_PACK_100');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!isOpen) return null;

  const packages = quotaDetails?.packages ?? DEFAULT_PACKAGES;
  const bankAccount = quotaDetails?.bankAccount ?? DEFAULT_PAYMENT;
  const quota = quotaDetails?.quota;
  const recentPurchases = quotaDetails?.recentPurchases ?? [];

  const firstPackage = packages[0] ?? DEFAULT_PACKAGES[0];
  const selectedPlan =
    packages.find((p) => p.planCode === selectedPlanCode) ?? packages[1] ?? firstPackage;

  const transferMemo = `OCOP AI ${selectedPlan.planCode}`;

  const handleCopy = async (text: string, fieldName: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      showToast({
        type: 'info',
        message: `Đã sao chép ${fieldName} vào bộ nhớ tạm.`,
      });
      setTimeout(() => {
        setCopiedField(null);
      }, 2000);
    } catch {
      showToast({
        type: 'error',
        message: 'Không thể sao chép. Vui lòng thử lại.',
      });
    }
  };

  const handleConfirmPurchase = () => {
    purchaseMutation.mutate(
      { planCode: selectedPlan.planCode },
      {
        onSuccess: (data) => {
          showToast({
            type: 'success',
            title: 'Kích hoạt thành công',
            message: `Gian hàng đã được cộng +${String(data.purchase.creditsAdded)} lượt AI Strategist!`,
          });
          onClose();
        },
        onError: (error) => {
          showToast({
            type: 'error',
            title: 'Kích hoạt thất bại',
            message: error.message || 'Có lỗi xảy ra khi xử lý giao dịch. Vui lòng thử lại.',
          });
        },
      },
    );
  };

  return (
    <Dialog
      title="Nâng cấp gói AI Strategist"
      closeLabel="Đóng modal gói AI"
      onClose={onClose}
      width="lg"
      footer={
        <div className="flex w-full flex-col-reverse items-center justify-between gap-3 sm:flex-row">
          <p className="text-muted-foreground text-caption">
            * Hệ thống tự động kích hoạt lượt dùng ngay sau khi xác nhận thanh toán.
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={purchaseMutation.isPending}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleConfirmPurchase}
              disabled={purchaseMutation.isPending || isLoading}
            >
              {purchaseMutation.isPending ? (
                <>Đang kích hoạt gói...</>
              ) : (
                <>
                  <Zap className="mr-1.5 size-4" />
                  Xác nhận đã thanh toán & Kích hoạt gói
                </>
              )}
            </Button>
          </div>
        </div>
      }
    >
      <div className="text-foreground space-y-6">
        {/* Current Quota Status Banner */}
        <div className="border-primary/20 bg-primary/5 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="text-primary size-4" />
              <span className="text-primary text-xs font-bold uppercase tracking-wider">
                Tài khoản AI Gian hàng
              </span>
            </div>
            <p className="text-muted-foreground mt-1 text-xs">
              Mỗi lượt tương tác thành công sẽ trừ 1 lượt. Không giới hạn thời hạn sử dụng lượt.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="border-border/80 shadow-xs rounded-lg border bg-white px-3 py-1.5 text-center">
              <span className="text-muted-foreground block text-[11px]">Lượt còn lại</span>
              <span
                className={cn(
                  'text-sm font-bold',
                  (quota?.remainingCredits ?? 0) <= 0
                    ? 'text-destructive'
                    : (quota?.remainingCredits ?? 0) <= 3
                      ? 'text-warning'
                      : 'text-primary',
                )}
              >
                {quota?.remainingCredits ?? 0} lượt
              </span>
            </div>
            <div className="border-border/80 shadow-xs rounded-lg border bg-white px-3 py-1.5 text-center">
              <span className="text-muted-foreground block text-[11px]">Đã sử dụng</span>
              <span className="text-foreground text-sm font-semibold">
                {quota?.usedCredits ?? 0} lượt
              </span>
            </div>
          </div>
        </div>

        {/* Plan Cards Grid */}
        <div>
          <h4 className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
            1. Chọn gói lượt AI phù hợp
          </h4>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {packages.map((pkg) => {
              const isSelected = selectedPlanCode === pkg.planCode;
              return (
                <button
                  key={pkg.planCode}
                  type="button"
                  onClick={() => {
                    setSelectedPlanCode(pkg.planCode);
                  }}
                  className={cn(
                    'relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all',
                    isSelected
                      ? 'border-primary bg-primary/5 ring-primary/20 shadow-sm ring-2'
                      : 'border-border/80 hover:border-primary/40 bg-white hover:bg-slate-50/50',
                  )}
                >
                  {pkg.highlight && (
                    <div className="absolute -top-2.5 right-3">
                      <Badge tone="primary" className="text-[10px] font-semibold">
                        {pkg.highlight}
                      </Badge>
                    </div>
                  )}

                  <div>
                    <h5 className="text-foreground text-sm font-bold">{pkg.name}</h5>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-primary text-2xl font-extrabold">
                        +{pkg.creditsAdded}
                      </span>
                      <span className="text-muted-foreground text-xs font-medium">lượt hỏi AI</span>
                    </div>
                  </div>

                  <div className="border-border/60 mt-4 border-t pt-3">
                    <span className="text-foreground text-base font-bold">
                      {formatVnd(pkg.priceMinor)}
                    </span>
                    <span className="text-muted-foreground block text-[11px]">
                      ~ {Math.round(pkg.priceMinor / pkg.creditsAdded).toLocaleString('vi-VN')}{' '}
                      ₫/lượt
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* VietQR Transfer Details */}
        <div className="border-border/80 rounded-xl border bg-slate-50/60 p-4">
          <div className="flex items-center gap-2">
            <QrCode className="text-primary size-4" />
            <h4 className="text-foreground text-xs font-bold uppercase tracking-wider">
              2. Thông tin chuyển khoản VietQR 24/7
            </h4>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2.5 text-xs">
              <div>
                <span className="text-muted-foreground">Ngân hàng thụ hưởng:</span>
                <p className="text-foreground font-semibold">{bankAccount.bankName}</p>
              </div>

              <div>
                <span className="text-muted-foreground">Chủ tài khoản:</span>
                <p className="text-foreground font-semibold">{bankAccount.accountHolder}</p>
              </div>

              <div>
                <span className="text-muted-foreground">Số tài khoản:</span>
                <div className="mt-0.5 flex items-center gap-2">
                  <code className="text-foreground border-border rounded border bg-white px-2 py-1 font-mono text-xs font-bold">
                    {bankAccount.accountNumber}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(bankAccount.accountNumber, 'Số tài khoản');
                    }}
                    className="text-primary inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                  >
                    {copiedField === 'Số tài khoản' ? (
                      <>
                        <Check className="size-3 text-emerald-600" />
                        Đã sao chép
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        Sao chép
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <span className="text-muted-foreground">Số tiền thanh toán:</span>
                <p className="text-primary text-base font-extrabold">
                  {formatVnd(selectedPlan.priceMinor)}
                </p>
              </div>

              <div>
                <span className="text-muted-foreground">Nội dung chuyển khoản (Memo):</span>
                <div className="mt-0.5 flex items-center gap-2">
                  <code className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-xs font-bold text-emerald-800">
                    {transferMemo}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopy(transferMemo, 'Nội dung chuyển khoản');
                    }}
                    className="text-primary inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                  >
                    {copiedField === 'Nội dung chuyển khoản' ? (
                      <>
                        <Check className="size-3 text-emerald-600" />
                        Đã sao chép
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        Sao chép
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Helper Notes */}
            <div className="border-border/80 text-muted-foreground flex flex-col justify-between rounded-lg border bg-white p-3 text-xs leading-relaxed">
              <div className="space-y-1.5">
                <p className="text-foreground font-semibold">💡 Lưu ý quan trọng:</p>
                <ul className="list-inside list-disc space-y-1 text-[11px]">
                  <li>
                    Chi phí mua gói AI là khoản phí dịch vụ phần mềm độc lập,{' '}
                    <strong>không trừ vào doanh thu bán hàng</strong> và không ảnh hưởng đến thuế
                    hay hoa hồng đơn hàng.
                  </li>
                  <li>
                    Vui lòng điền chính xác <strong>Nội dung chuyển khoản</strong> để giao dịch được
                    đối soát tự động 24/7.
                  </li>
                  <li>Lượt hỏi không có thời hạn sử dụng, được bảo lưu vĩnh viễn cho gian hàng.</li>
                </ul>
              </div>

              <div className="text-muted-foreground mt-3 rounded-md bg-slate-50 p-2 text-center text-[11px]">
                Đang chọn: <strong>{selectedPlan.name}</strong> (+{selectedPlan.creditsAdded} lượt)
              </div>
            </div>
          </div>
        </div>

        {/* Recent Purchases History */}
        {recentPurchases.length > 0 && (
          <div>
            <h4 className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
              Lịch sử nạp lượt gần đây
            </h4>
            <div className="divide-border/60 border-border/80 mt-2 divide-y rounded-lg border bg-white text-xs">
              {recentPurchases.slice(0, 3).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3">
                  <div>
                    <span className="text-foreground font-semibold">{item.planName}</span>
                    <span className="text-muted-foreground ml-2 text-[11px]">
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </span>
                    <p className="text-muted-foreground font-mono text-[11px]">
                      Mã: {item.transferReference}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-emerald-600">+{item.creditsAdded} lượt</span>
                    <span className="text-muted-foreground block text-[11px]">
                      {formatVnd(item.priceMinor)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
