import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddBankAccount } from '@/features/profile/api';
import { useToast } from '@/shared/ui';

interface BankAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const POPULAR_BANKS = [
  { code: 'VCB', name: 'VIETCOMBANK (Ngân hàng Ngoại thương Việt Nam)' },
  { code: 'TCB', name: 'TECHCOMBANK (Ngân hàng Kỹ thương Việt Nam)' },
  { code: 'MBB', name: 'MB BANK (Ngân hàng Quân đội)' },
  { code: 'BIDV', name: 'BIDV (Ngân hàng Đầu tư và Phát triển Việt Nam)' },
  { code: 'CTG', name: 'VIETINBANK (Ngân hàng Công thương Việt Nam)' },
  { code: 'VBA', name: 'AGRIBANK (Ngân hàng Nông nghiệp & PTNT Việt Nam)' },
  { code: 'ACB', name: 'ACB (Ngân hàng Á Châu)' },
  { code: 'VPB', name: 'VPBANK (Ngân hàng Việt Nam Thịnh Vượng)' },
  { code: 'TPB', name: 'TPBANK (Ngân hàng Tiên Phong)' },
  { code: 'STB', name: 'SACOMBANK (Ngân hàng Sài Gòn Thương Tín)' },
  { code: 'HDB', name: 'HDBANK (Ngân hàng Phát triển TP.HCM)' },
  { code: 'VIB', name: 'VIB (Ngân hàng Quốc tế)' },
];

export function BankAccountModal({ isOpen, onClose }: BankAccountModalProps) {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const addBankMutation = useAddBankAccount();

  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [branchName, setBranchName] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!bankCode || !accountNumber.trim() || !accountHolderName.trim()) {
      showToast({ type: 'error', message: 'Vui lòng điền đầy đủ các mục bắt buộc' });
      return;
    }

    const selectedBank = POPULAR_BANKS.find((b) => b.code === bankCode);
    const bankName = selectedBank ? selectedBank.code : bankCode;

    addBankMutation.mutate(
      {
        bankCode,
        bankName,
        accountNumber: accountNumber.trim(),
        accountHolderName: accountHolderName.trim(),
        branchName: branchName.trim() || null,
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('banks.addBankSuccess') });
          onClose();
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || 'Lỗi khi thêm tài khoản ngân hàng' });
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="border-border/80 w-full max-w-lg rounded-xl border bg-white p-6 shadow-xl sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-lg font-bold">{t('banks.modalAddBankTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:bg-muted/40 hover:text-foreground rounded-lg p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('banks.bankLabel')}
            </label>
            <select
              required
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
              }}
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            >
              <option value="">{t('banks.selectBank')}</option>
              {POPULAR_BANKS.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('banks.accountNumberLabel')}
            </label>
            <input
              type="text"
              required
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
              }}
              placeholder={t('banks.accountNumberPlaceholder')}
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            />
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('banks.accountHolderLabel')}
            </label>
            <input
              type="text"
              required
              value={accountHolderName}
              onChange={(e) => {
                setAccountHolderName(e.target.value.toUpperCase());
              }}
              placeholder={t('banks.accountHolderPlaceholder')}
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            />
            <p className="mt-1 text-xs font-normal text-amber-600">
              {t('banks.accountHolderNote')}
            </p>
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('banks.branchLabel')}
            </label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => {
                setBranchName(e.target.value);
              }}
              placeholder={t('banks.branchPlaceholder')}
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            />
          </div>

          <div className="border-border/40 flex items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              className="border-border text-foreground-secondary hover:bg-muted/30 rounded-lg border px-6 py-2.5 text-sm font-medium transition-colors"
            >
              {t('banks.back')}
            </button>
            <button
              type="submit"
              disabled={addBankMutation.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary-hover rounded-lg px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {addBankMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
