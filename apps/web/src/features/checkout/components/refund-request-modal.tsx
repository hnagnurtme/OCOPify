import { Building2, CreditCard, ImagePlus, X } from 'lucide-react';
import React, { useRef, useState, type ReactNode } from 'react';

import {
  useRequestRefund,
  type RefundDestinationType,
  type RefundReason,
} from '@/features/checkout/api/use-request-refund';
import { useSavedBankAccounts } from '@/features/checkout/api/use-saved-bank-accounts';
import {
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MIME_TYPES,
  useUploadRefundEvidence,
} from '@/features/checkout/api/use-upload-refund-evidence';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import {
  Alert,
  Button,
  CheckboxField,
  Dialog,
  FileInput,
  IconButton,
  Input,
  Select,
  Textarea,
  useToast,
} from '@/shared/ui';

export interface RefundRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  subOrderId: string;
  subOrderCode: string;
  vendorName: string;
  payableMinor: number;
  onSuccess?: () => void;
}

const COMMON_BANKS = [
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'MB', name: 'MB Bank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'CTG', name: 'VietinBank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
];

const REASON_OPTIONS = [
  { value: 'PERISHABLE_DAMAGED', label: 'Hàng tươi sống bị dập nát / hư hỏng do vận chuyển' },
  { value: 'QUALITY_DISPUTE', label: 'Hàng kém chất lượng / ôi thiu / sai mô tả OCOP' },
  { value: 'GOODS_RETURNED', label: 'Giao sai hoặc thiếu sản phẩm, muốn trả hàng về kho' },
];

const MAX_EVIDENCE = 5;
const NEW_ACCOUNT = 'NEW';

interface Evidence {
  url: string;
  name: string;
}

/** One selectable card: a radio with its label, the whole card being the target. */
function ChoiceCard({
  name,
  checked,
  onSelect,
  children,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        'rounded-surface flex cursor-pointer items-start gap-3 border p-3 transition-colors',
        checked
          ? 'border-primary bg-selected text-foreground'
          : 'border-border bg-card text-foreground-secondary hover:border-border-strong hover:bg-muted',
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="accent-primary mt-0.5 size-4 shrink-0"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-label text-foreground mb-2 font-bold">{children}</p>;
}

export const RefundRequestModal: React.FC<RefundRequestModalProps> = ({
  isOpen,
  onClose,
  subOrderId,
  subOrderCode,
  vendorName,
  payableMinor,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const requestRefundMutation = useRequestRefund();
  const uploadEvidence = useUploadRefundEvidence();
  const banks = useSavedBankAccounts();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [reason, setReason] = useState<RefundReason>('PERISHABLE_DAMAGED');
  const [isReturnRequired, setIsReturnRequired] = useState<boolean>(false);
  const [destinationType, setDestinationType] = useState<RefundDestinationType>('BANK_ACCOUNT');

  // The account the buyer already saved: the default one is picked until they choose otherwise.
  const savedAccounts = banks.data?.bankAccounts ?? [];
  const defaultAccount = savedAccounts.find((account) => account.isDefault) ?? savedAccounts[0];
  const [accountChoice, setAccountChoice] = useState<string | null>(null);
  const choice = accountChoice ?? defaultAccount?.id ?? NEW_ACCOUNT;
  const savedAccount = savedAccounts.find((account) => account.id === choice);

  const [bankCode, setBankCode] = useState<string>('VCB');
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [accountHolderName, setAccountHolderName] = useState<string>('');
  const [saveForFuture, setSaveForFuture] = useState<boolean>(true);
  const [description, setDescription] = useState<string>('');
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!isOpen) return null;

  const isBusy = requestRefundMutation.isPending || isUploading;

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const files = input.files ? Array.from(input.files) : [];
    input.value = '';
    if (files.length === 0) return;

    if (evidence.length + files.length > MAX_EVIDENCE) {
      showToast({ type: 'error', message: `Chỉ đính kèm tối đa ${String(MAX_EVIDENCE)} ảnh.` });
      return;
    }
    for (const file of files) {
      if (!(EVIDENCE_MIME_TYPES as readonly string[]).includes(file.type)) {
        showToast({ type: 'error', message: 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.' });
        return;
      }
      if (file.size > EVIDENCE_MAX_BYTES) {
        showToast({ type: 'error', message: `Ảnh "${file.name}" vượt quá 5MB.` });
        return;
      }
    }

    setIsUploading(true);
    try {
      const uploaded: Evidence[] = [];
      for (const file of files) {
        uploaded.push({ url: await uploadEvidence.mutateAsync(file), name: file.name });
      }
      setEvidence((previous) => [...previous, ...uploaded]);
    } catch {
      showToast({ type: 'error', message: 'Không tải được ảnh minh chứng, vui lòng thử lại.' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = () => {
    if (isBusy) return;
    const next: Record<string, string> = {};

    if (description.trim().length < 5) {
      next['description'] = 'Vui lòng mô tả chi tiết tình trạng sản phẩm (ít nhất 5 ký tự).';
    }

    const digits = accountNumber.replace(/\s+/g, '');
    if (destinationType === 'BANK_ACCOUNT') {
      if (!/^\d{6,30}$/.test(digits)) {
        next['accountNumber'] = 'Số tài khoản gồm 6–30 chữ số.';
      } else if (savedAccount !== undefined && !digits.endsWith(savedAccount.last4)) {
        next['accountNumber'] = `Số tài khoản phải kết thúc bằng ${savedAccount.last4}.`;
      }
      if (savedAccount === undefined && accountHolderName.trim().length < 2) {
        next['accountHolder'] = 'Vui lòng nhập tên chủ tài khoản.';
      }
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const bank = COMMON_BANKS.find((item) => item.code === bankCode);
    const bankAccount =
      savedAccount === undefined
        ? {
            bankCode,
            bankName: bank?.name ?? bankCode,
            accountNumber: digits,
            accountHolderName: accountHolderName.trim().toUpperCase(),
            // A number the buyer already saved is not saved twice.
            saveForFuture:
              saveForFuture &&
              !savedAccounts.some(
                (account) => account.bankCode === bankCode && digits.endsWith(account.last4),
              ),
          }
        : {
            bankCode: savedAccount.bankCode,
            bankName: savedAccount.bankName,
            accountNumber: digits,
            accountHolderName: savedAccount.accountHolderName.toUpperCase(),
            saveForFuture: false,
          };

    const payload = {
      subOrderId,
      reason,
      isReturnRequired,
      refundDestinationType: destinationType,
      description: description.trim(),
      ...(evidence.length > 0 ? { evidenceImages: evidence.map((item) => item.url) } : {}),
      ...(destinationType === 'BANK_ACCOUNT' ? { bankAccount } : {}),
    };

    requestRefundMutation.mutate(payload, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message:
            'Đã gửi yêu cầu Trả hàng / Hoàn tiền. Tiền hàng đã được TẠM GIỮ AN TOÀN để bảo vệ bạn!',
        });
        onSuccess?.();
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || 'Không thể gửi yêu cầu khiếu nại vào lúc này.',
        });
      },
    });
  };

  return (
    <Dialog
      title="Yêu cầu Trả hàng / Hoàn tiền"
      closeLabel="Đóng popup hoàn tiền"
      width="md"
      closeOnOverlayClick={false}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isBusy}>
            Hủy bỏ
          </Button>
          <Button
            type="button"
            variant="destructive"
            data-testid="submit-refund-btn"
            isLoading={requestRefundMutation.isPending}
            disabled={isUploading}
            onClick={handleSubmit}
          >
            Gửi yêu cầu
          </Button>
        </>
      }
    >
      <div data-testid="refund-request-modal-overlay" className="flex flex-col gap-5">
        <p className="text-caption text-muted-foreground -mt-2">
          Kiện hàng #{subOrderCode} • {vendorName} • Hoàn tối đa:{' '}
          <strong className="text-foreground font-semibold">{formatVnd(payableMinor)}</strong>
        </p>

        <Alert tone="info">
          <span className="font-bold">Đảm bảo an toàn thanh toán:</span> Số tiền thanh toán của kiện
          hàng này sẽ được tạm giữ an toàn trên hệ thống OCOPify cho đến khi khiếu nại được giải
          quyết.
        </Alert>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
          className="flex flex-col gap-5"
        >
          <Select
            label="Lý do khiếu nại"
            isRequired
            value={reason}
            options={REASON_OPTIONS}
            onChange={(event) => {
              setReason(event.target.value as RefundReason);
            }}
          />

          <fieldset>
            <legend className="sr-only">Hình thức xử lý hàng</legend>
            <SectionLabel>Hình thức xử lý hàng *</SectionLabel>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ChoiceCard
                name="returnRequired"
                checked={!isReturnRequired}
                onSelect={() => {
                  setIsReturnRequired(false);
                }}
              >
                <span className="text-label block font-semibold">Chỉ hoàn tiền</span>
                <span className="text-caption text-muted-foreground block">
                  Nông sản tươi sống, không gửi trả
                </span>
              </ChoiceCard>
              <ChoiceCard
                name="returnRequired"
                checked={isReturnRequired}
                onSelect={() => {
                  setIsReturnRequired(true);
                }}
              >
                <span className="text-label block font-semibold">Trả hàng và hoàn tiền</span>
                <span className="text-caption text-muted-foreground block">
                  Đồ khô, thủ công… gửi trả lại
                </span>
              </ChoiceCard>
            </div>
          </fieldset>

          <fieldset>
            <legend className="sr-only">Phương thức nhận hoàn tiền</legend>
            <SectionLabel>Phương thức nhận hoàn tiền *</SectionLabel>
            <div className="flex flex-col gap-2.5">
              <ChoiceCard
                name="destinationType"
                checked={destinationType === 'BANK_ACCOUNT'}
                onSelect={() => {
                  setDestinationType('BANK_ACCOUNT');
                }}
              >
                <span className="flex items-center gap-2">
                  <Building2 className="text-primary size-4" aria-hidden="true" />
                  <span className="text-label font-semibold">Chuyển khoản qua ngân hàng</span>
                </span>
              </ChoiceCard>
              <ChoiceCard
                name="destinationType"
                checked={destinationType === 'PLATFORM_VOUCHER'}
                onSelect={() => {
                  setDestinationType('PLATFORM_VOUCHER');
                }}
              >
                <span className="flex items-center gap-2">
                  <CreditCard className="text-warning size-4" aria-hidden="true" />
                  <span className="text-label font-semibold">Voucher Sàn OCOPify 100%</span>
                </span>
                <span className="text-caption text-muted-foreground block">
                  Nhận mã giảm giá ngay vào Kho Voucher sau khi khiếu nại được duyệt, không cần chờ
                  chuyển khoản ngân hàng
                </span>
              </ChoiceCard>
            </div>
          </fieldset>

          {destinationType === 'BANK_ACCOUNT' ? (
            <div className="rounded-surface border-border bg-muted flex flex-col gap-3 border p-4">
              <SectionLabel>Thông tin tài khoản nhận tiền</SectionLabel>

              {savedAccounts.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {savedAccounts.map((account) => (
                    <ChoiceCard
                      key={account.id}
                      name="savedAccount"
                      checked={choice === account.id}
                      onSelect={() => {
                        setAccountChoice(account.id);
                        setAccountNumber('');
                        setErrors({});
                      }}
                    >
                      <span className="text-label block font-semibold">
                        {account.bankName} · {account.accountNumberMasked}
                      </span>
                      <span className="text-caption text-muted-foreground block">
                        {account.accountHolderName}
                        {account.isDefault ? ' · Mặc định' : ''}
                      </span>
                    </ChoiceCard>
                  ))}
                  <ChoiceCard
                    name="savedAccount"
                    checked={choice === NEW_ACCOUNT}
                    onSelect={() => {
                      setAccountChoice(NEW_ACCOUNT);
                      setAccountNumber('');
                      setErrors({});
                    }}
                  >
                    <span className="text-label font-semibold">Dùng tài khoản khác</span>
                  </ChoiceCard>
                </div>
              ) : null}

              {savedAccount === undefined ? (
                <Select
                  label="Ngân hàng"
                  value={bankCode}
                  options={COMMON_BANKS.map((bank) => ({
                    value: bank.code,
                    label: `${bank.name} (${bank.code})`,
                  }))}
                  onChange={(event) => {
                    setBankCode(event.target.value);
                  }}
                />
              ) : null}

              <Input
                label="Số tài khoản"
                isRequired
                inputMode="numeric"
                value={accountNumber}
                error={errors['accountNumber']}
                hint={
                  savedAccount === undefined
                    ? undefined
                    : `Nhập lại đầy đủ số tài khoản (kết thúc bằng ${savedAccount.last4}) để xác nhận — hệ thống chỉ lưu dạng che.`
                }
                placeholder="VD: 1029384756"
                onChange={(event) => {
                  setAccountNumber(event.target.value);
                }}
              />

              {savedAccount === undefined ? (
                <>
                  <Input
                    label="Tên chủ tài khoản (in hoa không dấu)"
                    isRequired
                    value={accountHolderName}
                    error={errors['accountHolder']}
                    placeholder="VD: NGUYEN VAN A"
                    className="font-semibold uppercase"
                    onChange={(event) => {
                      setAccountHolderName(event.target.value.toUpperCase());
                    }}
                  />
                  <CheckboxField
                    id="refund-save-account"
                    label="Lưu tài khoản này cho lần sau"
                    checked={saveForFuture}
                    onChange={(event) => {
                      setSaveForFuture(event.target.checked);
                    }}
                  />
                </>
              ) : null}
            </div>
          ) : null}

          <Textarea
            label="Mô tả chi tiết tình trạng sản phẩm"
            isRequired
            rows={3}
            value={description}
            error={errors['description']}
            placeholder="VD: Quả bưởi bị dập nát nửa quả do va chạm khi vận chuyển, bao bì rách..."
            onChange={(event) => {
              setDescription(event.target.value);
            }}
          />

          <div>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <p className="text-label text-foreground font-bold">Ảnh minh chứng</p>
              <span className="text-caption text-muted-foreground">
                {evidence.length}/{MAX_EVIDENCE} ảnh
              </span>
            </div>
            <p className="text-caption text-muted-foreground mb-2">
              Chụp rõ sản phẩm, bao bì và tem nhãn để việc xét duyệt nhanh hơn. JPEG, PNG hoặc WebP,
              tối đa 5MB mỗi ảnh.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {evidence.map((item, index) => (
                <div
                  key={item.url}
                  className="rounded-inner border-border relative size-20 overflow-hidden border"
                >
                  <img src={item.url} alt={item.name} className="size-full object-cover" />
                  <IconButton
                    size="sm"
                    label={`Xóa ảnh ${item.name}`}
                    className="absolute right-0.5 top-0.5"
                    icon={<X className="size-3.5" aria-hidden="true" />}
                    onClick={() => {
                      setEvidence((previous) => previous.filter((_, i) => i !== index));
                    }}
                  />
                </div>
              ))}
              {evidence.length < MAX_EVIDENCE ? (
                <Button
                  type="button"
                  variant="outline"
                  className="size-20 flex-col gap-1"
                  data-testid="upload-refund-evidence-trigger"
                  isLoading={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-5" aria-hidden="true" />
                  <span className="text-caption">Thêm ảnh</span>
                </Button>
              ) : null}
            </div>
            <FileInput
              ref={fileInputRef}
              accept={EVIDENCE_MIME_TYPES.join(',')}
              multiple
              data-testid="refund-evidence-file-input"
              aria-label="Chọn ảnh minh chứng"
              onChange={(event) => {
                void handleFiles(event);
              }}
            />
          </div>
        </form>
      </div>
    </Dialog>
  );
};
