/**
 * Payout banks, as reference data rather than as UI copy.
 *
 * It is a constant and not an i18n namespace on purpose: a bank's registered
 * name is the string the payout file has to carry, and translating "Ngân hàng
 * TMCP Ngoại thương Việt Nam" into English would produce a name no transfer
 * can be addressed to (plan §10 — data does not live in locale files).
 *
 * `code` is the short code the clearing network uses, so a later migration to
 * a bank-code column on `vendor_applications` can map a stored name back to a
 * row without string matching.
 */
export interface BankReference {
  readonly code: string;
  readonly name: string;
}

export const PAYOUT_BANKS: readonly BankReference[] = [
  { code: 'VCB', name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)' },
  { code: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam (BIDV)' },
  { code: 'VBA', name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam (Agribank)' },
  { code: 'CTG', name: 'Ngân hàng TMCP Công thương Việt Nam (VietinBank)' },
  { code: 'TCB', name: 'Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)' },
  { code: 'MB', name: 'Ngân hàng TMCP Quân đội (MB)' },
  { code: 'ACB', name: 'Ngân hàng TMCP Á Châu (ACB)' },
  { code: 'VPB', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng (VPBank)' },
  { code: 'TPB', name: 'Ngân hàng TMCP Tiên Phong (TPBank)' },
  { code: 'STB', name: 'Ngân hàng TMCP Sài Gòn Thương Tín (Sacombank)' },
  { code: 'HDB', name: 'Ngân hàng TMCP Phát triển Thành phố Hồ Chí Minh (HDBank)' },
  { code: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam (VIB)' },
  { code: 'SHB', name: 'Ngân hàng TMCP Sài Gòn — Hà Nội (SHB)' },
  { code: 'OCB', name: 'Ngân hàng TMCP Phương Đông (OCB)' },
  { code: 'MSB', name: 'Ngân hàng TMCP Hàng hải Việt Nam (MSB)' },
  { code: 'SEAB', name: 'Ngân hàng TMCP Đông Nam Á (SeABank)' },
  { code: 'EIB', name: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam (Eximbank)' },
  { code: 'LPB', name: 'Ngân hàng TMCP Lộc Phát Việt Nam (LPBank)' },
  { code: 'NAB', name: 'Ngân hàng TMCP Nam Á (Nam A Bank)' },
  { code: 'ABB', name: 'Ngân hàng TMCP An Bình (ABBANK)' },
  { code: 'BVB', name: 'Ngân hàng TMCP Bản Việt (BVBank)' },
  { code: 'PVCB', name: 'Ngân hàng TMCP Đại Chúng Việt Nam (PVcomBank)' },
  { code: 'BAB', name: 'Ngân hàng TMCP Bắc Á (BAC A BANK)' },
  { code: 'VAB', name: 'Ngân hàng TMCP Việt Á (VietABank)' },
  { code: 'KLB', name: 'Ngân hàng TMCP Kiên Long (KienlongBank)' },
  { code: 'VCCB', name: 'Ngân hàng TMCP Việt Nam Thương Tín (VietBank)' },
  { code: 'NCB', name: 'Ngân hàng TMCP Quốc Dân (NCB)' },
  { code: 'PGB', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển (PGBank)' },
  { code: 'SGICB', name: 'Ngân hàng TMCP Sài Gòn Công Thương (Saigonbank)' },
  { code: 'VRB', name: 'Ngân hàng Liên doanh Việt — Nga (VRB)' },
  { code: 'CAKE', name: 'Ngân hàng số Cake by VPBank' },
  { code: 'TIMO', name: 'Ngân hàng số Timo by BVBank' },
  { code: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam (CIMB)' },
  { code: 'SCVN', name: 'Ngân hàng TNHH MTV Standard Chartered Việt Nam' },
  { code: 'SHBVN', name: 'Ngân hàng TNHH MTV Shinhan Việt Nam (Shinhan Bank)' },
  { code: 'HSBC', name: 'Ngân hàng TNHH MTV HSBC Việt Nam' },
  { code: 'WOO', name: 'Ngân hàng TNHH MTV Woori Việt Nam (Woori Bank)' },
  { code: 'UOB', name: 'Ngân hàng TNHH MTV United Overseas Bank Việt Nam (UOB)' },
  { code: 'PBVN', name: 'Ngân hàng TNHH MTV Public Việt Nam (Public Bank)' },
  { code: 'COOPB', name: 'Ngân hàng Hợp tác xã Việt Nam (Co-opBank)' },
];
