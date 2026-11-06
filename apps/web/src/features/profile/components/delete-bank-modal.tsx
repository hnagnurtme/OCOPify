import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui';

interface DeleteBankModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  last4: string;
  isPending?: boolean;
}

export function DeleteBankModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  last4,
  isPending = false,
}: DeleteBankModalProps) {
  const { t } = useTranslation('profile');

  if (!isOpen) return null;

  return (
    <div className="bg-overlay fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="border-border/80 rounded-overlay bg-card shadow-overlay w-full max-w-md border p-6 sm:p-7">
        <h2 className="text-foreground text-body font-semibold">
          {t('banks.modalDeleteBankTitle')}
        </h2>
        <p className="text-foreground-secondary text-body mt-3 leading-relaxed">
          {t('banks.modalDeleteBankConfirm', { bank: title, last4 })}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            {t('banks.cancel')}
          </Button>
          <Button variant="destructive" isLoading={isPending} onClick={onConfirm}>
            {t('banks.confirmDelete')}
          </Button>
        </div>
      </div>
    </div>
  );
}
