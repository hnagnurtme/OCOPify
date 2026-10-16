import rawWardsData from '@/features/cart/data/vietnam-wards-2025.json';

const wardsMap: Record<string, string[]> = rawWardsData;

/**
 * Chuẩn hóa tên tỉnh thành để tra cứu từ điển xã/phường sau sáp nhập
 * Loại bỏ các tiền tố 'Thành phố', 'Tỉnh', 'Tp' và chuẩn hóa ký tự tiếng Việt NFC
 */
export function normalizeProvinceName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(thành phố|tỉnh|tp\.?)\s+/i, '')
    .normalize('NFC')
    .replace(/oá/g, 'óa')
    .replace(/oà/g, 'òa')
    .replace(/oả/g, 'ỏa')
    .replace(/oã/g, 'õa')
    .replace(/oạ/g, 'ọa')
    .replace(/uý/g, 'úy')
    .replace(/uỳ/g, 'ùy')
    .replace(/uỷ/g, 'ủy')
    .replace(/uỹ/g, 'ũy')
    .replace(/uỵ/g, 'ụy')
    .trim();
}

/**
 * Lấy danh sách xã/phường sau khi sáp nhập tương ứng với Tỉnh/Thành phố đang chọn
 */
export function getWardsForProvince(provinceName?: string | null): string[] {
  if (!provinceName) return [];
  const key = normalizeProvinceName(provinceName);
  return wardsMap[key] ?? [];
}
