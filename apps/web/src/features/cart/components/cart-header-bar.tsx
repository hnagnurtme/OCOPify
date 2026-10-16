import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useClearSelectedItems, useToggleCartSelection } from '@/features/cart/api';
import { useToast } from '@/shared/ui';

interface CartHeaderBarProps {
  allSelected: boolean;
  totalDistinctItems: number;
  selectedItemCount: number;
}

export function CartHeaderBar({
  allSelected,
  totalDistinctItems,
  selectedItemCount,
}: CartHeaderBarProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const toggleSelectionMutation = useToggleCartSelection();
  const clearSelectedMutation = useClearSelectedItems();
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);

  const handleToggleAll = () => {
    toggleSelectionMutation.mutate({
      scope: 'ALL',
      isSelected: !allSelected,
    });
  };

  const handleClearSelected = () => {
    if (selectedItemCount === 0) return;
    setIsConfirmingClear(true);
  };

  const executeClear = () => {
    setIsConfirmingClear(false);
    clearSelectedMutation.mutate(undefined, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('header.clearedSuccess'),
        });
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || t('header.clearError'),
        });
      },
    });
  };

  return (
    <>
      <div className="shadow-xs flex items-center justify-between rounded-xl bg-white px-4 py-3">
        {/* Checkbox select all */}
        <label className="flex cursor-pointer select-none items-center gap-2.5">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={handleToggleAll}
            disabled={totalDistinctItems === 0 || toggleSelectionMutation.isPending}
            className="h-4 w-4 rounded border-gray-300 text-[#1E6915] focus:ring-[#1E6915]/30 focus:ring-offset-0 disabled:opacity-50"
          />
          <span className="text-sm font-semibold text-[#1E6915]">
            {t('header.selectAll')} ({selectedItemCount}/{totalDistinctItems})
          </span>
        </label>

        {/* Delete selected items button */}
        <button
          type="button"
          onClick={handleClearSelected}
          disabled={selectedItemCount === 0 || clearSelectedMutation.isPending}
          className="flex items-center gap-1.5 text-xs font-semibold text-[#66736B] transition-colors hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 hover:disabled:text-[#66736B]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{t('header.clearSelected')}</span>
        </button>
      </div>

      {/* Confirmation Modal */}
      {isConfirmingClear && (
        <div className="backdrop-blur-2xs fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-gray-900">{t('header.confirmClearTitle')}</h3>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">{t('header.confirmClear')}</p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsConfirmingClear(false);
                }}
                className="rounded-xl border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                {t('header.cancel')}
              </button>
              <button
                type="button"
                onClick={executeClear}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-700"
              >
                {t('header.confirmDelete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
