import { describe, expect, it } from 'vitest';

import {
  holderMatchesVendor,
  maskAccountNumber,
  maskEmail,
  normalizeHolderName,
} from '@/modules/vendors/vendor-bank-account.rules.js';

describe('vendor bank account rules', () => {
  it('normalises case, diacritics, đ and spacing', () => {
    expect(normalizeHolderName('  Đặng  Thị Hoà ')).toBe('DANG THI HOA');
  });

  it('matches the legal name or the representative, never a third name', () => {
    const vendor = { name: 'HTX Trà Suối Giàng', legalRepresentativeName: 'Giàng A Páo' };
    expect(holderMatchesVendor('htx tra suoi giang', vendor)).toBe(true);
    expect(holderMatchesVendor('GIANG A PAO', vendor)).toBe(true);
    expect(holderMatchesVendor('GIANG A', vendor)).toBe(false);
    expect(holderMatchesVendor('   ', { name: '', legalRepresentativeName: null })).toBe(false);
  });

  it('masks to the last four digits and masks the mail', () => {
    expect(maskAccountNumber('0123456789')).toBe('••••6789');
    expect(maskEmail('trung@gmail.com')).toBe('tr*****@gmail.com');
  });
});
