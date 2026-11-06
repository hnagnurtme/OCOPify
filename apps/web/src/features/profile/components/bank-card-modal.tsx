import { ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAddPaymentCard } from '@/features/profile/api';
import { Button, IconButton, Input, useToast } from '@/shared/ui';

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
    <div className="bg-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="border-border/80 rounded-overlay bg-card shadow-overlay w-full max-w-lg border p-6 sm:p-7">
        {/* Header */}
        <div className="border-border/40 flex items-center justify-between border-b pb-4">
          <h2 className="text-foreground text-heading font-semibold">
            {t('banks.modalAddCardTitle')}
          </h2>
          <IconButton label={t('banks.back')} icon={<X className="size-5" />} onClick={onClose} />
        </div>

        {/* Security Banner matching Figma 491:35179 */}
        <div className="border-primary/20 bg-primary/5 text-primary rounded-surface text-label mt-4 flex items-start gap-2.5 border p-3">
          <ShieldCheck className="text-primary mt-0.5 size-5 shrink-0" />
          <p className="leading-relaxed">{t('banks.modalCardSecurityNote')}</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-2">
            <Input
              label={t('banks.cardDetails')}
              type="text"
              required
              value={cardNumber}
              onChange={(e) => {
                setCardNumber(e.target.value);
              }}
              placeholder={t('banks.cardNumberPlaceholder')}
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                aria-label={t('banks.expiryPlaceholder')}
                type="text"
                required
                value={expiryDate}
                onChange={(e) => {
                  setExpiryDate(e.target.value);
                }}
                placeholder={t('banks.expiryPlaceholder')}
              />
              <Input
                aria-label={t('banks.cvvPlaceholder')}
                type="password"
                required
                maxLength={4}
                value={cvv}
                onChange={(e) => {
                  setCvv(e.target.value);
                }}
                placeholder={t('banks.cvvPlaceholder')}
              />
            </div>
          </div>

          <Input
            label={t('banks.cardholderName')}
            type="text"
            required
            value={cardholderName}
            onChange={(e) => {
              setCardholderName(e.target.value.toUpperCase());
            }}
            placeholder={t('banks.cardholderPlaceholder')}
          />

          <Input
            label={t('banks.billingAddress')}
            type="text"
            value={billingAddress}
            onChange={(e) => {
              setBillingAddress(e.target.value);
            }}
            placeholder={t('banks.billingAddressPlaceholder')}
          />

          <div className="border-border/40 flex items-center justify-end gap-3 border-t pt-4">
            <Button variant="outline" onClick={onClose}>
              {t('banks.back')}
            </Button>
            <Button type="submit" isLoading={addCardMutation.isPending}>
              {t('banks.finish')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
