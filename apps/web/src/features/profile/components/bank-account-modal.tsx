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
      <div className="border-border w-full max-w-lg rounded-2xl border bg-white p-6 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-lg font-bold">{t('banks.modalAddBankTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-lg p-1 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('banks.bankLabel')}
            </label>
            <select
              required
              value={bankCode}
              onChange={(e) => {
                setBankCode(e.target.value);
              }}
              className="w-full rounded-md border border-gray-200 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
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
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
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
              className="w-full rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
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
              className="w-full rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
            <p className="mt-1 text-xs font-normal text-orange-600">
              {t('banks.accountHolderNote')}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('banks.branchLabel')}
            </label>
            <input
              type="text"
              value={branchName}
              onChange={(e) => {
                setBranchName(e.target.value);
              }}
              placeholder={t('banks.branchPlaceholder')}
              className="w-full rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-gray-300 px-6 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              {t('banks.back')}
            </button>
            <button
              type="submit"
              disabled={addBankMutation.isPending}
              className="rounded-md bg-[#1E4D2B] px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
            >
              {addBankMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
