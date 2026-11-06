import type {
  TaxValidationFieldValue,
  TaxValidationSeverityValue,
} from './admin-finance.constants.js';

/**
 * Tax-data checks of one shop (step 4e, Figma 504:51341). Pure: the service
 * feeds them a shop's profile and the bank and ID data of its latest accepted
 * application. `detail` never repeats a CCCD, tax id or account number.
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

const TAX_ID_10 = /^\d{10}$/;
const TAX_ID_BRANCH = /^\d{10}-\d{3}$/;
/** From 2025 a personal ID number doubles as the tax code of a household business. */
const PERSONAL_ID = /^\d{12}$/;
const BANK_ACCOUNT = /^\d{6,20}$/;

export function validateTaxSubject(subject: TaxSubject): DetectedIssue[] {
  const issues: DetectedIssue[] = [];
  const isHousehold = subject.entityType === 'HOUSEHOLD_BUSINESS';

  const taxId = subject.taxId?.replace(/\s+/g, '') ?? null;
  if (taxId === null || taxId === '') {
    issues.push({
      field: 'TAX_ID',
      issueCode: 'TAX_ID_MISSING',
      severity: 'ERROR',
      detail: 'Gian hàng chưa có mã số thuế',
    });
  } else if (
    !TAX_ID_10.test(taxId) &&
    !TAX_ID_BRANCH.test(taxId) &&
    !(isHousehold && PERSONAL_ID.test(taxId))
  ) {
    issues.push({
      field: 'TAX_ID',
      issueCode: 'TAX_ID_INVALID_FORMAT',
      severity: 'ERROR',
      detail:
        'Mã số thuế không đúng định dạng 10 số, 10-3 số (chi nhánh) hoặc 12 số (hộ kinh doanh)',
    });
  }

  const cccdSeverity: TaxValidationSeverityValue = isHousehold ? 'ERROR' : 'WARNING';
  const cccd = subject.legalRepCccd?.replace(/\s+/g, '') ?? null;
  if (!subject.hasAcceptedApplication || cccd === null || cccd === '') {
    issues.push({
      field: 'CCCD',
      issueCode: 'CCCD_MISSING',
      severity: cccdSeverity,
      detail: 'Thiếu số CCCD của người đại diện trong hồ sơ đã duyệt',
    });
  } else if (!PERSONAL_ID.test(cccd)) {
    issues.push({
      field: 'CCCD',
      issueCode: 'CCCD_INVALID_FORMAT',
      severity: cccdSeverity,
      detail: 'Số CCCD của người đại diện không đủ 12 chữ số',
    });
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
