import { describe, expect, it } from 'vitest';

import {
  addProductDeclarationSchema,
  createVendorApplicationSchema,
  normalizeTaxId,
  stepForField,
  VENDOR_APPLICATION_STEPS,
} from '@repo/shared-types';

/** A minimal valid application, so each test changes exactly one thing. */
function validApplication(overrides: Record<string, unknown> = {}) {
  return {
    entityType: 'COOPERATIVE',
    legalName: 'HTX Nông Sản Sạch Tây Nguyên',
    taxId: '0101234567',
    hotline: '0912345678',
    legalRepName: 'Nguyễn Văn An',
    legalRepCccd: '040099123456',
    addressProvince: 'Đắk Lắk',
    addressDistrict: 'Buôn Đôn',
    addressWard: 'Ea Wer',
    addressDetail: 'Thôn 3, xã Ea Wer',
    ...overrides,
  };
}

/*
 * The tax id is the field this schema exists for. Three places used to disagree
 * about it: the DB regex accepted only `0101234567-001`, the Figma placeholder
 * promised "10 hoặc 13 số", and the browser had no rule at all — so an
 * applicant could be told their number was fine and then rejected on submit.
 */
describe('tax id', () => {
  it('accepts a plain 10-digit number', () => {
    const parsed = createVendorApplicationSchema.parse(validApplication());
    expect(parsed.taxId).toBe('0101234567');
  });

  it('accepts the 13-digit dependent-unit form written without a hyphen', () => {
    const parsed = createVendorApplicationSchema.parse(
      validApplication({ taxId: '0101234567001' }),
    );
    expect(parsed.taxId).toBe('0101234567-001');
  });

  it('accepts the hyphenated form and leaves it alone', () => {
    const parsed = createVendorApplicationSchema.parse(
      validApplication({ taxId: '0101234567-001' }),
    );
    expect(parsed.taxId).toBe('0101234567-001');
  });

  it('rejects a number of the wrong length with a message an applicant can act on', () => {
    const result = createVendorApplicationSchema.safeParse(validApplication({ taxId: '12345' }));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain('10 số');
    }
  });

  it('normalises whatever separator somebody typed', () => {
    expect(normalizeTaxId('0101234567 001')).toBe('0101234567-001');
    expect(normalizeTaxId('0101234567.001')).toBe('0101234567-001');
  });
});

describe('contact and address', () => {
  /*
   * `.optional()` without `.default()`, deliberately. A default makes the
   * output type required, the contract generator reads that as a required
   * request field, and the browser would have to post `false` for a box nobody
   * ticked. The column is `notNull().default(false)`, so an omitted value is
   * false in the database — which is the only place the default belongs.
   */
  it('leaves the Zalo claim absent when nobody ticked the box', () => {
    const parsed = createVendorApplicationSchema.parse(validApplication());
    expect(parsed.hotlineZaloEnabled).toBeUndefined();
  });

  it('keeps the Zalo claim when it is given', () => {
    const parsed = createVendorApplicationSchema.parse(
      validApplication({ hotlineZaloEnabled: true }),
    );
    expect(parsed.hotlineZaloEnabled).toBe(true);
  });

  it('accepts a two-level pickup address', () => {
    const parsed = createVendorApplicationSchema.parse(
      validApplication({
        pickupAddressProvince: 'Đắk Lắk',
        pickupAddressWard: 'Ea Wer',
        pickupAddressDetail: 'Kho số 2',
      }),
    );
    expect(parsed.pickupAddressWard).toBe('Ea Wer');
  });

  /*
   * The district tier is gone from the administrative map, so the field is gone
   * from the schema. `.strict()` is what makes that a rejection rather than a
   * silently dropped key — see docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md.
   */
  it('refuses a pickup district, which no longer exists', () => {
    const result = createVendorApplicationSchema.safeParse(
      validApplication({ pickupAddressDistrict: 'Buôn Đôn' }),
    );
    expect(result.success).toBe(false);
  });

  it('carries the payout bank code alongside the name', () => {
    const parsed = createVendorApplicationSchema.parse(
      validApplication({ bankCode: 'VCB', bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam' }),
    );
    expect(parsed.bankCode).toBe('VCB');
    expect(parsed.bankName).toBe('Ngân hàng TMCP Ngoại thương Việt Nam');
  });

  it('rejects a hotline that is not a Vietnamese mobile number', () => {
    const result = createVendorApplicationSchema.safeParse(
      validApplication({ hotline: '0112345678' }),
    );
    expect(result.success).toBe(false);
  });

  it('refuses an unknown field instead of silently dropping it', () => {
    const result = createVendorApplicationSchema.safeParse(
      validApplication({ isPlatformAdmin: true }),
    );
    expect(result.success).toBe(false);
  });
});

describe('OCOP product declaration', () => {
  const certificate = {
    productName: 'Cà phê Robusta rang mộc',
    starRating: 4,
    issuedDate: '2026-01-15',
    expiresAt: '2029-01-15',
  };

  it('accepts a 3-to-5 star certificate', () => {
    expect(addProductDeclarationSchema.safeParse(certificate).success).toBe(true);
  });

  it('rejects a 2-star product: it may not be sold as OCOP', () => {
    const result = addProductDeclarationSchema.safeParse({ ...certificate, starRating: 2 });
    expect(result.success).toBe(false);
  });

  it('rejects an expiry that falls before the issue date', () => {
    const result = addProductDeclarationSchema.safeParse({
      ...certificate,
      issuedDate: '2029-01-15',
      expiresAt: '2026-01-15',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      // The error has to land on the field the applicant must change.
      expect(result.error.issues[0]?.path).toEqual(['expiresAt']);
    }
  });
});

/*
 * The admin's "yêu cầu bổ sung" modal and the wizard both read this map. Keep
 * them apart and an officer can flag a field the wizard never highlights, which
 * leaves the applicant hunting through four steps for something unmarked.
 */
describe('step mapping', () => {
  it('sends a legal field back to step 2', () => {
    expect(stepForField('legalRepCccd')).toBe(2);
  });

  it('sends a storefront field back to step 4', () => {
    expect(stepForField('bankAccountNumber')).toBe(4);
  });

  it('every mapped field exists on the schema', () => {
    const shape = Object.keys(createVendorApplicationSchema.shape);
    for (const entry of VENDOR_APPLICATION_STEPS) {
      for (const field of entry.fields) {
        expect(shape).toContain(field);
      }
    }
  });
});
