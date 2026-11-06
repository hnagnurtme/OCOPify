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
import { Button, useToast } from '@/shared/ui';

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
          <h2 className="text-foreground text-heading font-semibold">
            {t('banks.creditCardSection')}
          </h2>
          <Button
            onClick={() => {
              setIsAddCardOpen(true);
            }}
          >
            <Plus className="size-4" />
            <span>{t('banks.addNewCard')}</span>
          </Button>
        </div>
        <div className="border-border/40 border-b" />

        {cards.length === 0 ? (
          <div className="text-muted-foreground text-body py-10 text-center">
            {t('banks.noCards')}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cards.map((card: UserPaymentCard) => (
              <div
                key={card.id}
                className="border-border/80 shadow-2xs hover:border-border-strong hover:shadow-xs rounded-surface bg-card flex items-start justify-between border p-4 transition-all"
              >
                <div className="flex items-start gap-3">
                  <div className="bg-primary-light text-primary rounded-pill flex size-10 shrink-0 items-center justify-center">
                    <CreditCard className="size-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-foreground text-body font-semibold">
                        {card.cardBrand}
                      </span>
                      <span className="text-muted-foreground text-label font-semibold">
                        {card.cardNumberMasked}
                      </span>
                    </div>
                    <p className="text-muted-foreground text-label mt-1">
                      Hết hạn: {card.expiryDate} • {card.cardholderName}
                    </p>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setItemToDelete({
                      type: 'CARD',
                      id: card.id,
                      title: card.cardBrand,
                      last4: card.last4,
                    });
                  }}
                  title={t('banks.delete')}
                >
                  {t('banks.delete')}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Bank Accounts Section */}
      <section>
        <div className="flex items-center justify-between pb-3">
          <h2 className="text-foreground text-heading font-semibold">
            {t('banks.bankAccountSection')}
          </h2>
          <Button
            onClick={() => {
              setIsAddBankOpen(true);
            }}
          >
            <Plus className="size-4" />
            <span>{t('banks.addNewBank')}</span>
          </Button>
        </div>
        <div className="border-border/40 border-b" />

        {bankAccounts.length === 0 ? (
          <div className="text-muted-foreground text-body py-10 text-center">
            {t('banks.noBanks')}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {bankAccounts.map((bank: UserBankAccount) => (
              <div
                key={bank.id}
                className="border-border/80 shadow-2xs hover:border-border-strong hover:shadow-xs rounded-surface bg-card flex items-center justify-between border p-4 transition-all"
              >
                <div className="flex items-center gap-4">
                  <div className="border-destructive/20 bg-destructive/10 text-destructive rounded-pill text-label flex size-11 shrink-0 items-center justify-center border font-semibold">
                    {bank.bankCode ? bank.bankCode.slice(0, 3) : 'NH'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-foreground text-body font-semibold">
                        {bank.bankName || bank.bankCode}
                      </span>
                      {bank.isDefault && (
                        <span
                          className="bg-primary text-caption text-primary-foreground rounded px-1.5 py-0.5 font-semibold"
                          style={{ backgroundColor: '#1E4D2B' }}
                        >
                          {t('banks.defaultBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground text-label mt-0.5">
                      {bank.accountHolderName}
                    </p>
                    <p className="text-muted-foreground text-label mt-0.5 font-mono">
                      {bank.accountNumberMasked}
                      {bank.branchName ? ` • ${bank.branchName}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {!bank.isDefault && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        handleSetDefaultBank(bank);
                      }}
                      disabled={setDefaultBankMutation.isPending}
                    >
                      {t('banks.setDefault')}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setItemToDelete({
                        type: 'BANK',
                        id: bank.id,
                        title: bank.bankName || bank.bankCode,
                        last4: bank.last4,
                      });
                    }}
                  >
                    {t('banks.delete')}
                  </Button>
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
