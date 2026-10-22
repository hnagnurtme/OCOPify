import { useTranslation } from 'react-i18next';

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
    <div className="backdrop-blur-xs fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="border-border rounded-overlay shadow-overlay w-full max-w-md border bg-white p-6 sm:p-7">
        <h2 className="text-body text-foreground font-bold">{t('banks.modalDeleteBankTitle')}</h2>
        <p className="text-body text-muted-foreground mt-3 leading-relaxed">
          {t('banks.modalDeleteBankConfirm', { bank: title, last4 })}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-control border-border-strong text-body text-foreground-secondary hover:bg-muted border px-6 py-2 font-medium"
          >
            {t('banks.cancel')}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className="rounded-control bg-destructive text-body text-primary-foreground hover:bg-destructive-hover px-6 py-2 font-medium transition-colors disabled:opacity-50"
          >
            {isPending ? '...' : t('banks.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  );
}
