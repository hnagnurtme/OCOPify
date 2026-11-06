import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddBankAccount } from '@/features/profile/api';
import { Button, IconButton, Input, Select, useToast } from '@/shared/ui';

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
    <div className="bg-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="border-border/80 rounded-overlay bg-card shadow-overlay w-full max-w-lg border p-6 sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-heading font-semibold">
            {t('banks.modalAddBankTitle')}
          </h2>
          <IconButton label={t('banks.back')} icon={<X className="size-5" />} onClick={onClose} />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Select
            label={t('banks.bankLabel')}
            required
            value={bankCode}
            onChange={(e) => {
              setBankCode(e.target.value);
            }}
            placeholder={t('banks.selectBank')}
            options={POPULAR_BANKS.map((b) => ({ value: b.code, label: b.name }))}
          />

          <Input
            label={t('banks.accountNumberLabel')}
            type="text"
            required
            value={accountNumber}
            onChange={(e) => {
              setAccountNumber(e.target.value);
            }}
            placeholder={t('banks.accountNumberPlaceholder')}
          />

          <Input
            label={t('banks.accountHolderLabel')}
            type="text"
            required
            value={accountHolderName}
            onChange={(e) => {
              setAccountHolderName(e.target.value.toUpperCase());
            }}
            placeholder={t('banks.accountHolderPlaceholder')}
            hint={t('banks.accountHolderNote')}
          />

          <Input
            label={t('banks.branchLabel')}
            type="text"
            value={branchName}
            onChange={(e) => {
              setBranchName(e.target.value);
            }}
            placeholder={t('banks.branchPlaceholder')}
          />

          <div className="border-border/40 flex items-center justify-end gap-3 border-t pt-4">
            <Button variant="outline" onClick={onClose}>
              {t('banks.back')}
            </Button>
            <Button type="submit" isLoading={addBankMutation.isPending}>
              {t('banks.finish')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
