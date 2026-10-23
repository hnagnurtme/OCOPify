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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="border-border/80 w-full max-w-lg rounded-xl border bg-white p-6 shadow-xl sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-lg font-bold">{t('banks.modalAddCardTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:bg-muted/40 hover:text-foreground rounded-lg p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Security Banner matching Figma 491:35179 */}
        <div className="border-primary/20 bg-primary/5 text-primary mt-4 flex items-start gap-2.5 rounded-xl border p-3 text-xs">
          <ShieldCheck className="text-primary mt-0.5 h-5 w-5 shrink-0" />
          <p className="leading-relaxed">{t('banks.modalCardSecurityNote')}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-t-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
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
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 rounded-bl-lg border-x border-b bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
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
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 rounded-br-lg border-b border-r bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
              />
            </div>
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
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
              className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:ring-1"
            />
          </div>

          <div>
            <label className="text-foreground-secondary mb-1.5 block text-xs font-semibold">
              {t('banks.billingAddress')}
            </label>
            <input
              type="text"
              value={billingAddress}
              onChange={(e) => {
                setBillingAddress(e.target.value);
              }}
              placeholder={t('banks.billingAddressPlaceholder')}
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
              disabled={addCardMutation.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary-hover rounded-lg px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {addCardMutation.isPending ? '...' : t('banks.finish')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
