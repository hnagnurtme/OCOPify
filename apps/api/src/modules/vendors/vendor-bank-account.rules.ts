/**
 * Upper case, no diacritics, single spaces: the form both sides of the holder
 * comparison are reduced to, and the form the holder is stored in (DR-0053 §1).
 * `đ` has no decomposition, so it is mapped by hand.
 */
export function normalizeHolderName(value: string): string {
  return value
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replaceAll('Đ', 'D')
    .toUpperCase()
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/** Q58: the holder must read as the legal entity or its legal representative. */
export function holderMatchesVendor(
  holder: string,
  vendor: { name: string; legalRepresentativeName: string | null },
): boolean {
  const normalized = normalizeHolderName(holder);
  if (normalized === '') return false;
  const candidates = [vendor.name, vendor.legalRepresentativeName ?? ''].map(normalizeHolderName);
  return candidates.includes(normalized);
}

export function maskAccountNumber(accountNumber: string): string {
  return `••••${accountNumber.slice(-4)}`;
}

export function lastFour(accountNumber: string): string {
  return accountNumber.slice(-4);
}

/** `tr*****@gmail.com`: the first two characters of the local part, the domain whole. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '*****';
  const local = email.slice(0, at);
  return `${local.slice(0, Math.min(2, local.length))}*****${email.slice(at)}`;
}
