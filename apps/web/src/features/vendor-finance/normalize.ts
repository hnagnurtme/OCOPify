import type { components, operations } from '@repo/api-contract';

import type { VendorBankAccount, VendorPayout } from './types';

/*
 * The contract renders a nullable column as `T | unknown`, which collapses to
 * `unknown`. Narrowing happens here, once, instead of with an `as` at each
 * call site (rule 12 §I.3).
 */

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

type RawPayout = components['schemas']['VendorPayoutPageResponseDto']['data'][number];

export function toPayout(raw: RawPayout): VendorPayout {
  return {
    ...raw,
    subOrderId: asNullableString(raw.subOrderId),
    subOrderCode: asNullableString(raw.subOrderCode),
    bankTransferRef: asNullableString(raw.bankTransferRef),
  };
}

type RawApplication =
  operations['VendorApplicationsController_getMyApplication_v1']['responses'][200]['content']['application/json']['data'];

export function toBankAccount(raw: RawApplication): VendorBankAccount {
  return {
    bankCode: asNullableString(raw.bankCode),
    bankName: asNullableString(raw.bankName),
    accountNumber: asNullableString(raw.bankAccountNumber),
    accountHolder: asNullableString(raw.bankAccountHolder),
  };
}
