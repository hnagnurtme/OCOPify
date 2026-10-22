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
      <div className="border-border rounded-overlay shadow-overlay w-full max-w-lg border bg-white p-6 sm:p-7">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-heading font-bold">{t('banks.modalAddCardTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground rounded-surface hover:bg-muted p-1"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Security Banner matching Figma 491:35179 */}
        <div className="rounded-overlay border-primary-light bg-primary-subtle text-label text-primary mt-4 flex items-start gap-2.5 border p-3">
          <ShieldCheck className="text-primary mt-0.5 size-5 shrink-0" />
          <p className="leading-relaxed">{t('banks.modalCardSecurityNote')}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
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
              className="rounded-t-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border px-3.5 py-2 outline-none transition-colors focus:ring-1"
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
                className="rounded-bl-control border-border text-body text-foreground focus:border-primary focus:ring-ring border-x border-b px-3.5 py-2 outline-none transition-colors focus:ring-1"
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
                className="rounded-br-control border-border text-body text-foreground focus:border-primary focus:ring-ring border-b border-r px-3.5 py-2 outline-none transition-colors focus:ring-1"
              />
            </div>
          </div>

          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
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
              className="rounded-control border-border text-body text-foreground focus:border-primary focus:ring-ring w-full border px-3.5 py-2 outline-none transition-colors focus:ring-1"
            />
          </div>

          <div>
            <label className="text-label text-foreground-secondary mb-1.5 block font-semibold">
              {t('banks.billingAddress')}
            </label>
            <input
              type="text"
              value={billingAddress}
              onChange={(e) => {
                setBillingAddress(e.target.value);
              }}
              placeholder={t('banks.billingAddressPlaceholder')}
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
              disabled={addCardMutation.isPending}
              className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover px-6 py-2 font-medium transition-colors disabled:opacity-50"
            >
              {addCardMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
