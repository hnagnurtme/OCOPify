import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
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
      <div className="shadow-xs rounded-overlay flex items-center justify-between bg-white px-4 py-3">
        {/* Checkbox select all */}
        <label className="flex cursor-pointer select-none items-center gap-2.5">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={handleToggleAll}
            disabled={totalDistinctItems === 0 || toggleSelectionMutation.isPending}
            className="border-border-strong text-primary focus:ring-primary/30 size-4 rounded focus:ring-offset-0 disabled:opacity-50"
          />
          <span className="text-body text-primary font-semibold">
            {t('header.selectAll')} ({selectedItemCount}/{totalDistinctItems})
          </span>
        </label>

        {/* Delete selected items button */}
        <button
          type="button"
          onClick={handleClearSelected}
          disabled={selectedItemCount === 0 || clearSelectedMutation.isPending}
          className="text-label text-muted-foreground hover:text-destructive hover:disabled:text-muted-foreground flex items-center gap-1.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="size-3.5" />
          <span>{t('header.clearSelected')}</span>
        </button>
      </div>

      {/* Confirmation Modal */}
      {isConfirmingClear &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="backdrop-blur-2xs fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
            <div className="rounded-overlay border-border shadow-overlay w-full max-w-sm border bg-white p-6">
              <h3 className="text-body text-foreground font-bold">
                {t('header.confirmClearTitle')}
              </h3>
              <p className="text-label text-muted-foreground mt-2 leading-relaxed">
                {t('header.confirmClear')}
              </p>
              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsConfirmingClear(false);
                  }}
                  className="rounded-overlay border-border text-label text-muted-foreground hover:bg-background border px-4 py-2 font-semibold"
                >
                  {t('header.cancel')}
                </button>
                <button
                  type="button"
                  onClick={executeClear}
                  className="rounded-overlay bg-destructive text-label hover:bg-destructive-hover px-4 py-2 font-bold text-white transition-colors"
                >
                  {t('header.confirmDelete')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
