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
    <div className="backdrop-blur-xs fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="border-border rounded-overlay shadow-overlay w-full max-w-lg border bg-white p-6 sm:p-7">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-heading font-bold">{t('banks.modalAddBankTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-surface hover:bg-muted p-1"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
              {t('banks.bankLabel')}
            </label>
            <select
              required
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
              }}
              className="rounded-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border bg-white px-3.5 py-2 outline-none transition-colors focus:ring-1"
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
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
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
              className="rounded-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border px-3.5 py-2 outline-none transition-colors focus:ring-1"
            />
          </div>

          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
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
              className="rounded-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border px-3.5 py-2 outline-none transition-colors focus:ring-1"
            />
            <p className="text-label text-terracotta mt-1 font-normal">
              {t('banks.accountHolderNote')}
            </p>
          </div>

          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
              {t('banks.branchLabel')}
            </label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => {
                setBranchName(e.target.value);
              }}
              placeholder={t('banks.branchPlaceholder')}
              className="rounded-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border px-3.5 py-2 outline-none transition-colors focus:ring-1"
            />
          </div>

          <div className="border-border flex items-center justify-end gap-3 border-t pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-control border-border-strong text-body text-foreground-secondary hover:bg-muted border px-6 py-2 font-medium"
            >
              {t('banks.back')}
            </button>
            <button
              type="submit"
              disabled={addBankMutation.isPending}
              className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover px-6 py-2 font-medium transition-colors disabled:opacity-50"
            >
              {addBankMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
