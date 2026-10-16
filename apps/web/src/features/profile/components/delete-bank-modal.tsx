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
      <div className="border-border w-full max-w-md rounded-2xl border bg-white p-6 shadow-2xl sm:p-7">
        <h2 className="text-base font-bold text-gray-900">{t('banks.modalDeleteBankTitle')}</h2>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          {t('banks.modalDeleteBankConfirm', { bank: title, last4 })}
        </p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-gray-300 px-6 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {t('banks.cancel')}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={onConfirm}
            className="rounded-md bg-[#DC2626] px-6 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          >
            {isPending ? '...' : t('banks.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  );
}
