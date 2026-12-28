import { describe, expect, it } from 'vitest';

import { buildXlsx, columnName, crc32 } from '@/modules/admin-finance/export/xlsx-writer.js';
import { maskAccount } from '@/modules/admin-finance/finance-audit.js';
import {
  isVendorLiableForRto,
  splitRefund,
  toRtoRow,
} from '@/modules/admin-finance/finance-operations.service.js';
import {
  groupIntoItems,
  isBeneficiaryComplete,
  newBatchCode,
  paymentOrderCodeOf,
  payoutWindow,
} from '@/modules/admin-finance/finance-payouts.service.js';
import {
  quarterWindow,
  summarise,
  toReportRow,
} from '@/modules/admin-finance/finance-tax.service.js';
import {
  currentQuarter,
  quarterBounds,
  validateTaxSubject,
  withholdingOf,
  type TaxSubject,
} from '@/modules/admin-finance/tax-validation.rules.js';

/** Pure rules of the finance desk's Pha 4 (DR-0045 §5–§8). No database, no Nest. */

describe('xlsx writer', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(Buffer.from('123456789', 'ascii'))).toBe(0xcbf43926);
  });

  it('names columns like a spreadsheet', () => {
    expect(columnName(0)).toBe('A');
    expect(columnName(25)).toBe('Z');
    expect(columnName(26)).toBe('AA');
    expect(columnName(27)).toBe('AB');
  });

  it('writes a ZIP whose parts hold the cells as inline strings, never formulas', () => {
    const file = buildXlsx({
      name: 'Kỳ chi trả',
      header: ['Gian hàng', 'Thực nhận'],
      rows: [
        ['=HYPERLINK("x")', 92_000],
        ['HTX <A&B>', null],
      ],
    });
    expect(file.subarray(0, 4).toString('hex')).toBe('504b0304');
    expect(file.subarray(file.length - 22, file.length - 18).toString('hex')).toBe('504b0506');

    const text = file.toString('utf8');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('<t xml:space="preserve">=HYPERLINK(&quot;x&quot;)</t>');
    expect(text).not.toContain('<f>');
    expect(text).toContain('<v>92000</v>');
    expect(text).toContain('HTX &lt;A&amp;B&gt;');
  });
});

describe('refund allocation (4d)', () => {
  it('gives the platform its commission share, rounded down, and the shop the rest', () => {
    expect(
      splitRefund({
        refundScope: 'PARTIAL',
        amountMinor: 120_001,
        basisMinor: 500_000,
        commissionRateBps: 800,
      }),
    ).toEqual({ prorataBasisMinor: 500_000, platformBorneMinor: 9_600, vendorBorneMinor: 110_401 });
  });

  it('refuses a partial refund equal to the whole sub-order, and any refund above it', () => {
    expect(() =>
      splitRefund({
        refundScope: 'PARTIAL',
        amountMinor: 10,
        basisMinor: 10,
        commissionRateBps: 0,
      }),
    ).toThrow(/toàn phần/);
    expect(() =>
      splitRefund({ refundScope: 'FULL', amountMinor: 11, basisMinor: 10, commissionRateBps: 0 }),
    ).toThrow(/lớn hơn/);
  });
});

describe('RTO liability (4d)', () => {
  it('never charges the shop for a parcel the buyer did not take (DR-0057 A6)', () => {
    expect(isVendorLiableForRto()).toBe(false);
  });

  it('charges the assessed return fee, else the outbound fee', () => {
    const base = {
      shipmentId: 'sh1',
      trackingCode: 'VN1',
      carrierCode: 'MOCK',
      subOrderId: 's1',
      subOrderCode: 'SO-1',
      orderId: 'o1',
      orderCode: 'OD-1',
      vendorId: 'v1',
      vendorName: 'HTX',
      shippingStatus: 'RETURNED',
      shippingFeeMinor: 25_000,
      outboundFeeMinor: null,
      returnFeeMinor: null,
      assessmentStatus: null,
      customerChargeMinor: null,
      debtRecordedAt: null,
      debtAmountMinor: null,
      returnedAt: new Date('2026-11-01T00:00:00.000Z'),
    };
    expect(toRtoRow(base).chargeMinor).toBe(25_000);
    expect(toRtoRow({ ...base, returnFeeMinor: 31_000 }).chargeMinor).toBe(31_000);
  });
});

describe('payout batches (4c)', () => {
  it('turns calendar days in Vietnam into a half-open UTC window', () => {
    expect(payoutWindow('2026-10-01', '2026-10-31')).toEqual({
      from: new Date('2026-09-30T17:00:00.000Z'),
      to: new Date('2026-10-31T17:00:00.000Z'),
    });
  });

  it('refuses a reversed or over-long period', () => {
    expect(() => payoutWindow('2026-10-31', '2026-10-01')).toThrow();
    expect(() => payoutWindow('2026-01-01', '2026-12-31')).toThrow();
  });

  it('groups sub-orders into one line per shop with gross = net + commission', () => {
    const items = groupIntoItems(
      [
        {
          subOrderId: 's1',
          vendorId: 'v1',
          subOrderValueMinor: 100_000,
          commissionAmountMinor: 8_000,
          vendorNetEarningMinor: 92_000,
        },
        {
          subOrderId: 's2',
          vendorId: 'v1',
          subOrderValueMinor: 50_000,
          commissionAmountMinor: 4_000,
          vendorNetEarningMinor: 46_000,
        },
        {
          subOrderId: 's3',
          vendorId: 'v2',
          subOrderValueMinor: 10_000,
          commissionAmountMinor: 800,
          vendorNetEarningMinor: 9_200,
        },
      ],
      [
        {
          vendorId: 'v1',
          applicationId: 'a1',
          bankCode: 'VCB',
          bankName: 'Vietcombank',
          bankAccountNumber: '0123456789',
          bankAccountHolder: 'HTX MOT',
        },
      ],
    );
    expect(items).toHaveLength(2);
    const [first, second] = items;
    expect(first).toMatchObject({
      vendorId: 'v1',
      orderCount: 2,
      netAmountMinor: 138_000,
      commissionAmountMinor: 12_000,
      grossAmountMinor: 150_000,
    });
    expect(first?.beneficiary?.applicationId).toBe('a1');
    expect(second?.beneficiary).toBeUndefined();
    expect(first?.deductionAmountMinor).toBe(0);
  });

  it('takes the shipping debt off the transfer, down to zero at most', () => {
    const row = {
      subOrderId: 's1',
      subOrderValueMinor: 100_000,
      commissionAmountMinor: 4_000,
      vendorNetEarningMinor: 96_000,
    };
    const items = groupIntoItems(
      [
        { ...row, vendorId: 'v1' },
        { ...row, subOrderId: 's2', vendorId: 'v2' },
      ],
      [],
      new Map([
        ['v1', 12_000],
        ['v2', 150_000],
      ]),
    );
    expect(items.map((i) => [i.deductionAmountMinor, i.netAmountMinor])).toEqual([
      [12_000, 84_000],
      [96_000, 0],
    ]);
    for (const i of items) {
      expect(i.netAmountMinor).toBe(
        i.grossAmountMinor - i.commissionAmountMinor - i.deductionAmountMinor,
      );
    }
  });

  it('needs bank code, account number and holder before a line can be paid', () => {
    expect(
      isBeneficiaryComplete({
        beneficiaryBankCode: 'VCB',
        beneficiaryAccountNumber: '012',
        beneficiaryAccountHolder: 'A',
      }),
    ).toBe(true);
    expect(
      isBeneficiaryComplete({
        beneficiaryBankCode: 'VCB',
        beneficiaryAccountNumber: ' ',
        beneficiaryAccountHolder: 'A',
      }),
    ).toBe(false);
  });

  it('derives the batch code and a payment order code per line', () => {
    expect(newBatchCode('2026-10-31')).toMatch(/^KCT-20261031-[0-9A-F]{4}$/);
    expect(paymentOrderCodeOf('KCT-20261031-3F9A', '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21')).toBe(
      'UNC-20261031-3F9A-0B4A7B2E',
    );
  });

  it('masks account numbers to the last four digits', () => {
    expect(maskAccount('0123 456 789')).toBe('••••6789');
    expect(maskAccount('12')).toBe('••••');
    expect(maskAccount(null)).toBeNull();
  });
});

describe('tax (4e)', () => {
  const clean: TaxSubject = {
    entityType: 'COOPERATIVE',
    taxId: '0101234567',
    addressProvince: 'Hà Nội',
    addressWard: 'Phường 1',
    addressDetail: '1 Tràng Tiền',
    hasAcceptedApplication: true,
    legalRepCccd: '001234567890',
    bankCode: 'VCB',
    bankAccountNumber: '0123456789',
    bankAccountHolder: 'HTX MOT',
  };

  it('finds nothing on clean data', () => {
    expect(validateTaxSubject(clean)).toEqual([]);
  });

  it('flags each field with a code and never echoes the value', () => {
    const issues = validateTaxSubject({
      ...clean,
      taxId: '12345',
      legalRepCccd: '0012',
      bankAccountNumber: 'ABC',
      addressDetail: ' ',
    });
    expect(issues.map((issue) => issue.issueCode)).toEqual([
      'TAX_ID_INVALID_FORMAT',
      'CCCD_INVALID_FORMAT',
      'BANK_ACCOUNT_INVALID_FORMAT',
      'ADDRESS_INCOMPLETE',
    ]);
    for (const issue of issues) {
      expect(issue.detail).not.toContain('12345');
      expect(issue.detail).not.toContain('0012');
    }
  });

  it('accepts every tax id the onboarding contract accepts, hyphen optional', () => {
    for (const taxId of ['0101234567', '0101234567-001', '0101234567001', ' 0101234567 ']) {
      expect(validateTaxSubject({ ...clean, taxId }), taxId).toEqual([]);
    }
    expect(validateTaxSubject({ ...clean, taxId: '001234567890' })[0]?.issueCode).toBe(
      'TAX_ID_INVALID_FORMAT',
    );
  });

  it('accepts a 9-digit CMND as a format, then warns that the report wants a 12-digit CCCD', () => {
    const issues = validateTaxSubject({
      ...clean,
      entityType: 'HOUSEHOLD_BUSINESS',
      legalRepCccd: '123456789',
    });
    expect(issues).toEqual([
      expect.objectContaining({
        field: 'CCCD',
        issueCode: 'CCCD_NOT_CHIP_ID',
        severity: 'WARNING',
      }),
    ]);
    expect(issues[0]?.detail).not.toContain('123456789');
  });

  it('treats a missing CCCD as an error for a household business, a warning otherwise', () => {
    const household = { ...clean, entityType: 'HOUSEHOLD_BUSINESS' };
    expect(validateTaxSubject(household)).toEqual([]);
    expect(validateTaxSubject({ ...household, legalRepCccd: null })[0]).toMatchObject({
      issueCode: 'CCCD_MISSING',
      severity: 'ERROR',
    });
    expect(validateTaxSubject({ ...clean, legalRepCccd: null })[0]?.severity).toBe('WARNING');
  });

  it('maps quarters to calendar bounds and Vietnamese windows', () => {
    expect(quarterBounds('2026-Q4')).toEqual({ start: '2026-10-01', endExclusive: '2027-01-01' });
    expect(quarterWindow('2026-Q1')).toEqual({
      from: new Date('2025-12-31T17:00:00.000Z'),
      to: new Date('2026-03-31T17:00:00.000Z'),
    });
    expect(currentQuarter(new Date('2026-12-31T18:00:00.000Z'), 7 * 3_600_000)).toBe('2027-Q1');
  });

  it('withholds 1% VAT and 0.5% PIT for household businesses only', () => {
    expect(withholdingOf(1_000_001, 100)).toBe(10_000);
    const base = {
      vendorId: 'v1',
      vendorName: 'Hộ A',
      taxId: '001234567890',
      addressDetail: '1 Đường',
      addressWard: null,
      addressDistrict: null,
      addressProvince: 'Huế',
      revenueMinor: 2_000_000,
      orderCount: 4,
      commissionMinor: 160_000,
      openIssueCount: 1,
      openErrorCount: 1,
    };
    const household = toReportRow({ ...base, entityType: 'HOUSEHOLD_BUSINESS' });
    const cooperative = toReportRow({ ...base, entityType: 'COOPERATIVE' });
    expect(household).toMatchObject({ vatWithheldMinor: 20_000, pitWithheldMinor: 10_000 });
    expect(household.address).toBe('1 Đường, Huế');
    expect(cooperative).toMatchObject({ vatWithheldMinor: 0, pitWithheldMinor: 0 });
    expect(summarise('2026-Q4', [household, cooperative]).totals).toEqual({
      vendorCount: 2,
      revenueMinor: 4_000_000,
      vatWithheldMinor: 20_000,
      pitWithheldMinor: 10_000,
      vendorsWithErrors: 2,
    });
  });
});
