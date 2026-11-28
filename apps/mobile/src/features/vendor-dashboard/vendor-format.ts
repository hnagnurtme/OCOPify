export function formatVnd(amountMinor: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amountMinor)} ₫`;
}

export function formatApiError(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể tải dữ liệu Vendor.';
}

export function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function recordValue(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

export interface StockVariant {
  id: string;
  sku: string;
  stockQuantity: number;
  isActive: boolean;
}

export function stockVariant(value: unknown): StockVariant | null {
  if (!isRecord(value)) return null;
  const record = value;
  if (
    typeof record['id'] !== 'string' ||
    typeof record['sku'] !== 'string' ||
    typeof record['stockQuantity'] !== 'number' ||
    typeof record['isActive'] !== 'boolean'
  ) {
    return null;
  }
  return {
    id: record['id'],
    sku: record['sku'],
    stockQuantity: record['stockQuantity'],
    isActive: record['isActive'],
  };
}
