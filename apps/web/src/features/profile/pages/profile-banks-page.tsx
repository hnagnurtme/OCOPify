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
        <div className="border-primary rounded-pill size-8 animate-spin border-2 border-t-transparent" />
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
          <h2 className="text-heading text-foreground font-bold">{t('banks.creditCardSection')}</h2>
          <button
            type="button"
            onClick={() => {
              setIsAddCardOpen(true);
            }}
            className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover inline-flex items-center gap-1.5 px-4 py-2 font-medium transition-colors"
          >
            <Plus className="size-4" />
            <span>{t('banks.addNewCard')}</span>
          </button>
        </div>
        <div className="border-border border-b" />

        {cards.length === 0 ? (
          <div className="text-body text-muted-foreground py-10 text-center">
            {t('banks.noCards')}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cards.map((card: UserPaymentCard) => (
              <div
                key={card.id}
                className="rounded-control border-border hover:border-border-strong flex items-start justify-between border bg-white p-4 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="rounded-pill bg-primary-subtle text-primary flex size-10 shrink-0 items-center justify-center">
                    <CreditCard className="size-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-body text-foreground font-bold">{card.cardBrand}</span>
                      <span className="text-label text-muted-foreground font-semibold">
                        {card.cardNumberMasked}
                      </span>
                    </div>
                    <p className="text-label text-muted-foreground mt-1">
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
                  className="text-body text-info hover:text-info p-1 font-medium transition-colors"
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
          <h2 className="text-heading text-foreground font-bold">
            {t('banks.bankAccountSection')}
          </h2>
          <button
            type="button"
            onClick={() => {
              setIsAddBankOpen(true);
            }}
            className="rounded-control bg-primary text-body text-primary-foreground hover:bg-primary-hover inline-flex items-center gap-1.5 px-4 py-2 font-medium transition-colors"
          >
            <Plus className="size-4" />
            <span>{t('banks.addNewBank')}</span>
          </button>
        </div>
        <div className="border-border border-b" />

        {bankAccounts.length === 0 ? (
          <div className="text-body text-muted-foreground py-10 text-center">
            {t('banks.noBanks')}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {bankAccounts.map((bank: UserBankAccount) => (
              <div
                key={bank.id}
                className="rounded-control border-border hover:border-border-strong flex items-center justify-between border bg-white p-4 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="rounded-pill border-destructive-border bg-destructive-light text-label text-destructive flex size-11 shrink-0 items-center justify-center border font-bold">
                    {bank.bankCode ? bank.bankCode.slice(0, 3) : 'NH'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-body text-foreground font-bold">
                        {bank.bankName || bank.bankCode}
                      </span>
                      {bank.isDefault && (
                        <span className="bg-primary text-caption text-primary-foreground rounded px-1.5 py-0.5 font-bold">
                          {t('banks.defaultBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-label text-muted-foreground mt-0.5">
                      {bank.accountHolderName}
                    </p>
                    <p className="text-label text-muted-foreground mt-0.5 font-mono">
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
                      className="border-border text-label text-foreground-secondary hover:bg-muted rounded border px-3 py-1 font-medium transition-colors"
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
                    className="text-body text-info hover:text-info font-medium transition-colors"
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
