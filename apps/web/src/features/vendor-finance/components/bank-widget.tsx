import { Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { VendorBankAccount } from '@/features/vendor-finance/types';
import { Card, DataList, Skeleton } from '@/shared/ui';

export interface BankWidgetProps {
  account: VendorBankAccount | undefined;
  isLoading: boolean;
}

/** Only the tail stays visible; the rest of an account number is not needed here. */
function maskAccountNumber(value: string): string {
  const tail = value.slice(-4);
  return `•••• ${tail}`;
}

/**
 * `Bank-Widget` of Figma `200:14226`, read-only.
 *
 * The account is the one collected during onboarding (`bankCode` and friends
 * on `vendor_applications`). Editing it is deliberately absent: a change of
 * payout account has to go back through verification, which is a later wave
 * (plan/08 §4.2).
 */
export function BankWidget({ account, isLoading }: BankWidgetProps) {
  const { t } = useTranslation('vendorFinance');

  const hasAccount = account !== undefined && account.accountNumber !== null;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="bg-primary-light text-primary rounded-inner flex size-9 items-center justify-center">
          <Landmark className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-heading text-foreground">{t('bank.title')}</h2>
          <p className="text-muted-foreground text-label">{t('bank.subtitle')}</p>
        </div>
      </div>

      {isLoading && account === undefined ? (
        <Skeleton className="h-24 w-full" />
      ) : hasAccount ? (
        <DataList
          fallback={t('bank.unknownValue')}
          entries={[
            {
              id: 'bankName',
              label: t('bank.fields.bankName'),
              value: account.bankName ?? account.bankCode,
            },
            {
              id: 'accountNumber',
              label: t('bank.fields.accountNumber'),
              value: maskAccountNumber(account.accountNumber ?? ''),
            },
            {
              id: 'accountHolder',
              label: t('bank.fields.accountHolder'),
              value: account.accountHolder,
            },
          ]}
        />
      ) : (
        <p className="text-muted-foreground text-body">{t('bank.empty')}</p>
      )}

      <p className="text-muted-foreground text-label">{t('bank.readOnly')}</p>
    </Card>
  );
}
