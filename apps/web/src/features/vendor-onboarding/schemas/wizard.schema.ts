import { createVendorApplicationSchema } from '@repo/shared-types';

/**
 * Per-step schemas, derived from the one in `@repo/shared-types`.
 *
 * Nothing here restates a rule: the field rules come from the schema the API
 * validates with, so a tax id this form accepts is a tax id the server accepts.
 *
 * The keys are written out rather than computed from `VENDOR_APPLICATION_STEPS`
 * at runtime. A computed mask gives `.pick()` no literal keys to narrow with,
 * so TypeScript widens the result back to the whole shape — which is how a
 * parse of step 2 came to report `bankAccountHolder` among its fields. The
 * `step-fields` test keeps these two lists in agreement.
 */

/** Step 2: the legal entity, its seat and its representative. */
export const legalStepSchema = createVendorApplicationSchema.pick({
  entityType: true,
  legalName: true,
  taxId: true,
  hotline: true,
  legalRepName: true,
  legalRepCccd: true,
  addressProvince: true,
  addressDistrict: true,
  addressWard: true,
  addressDetail: true,
});

/** Step 4: storefront identity, pickup address and payout account. */
export const storefrontStepSchema = createVendorApplicationSchema.pick({
  brandName: true,
  hotlineZaloEnabled: true,
  pickupAddressProvince: true,
  pickupAddressDistrict: true,
  pickupAddressWard: true,
  pickupAddressDetail: true,
  bankName: true,
  bankAccountNumber: true,
  bankAccountHolder: true,
});

export const LEGAL_STEP_FIELDS = Object.keys(legalStepSchema.shape);
export const STOREFRONT_STEP_FIELDS = Object.keys(storefrontStepSchema.shape);
