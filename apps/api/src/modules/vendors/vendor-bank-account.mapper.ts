import type { z } from 'zod';

import type { BankAccountRow, BankRow } from './vendor-bank-account.repository.js';
import type {
  BankAccountViewSchema,
  PendingChangeViewSchema,
} from './vendor-bank-account.response.js';
import { maskAccountNumber } from './vendor-bank-account.rules.js';

export type BankAccountView = z.infer<typeof BankAccountViewSchema>;
export type PendingChangeView = z.infer<typeof PendingChangeViewSchema>;

export function toBankAccountView(row: BankAccountRow, bank: BankRow | null): BankAccountView {
  return {
    bankCode: row.bankCode,
    bankName: row.bankName,
    bankShortName: bank?.shortName ?? row.bankName,
    accountNumberMasked: maskAccountNumber(row.accountNumber),
    accountHolder: row.accountHolder,
    activatedAt: (row.activatedAt ?? row.createdAt).toISOString(),
  };
}

export function toPendingChangeView(
  row: BankAccountRow,
  bank: BankRow | null,
  live: { otpExpiresAt: Date | null; resendAvailableAt: Date | null },
  deliveryHint: string,
): PendingChangeView {
  return {
    bankCode: row.bankCode,
    bankName: row.bankName,
    bankShortName: bank?.shortName ?? row.bankName,
    accountNumberMasked: maskAccountNumber(row.accountNumber),
    accountHolder: row.accountHolder,
    expiresAt: (row.expiresAt ?? row.createdAt).toISOString(),
    otpExpiresAt: live.otpExpiresAt?.toISOString() ?? null,
    resendAvailableAt: live.resendAvailableAt?.toISOString() ?? null,
    deliveryHint,
  };
}
