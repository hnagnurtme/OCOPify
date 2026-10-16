import { CreditCard, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useDeleteBankAccount,
  useDeletePaymentCard,
  useSetDefaultBankAccount,
  useUserBanks,
} from '@/features/profile/api';
import { BankAccountModal, BankCardModal, DeleteBankModal } from '@/features/profile/components';
import type { UserBankAccount, UserPaymentCard } from '@/features/profile/types';
import { useToast } from '@/shared/ui';

export function ProfileBanksPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const { data: banksData, isLoading } = useUserBanks();
  const setDefaultBankMutation = useSetDefaultBankAccount();
  const deleteBankMutation = useDeleteBankAccount();
  const deleteCardMutation = useDeletePaymentCard();

  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [isAddBankOpen, setIsAddBankOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{
    type: 'BANK' | 'CARD';
    id: string;
    title: string;
    last4: string;
  } | null>(null);

  const handleSetDefaultBank = (bank: UserBankAccount) => {
    setDefaultBankMutation.mutate(bank.id, {
      onSuccess: () => {
        showToast({ type: 'success', message: 'Đã thiết lập tài khoản mặc định' });
      },
      onError: (err) => {
        showToast({ type: 'error', message: err.message || 'Không thể đặt làm mặc định' });
      },
    });
  };

  const handleConfirmDelete = () => {
    if (!itemToDelete) return;

    if (itemToDelete.type === 'BANK') {
      deleteBankMutation.mutate(itemToDelete.id, {
        onSuccess: () => {
          showToast({ type: 'success', message: t('banks.deleteSuccess') });
          setItemToDelete(null);
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || 'Không thể xóa tài khoản' });
        },
      });
    } else {
      deleteCardMutation.mutate(itemToDelete.id, {
        onSuccess: () => {
          showToast({ type: 'success', message: t('banks.deleteSuccess') });
          setItemToDelete(null);
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || 'Không thể xóa thẻ' });
        },
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
      </div>
    );
  }

  const cards = banksData?.cards ?? [];
  const bankAccounts = banksData?.bankAccounts ?? [];

  return (
    <div className="space-y-10">
      {/* 1. Credit / Debit Cards Section */}
      <section>
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-lg font-bold text-gray-900">{t('banks.creditCardSection')}</h2>
          <button
            type="button"
            onClick={() => {
              setIsAddCardOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4D2B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" />
            <span>{t('banks.addNewCard')}</span>
          </button>
        </div>
        <div className="border-b border-gray-100" />

        {cards.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">{t('banks.noCards')}</div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cards.map((card: UserPaymentCard) => (
              <div
                key={card.id}
                className="flex items-start justify-between rounded-md border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-900">{card.cardBrand}</span>
                      <span className="text-xs font-semibold text-gray-500">
                        {card.cardNumberMasked}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      Hết hạn: {card.expiryDate} • {card.cardholderName}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setItemToDelete({
                      type: 'CARD',
                      id: card.id,
                      title: card.cardBrand,
                      last4: card.last4,
                    });
                  }}
                  className="p-1 text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                  title={t('banks.delete')}
                >
                  {t('banks.delete')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Bank Accounts Section */}
      <section>
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-lg font-bold text-gray-900">{t('banks.bankAccountSection')}</h2>
          <button
            type="button"
            onClick={() => {
              setIsAddBankOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4D2B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" />
            <span>{t('banks.addNewBank')}</span>
          </button>
        </div>
        <div className="border-b border-gray-100" />

        {bankAccounts.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">{t('banks.noBanks')}</div>
        ) : (
          <div className="mt-4 space-y-3">
            {bankAccounts.map((bank: UserBankAccount) => (
              <div
                key={bank.id}
                className="flex items-center justify-between rounded-md border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-red-100 bg-red-50 text-xs font-bold text-red-600">
                    {bank.bankCode ? bank.bankCode.slice(0, 3) : 'NH'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-900">
                        {bank.bankName || bank.bankCode}
                      </span>
                      {bank.isDefault && (
                        <span className="rounded bg-[#1E4D2B] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {t('banks.defaultBadge')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">{bank.accountHolderName}</p>
                    <p className="mt-0.5 font-mono text-xs text-gray-500">
                      {bank.accountNumberMasked}
                      {bank.branchName ? ` • ${bank.branchName}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {!bank.isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSetDefaultBank(bank);
                      }}
                      disabled={setDefaultBankMutation.isPending}
                      className="rounded border border-gray-200 px-3 py-1 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50"
                    >
                      {t('banks.setDefault')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setItemToDelete({
                        type: 'BANK',
                        id: bank.id,
                        title: bank.bankName || bank.bankCode,
                        last4: bank.last4,
                      });
                    }}
                    className="text-sm font-medium text-blue-600 transition-colors hover:text-blue-800"
                  >
                    {t('banks.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modals */}
      <BankCardModal
        isOpen={isAddCardOpen}
        onClose={() => {
          setIsAddCardOpen(false);
        }}
      />
      <BankAccountModal
        isOpen={isAddBankOpen}
        onClose={() => {
          setIsAddBankOpen(false);
        }}
      />
      <DeleteBankModal
        isOpen={Boolean(itemToDelete)}
        onClose={() => {
          setItemToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        title={itemToDelete?.title ?? ''}
        last4={itemToDelete?.last4 ?? ''}
        isPending={deleteBankMutation.isPending || deleteCardMutation.isPending}
      />
    </div>
  );
}
