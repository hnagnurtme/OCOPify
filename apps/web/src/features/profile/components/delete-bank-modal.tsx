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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="border-border/80 w-full max-w-md rounded-xl border bg-white p-6 shadow-xl sm:p-7">
        <h2 className="text-foreground text-base font-bold">{t('banks.modalDeleteBankTitle')}</h2>
        <p className="text-foreground-secondary mt-3 text-sm leading-relaxed">
          {t('banks.modalDeleteBankConfirm', { bank: title, last4 })}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="border-border text-foreground-secondary hover:bg-muted/30 rounded-lg border px-6 py-2.5 text-sm font-medium transition-colors"
          >
            {t('banks.cancel')}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-lg px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
          >
            {isPending ? '...' : t('banks.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  );
}
