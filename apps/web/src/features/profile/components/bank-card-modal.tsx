import { ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddPaymentCard } from '@/features/profile/api';
import { useToast } from '@/shared/ui';

interface BankCardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BankCardModal({ isOpen, onClose }: BankCardModalProps) {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const addCardMutation = useAddPaymentCard();

  const [cardNumber, setCardNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [cvv, setCvv] = useState('');
  const [cardholderName, setCardholderName] = useState('');
  const [billingAddress, setBillingAddress] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!cardNumber.trim() || !expiryDate.trim() || !cardholderName.trim()) {
      showToast({ type: 'error', message: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
      return;
    }

    addCardMutation.mutate(
      {
        cardNumber,
        expiryDate,
        cardholderName,
        billingAddress: billingAddress.trim() || null,
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('banks.addCardSuccess') });
          onClose();
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || 'Lỗi khi thêm thẻ' });
        },
      },
    );
  };

  return (
    <div className="backdrop-blur-xs fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="border-border w-full max-w-lg rounded-2xl border bg-white p-6 shadow-2xl sm:p-7">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-lg font-bold">{t('banks.modalAddCardTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-lg p-1 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Security Banner matching Figma 491:35179 */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-[#F0FDF4] p-3 text-xs text-emerald-800">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p className="leading-relaxed">{t('banks.modalCardSecurityNote')}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('banks.cardDetails')}
            </label>
            <input
              type="text"
              required
              value={cardNumber}
              onChange={(e) => {
                setCardNumber(e.target.value);
              }}
              placeholder={t('banks.cardNumberPlaceholder')}
              className="w-full rounded-t-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
            <div className="grid grid-cols-2">
              <input
                type="text"
                required
                value={expiryDate}
                onChange={(e) => {
                  setExpiryDate(e.target.value);
                }}
                placeholder={t('banks.expiryPlaceholder')}
                className="rounded-bl-md border-x border-b border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
              <input
                type="password"
                required
                maxLength={4}
                value={cvv}
                onChange={(e) => {
                  setCvv(e.target.value);
                }}
                placeholder={t('banks.cvvPlaceholder')}
                className="rounded-br-md border-b border-r border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('banks.cardholderName')}
            </label>
            <input
              type="text"
              required
              value={cardholderName}
              onChange={(e) => {
                setCardholderName(e.target.value.toUpperCase());
              }}
              placeholder={t('banks.cardholderPlaceholder')}
              className="w-full rounded-md border border-gray-200 px-3.5 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-[#1E4D2B] focus:ring-1 focus:ring-[#1E4D2B]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-700">
              {t('banks.billingAddress')}
            </label>
            <input
              type="text"
              value={billingAddress}
              onChange={(e) => {
                setBillingAddress(e.target.value);
              }}
              placeholder={t('banks.billingAddressPlaceholder')}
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
              disabled={addCardMutation.isPending}
              className="rounded-md bg-[#1E4D2B] px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
            >
              {addCardMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
