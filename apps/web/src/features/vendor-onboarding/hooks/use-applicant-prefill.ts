import { useMemo } from 'react';

import { useUserAddresses } from '@/features/cart';
import { useUserBanks, useUserProfile } from '@/features/profile';
import type { LegalStepValues } from '@/features/vendor-onboarding/components/legal-step';
import type { StorefrontStepValues } from '@/features/vendor-onboarding/components/storefront-step';

/** Same shape as the hotline rule in `@repo/shared-types`: a bad number would only turn the field red. */
const PHONE_PATTERN = /^(0|\+84)[35789][0-9]{8}$/;

export interface ApplicantPrefill {
  /** False until every source has answered (or failed), so the form applies the result once. */
  isReady: boolean;
  legal: Partial<LegalStepValues>;
  storefront: Partial<StorefrontStepValues>;
}

/**
 * What the account already knows about the applicant, shaped as form fields.
 *
 * Only for a first-time applicant: once a draft exists the server row is the
 * source of truth. Sensitive values are left out on purpose: the national ID is
 * never stored on the account, and a bank account number only comes back masked
 * (`040099****56` saved back would be wrong). A failed lookup just yields less.
 */
export function useApplicantPrefill(isEnabled: boolean): ApplicantPrefill {
  const profile = useUserProfile();
  const addresses = useUserAddresses();
  const banks = useUserBanks();

  const profileData = profile.data;
  const addressList = addresses.data;
  const bankList = banks.data?.bankAccounts;

  const isSettled = !profile.isPending && !addresses.isPending && !banks.isPending;

  return useMemo<ApplicantPrefill>(() => {
    if (!isEnabled || !isSettled) return { isReady: false, legal: {}, storefront: {} };

    const legal: Partial<LegalStepValues> = {};
    const storefront: Partial<StorefrontStepValues> = {};

    const fullName = profileData?.fullName.trim() ?? '';
    if (fullName.length >= 2) legal.legalRepName = fullName;

    const phone = profileData?.phoneNumber?.trim() ?? '';
    if (PHONE_PATTERN.test(phone)) {
      legal.hotline = phone;
      storefront.hotline = phone;
    }

    const address = addressList?.find((item) => item.isDefault) ?? addressList?.[0];
    if (address !== undefined) {
      legal.addressProvince = address.provinceName;
      legal.addressWard = address.wardName;
      legal.addressDetail = address.streetAddress;
      storefront.pickupAddressProvince = address.provinceName;
      storefront.pickupAddressWard = address.wardName;
      storefront.pickupAddressDetail = address.streetAddress;
    }

    const bank = bankList?.find((item) => item.isDefault) ?? bankList?.[0];
    if (bank !== undefined) {
      storefront.bankCode = bank.bankCode;
      storefront.bankName = bank.bankName;
      storefront.bankAccountHolder = bank.accountHolderName;
    }

    return { isReady: true, legal, storefront };
  }, [isEnabled, isSettled, profileData, addressList, bankList]);
}
