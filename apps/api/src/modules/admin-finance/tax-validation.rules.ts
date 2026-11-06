import { createVendorApplicationSchema, taxIdSchema } from '@repo/shared-types';

import type {
  TaxValidationFieldValue,
  TaxValidationSeverityValue,
} from './admin-finance.constants.js';

/**
 * Tax-data checks of one shop (step 4e, Figma 504:51341). Pure: the service
 * feeds them a shop's profile and the bank and ID data of its latest accepted
 * application. `detail` never repeats a CCCD, tax id or account number.
 *
 * The tax id and CCCD formats are the onboarding contract's own schemas from
 * `@repo/shared-types` (DR-0045 §7): a value the application form accepted is
 * never a format error here. What the tax report wants beyond that (a
 * 12-digit CCCD rather than a 9-digit CMND) is a separate warning.
 *
 * TODO(plan10-finance-tax-rules): format rules only (length and digits); no
 * lookup against the tax authority or the bank exists in the repo.
 */

export interface TaxSubject {
  entityType: string | null;
  taxId: string | null;
  addressProvince: string | null;
  addressWard: string | null;
  addressDetail: string | null;
  hasAcceptedApplication: boolean;
  legalRepCccd: string | null;
  bankCode: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
}

export interface DetectedIssue {
  field: TaxValidationFieldValue;
  issueCode: string;
  severity: TaxValidationSeverityValue;
  detail: string;
}

function blank(value: string | null): boolean {
  return value === null || value.trim() === '';
}

/** The application form's CCCD/CMND rule (9 to 12 digits). */
const legalRepCccdSchema = createVendorApplicationSchema.shape.legalRepCccd;
/** The citizen ID card number the tax report expects; 9 digits is a legacy CMND. */
const CCCD_LENGTH = 12;
const BANK_ACCOUNT = /^\d{6,20}$/;

export function validateTaxSubject(subject: TaxSubject): DetectedIssue[] {
  const issues: DetectedIssue[] = [];
  const isHousehold = subject.entityType === 'HOUSEHOLD_BUSINESS';

  if (blank(subject.taxId)) {
    issues.push({
      field: 'TAX_ID',
      issueCode: 'TAX_ID_MISSING',
      severity: 'ERROR',
      detail: 'Gian hàng chưa có mã số thuế',
    });
  } else if (!taxIdSchema.safeParse(subject.taxId).success) {
    issues.push({
      field: 'TAX_ID',
      issueCode: 'TAX_ID_INVALID_FORMAT',
      severity: 'ERROR',
      detail: 'Mã số thuế phải gồm 10 số, hoặc 13 số cho đơn vị trực thuộc',
    });
  }

  const cccdSeverity: TaxValidationSeverityValue = isHousehold ? 'ERROR' : 'WARNING';
  if (!subject.hasAcceptedApplication || blank(subject.legalRepCccd)) {
    issues.push({
      field: 'CCCD',
      issueCode: 'CCCD_MISSING',
      severity: cccdSeverity,
      detail: 'Thiếu số CCCD của người đại diện trong hồ sơ đã duyệt',
    });
  } else {
    const cccd = legalRepCccdSchema.safeParse(subject.legalRepCccd);
    if (!cccd.success) {
      issues.push({
        field: 'CCCD',
        issueCode: 'CCCD_INVALID_FORMAT',
        severity: cccdSeverity,
        detail: 'Số CCCD/CMND của người đại diện phải gồm 9 đến 12 chữ số',
      });
    } else if (cccd.data.length !== CCCD_LENGTH) {
      issues.push({
        field: 'CCCD',
        issueCode: 'CCCD_NOT_CHIP_ID',
        severity: 'WARNING',
        detail: 'Người đại diện khai CMND cũ, chưa phải CCCD 12 số; nên cập nhật trước khi kê khai',
      });
    }
  }

  const account = subject.bankAccountNumber?.replace(/\s+/g, '') ?? null;
  if (account === null || account === '') {
    issues.push({
      field: 'BANK_ACCOUNT',
      issueCode: 'BANK_ACCOUNT_MISSING',
      severity: 'ERROR',
      detail: 'Chưa có số tài khoản nhận tiền',
    });
  } else if (!BANK_ACCOUNT.test(account)) {
    issues.push({
      field: 'BANK_ACCOUNT',
      issueCode: 'BANK_ACCOUNT_INVALID_FORMAT',
      severity: 'ERROR',
      detail: 'Số tài khoản phải gồm 6 đến 20 chữ số',
    });
  }
  if (account !== null && account !== '' && blank(subject.bankCode)) {
    issues.push({
      field: 'BANK_ACCOUNT',
      issueCode: 'BANK_CODE_MISSING',
      severity: 'ERROR',
      detail: 'Chưa chọn ngân hàng của tài khoản nhận tiền',
    });
  }
  if (account !== null && account !== '' && blank(subject.bankAccountHolder)) {
    issues.push({
      field: 'BANK_ACCOUNT',
      issueCode: 'BANK_HOLDER_MISSING',
      severity: 'WARNING',
      detail: 'Chưa có tên chủ tài khoản',
    });
  }

  if (blank(subject.addressProvince) || blank(subject.addressDetail)) {
    issues.push({
      field: 'ADDRESS',
      issueCode: 'ADDRESS_INCOMPLETE',
      severity: 'ERROR',
      detail: 'Địa chỉ đăng ký thiếu tỉnh/thành hoặc số nhà, đường',
    });
  }

  return issues;
}

/** `2026-Q3` → `[2026-07-01, 2026-10-01)` as calendar dates. */
export function quarterBounds(quarter: string): { start: string; endExclusive: string } {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarter);
  if (match === null) throw new Error(`Invalid quarter ${quarter}`);
  const year = Number(match[1]);
  const q = Number(match[2]);
  const startMonth = (q - 1) * 3;
  const start = new Date(Date.UTC(year, startMonth, 1));
  const end = new Date(Date.UTC(year, startMonth + 3, 1));
  return {
    start: start.toISOString().slice(0, 10),
    endExclusive: end.toISOString().slice(0, 10),
  };
}

/** The quarter that contains `now` in `Asia/Ho_Chi_Minh`. */
export function currentQuarter(now: Date, utcOffsetMs: number): string {
  const local = new Date(now.getTime() + utcOffsetMs);
  return `${String(local.getUTCFullYear())}-Q${String(Math.floor(local.getUTCMonth() / 3) + 1)}`;
}

/** Withholding in đồng, rounded down (`bps` of 10 000). */
export function withholdingOf(revenueMinor: number, bps: number): number {
  return Math.floor((revenueMinor * bps) / 10_000);
}
