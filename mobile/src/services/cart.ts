import { ApiError, apiRequest, isRecord } from './api-client';

export interface ApiCartItem {
  id: string;
  vendorId: string;
  vendorName: string;
  name: string;
  variant: string;
  price: number;
  originalPrice: number | null;
  quantity: number;
  imageUrl: string;
  isSelected: boolean;
  variantId: string;
}

export interface ApiCartDetail {
  items: ApiCartItem[];
  totalQuantity: number;
  shippingFee: number;
  discount: number;
  totalPayable: number;
  deliveryAddress: {
    recipientName: string;
    recipientPhone: string;
    fullAddressText: string;
  } | null;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string')
    throw new ApiError(`Dữ liệu giỏ hàng không hợp lệ: thiếu ${field}.`);
  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new ApiError(`Dữ liệu giỏ hàng không hợp lệ: thiếu ${field}.`);
  return value;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean')
    throw new ApiError(`Dữ liệu giỏ hàng không hợp lệ: thiếu ${field}.`);
  return value;
}

function unwrapData(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload) || !isRecord(payload['data']))
    throw new ApiError('Máy chủ trả về giỏ hàng không hợp lệ.');
  return payload['data'];
}

function parseCart(payload: unknown): ApiCartDetail {
  const data = unwrapData(payload);
  const groups = data['vendorGroups'];
  if (!Array.isArray(groups)) throw new ApiError('Máy chủ trả về nhóm sản phẩm không hợp lệ.');

  const items = groups.flatMap((groupValue) => {
    if (
      !isRecord(groupValue) ||
      !isRecord(groupValue['vendor']) ||
      !Array.isArray(groupValue['items'])
    )
      throw new ApiError('Máy chủ trả về nhóm giỏ hàng không hợp lệ.');
    const vendor = groupValue['vendor'];
    return groupValue['items'].map((itemValue) => {
      if (!isRecord(itemValue))
        throw new ApiError('Máy chủ trả về sản phẩm giỏ hàng không hợp lệ.');
      return {
        id: requireString(itemValue['id'], 'item.id'),
        vendorId: requireString(vendor['id'], 'vendor.id'),
        vendorName: requireString(vendor['name'], 'vendor.name'),
        name: requireString(itemValue['productName'], 'item.productName'),
        variant: requireString(itemValue['variantName'], 'item.variantName'),
        price: requireNumber(itemValue['unitPriceMinor'], 'item.unitPriceMinor'),
        originalPrice:
          itemValue['originalUnitPriceMinor'] === null
            ? null
            : requireNumber(itemValue['originalUnitPriceMinor'], 'item.originalUnitPriceMinor'),
        quantity: requireNumber(itemValue['quantity'], 'item.quantity'),
        imageUrl: typeof itemValue['thumbnailUrl'] === 'string' ? itemValue['thumbnailUrl'] : '',
        isSelected: requireBoolean(itemValue['isSelected'], 'item.isSelected'),
        variantId: requireString(itemValue['variantId'], 'item.variantId'),
      } satisfies ApiCartItem;
    });
  });
  const summary = data['summary'];
  if (!isRecord(summary)) throw new ApiError('Máy chủ trả về tổng giỏ hàng không hợp lệ.');
  return {
    items,
    totalQuantity: requireNumber(data['selectedTotalQuantity'], 'selectedTotalQuantity'),
    shippingFee: requireNumber(summary['totalShippingFeeMinor'], 'summary.totalShippingFeeMinor'),
    discount: requireNumber(summary['totalDiscountMinor'], 'summary.totalDiscountMinor'),
    totalPayable: requireNumber(summary['totalPayableMinor'], 'summary.totalPayableMinor'),
    deliveryAddress: isRecord(data['deliveryAddress'])
      ? {
          recipientName: requireString(
            data['deliveryAddress']['recipientName'],
            'deliveryAddress.recipientName',
          ),
          recipientPhone: requireString(
            data['deliveryAddress']['recipientPhone'],
            'deliveryAddress.recipientPhone',
          ),
          fullAddressText: requireString(
            data['deliveryAddress']['fullAddressText'],
            'deliveryAddress.fullAddressText',
          ),
        }
      : null,
  };
}

export const getCart = async (accessToken?: string): Promise<ApiCartDetail> =>
  parseCart(await apiRequest('/cart', { accessToken }));
export async function addCartItem(
  variantId: string,
  quantity: number,
  accessToken?: string,
  buyNow = false,
): Promise<ApiCartDetail> {
  const cart = parseCart(
    await apiRequest('/cart/items', {
      accessToken,
      body: { variantId, quantity, buyNow },
      method: 'POST',
    }),
  );
  if (
    !cart.items.some((item) => item.variantId === variantId && item.isSelected && item.quantity > 0)
  ) {
    throw new ApiError(
      'Máy chủ chưa xác nhận sản phẩm trong giỏ hàng. Vui lòng đăng nhập lại và thử lại.',
    );
  }
  return cart;
}
export const updateCartItem = async (
  itemId: string,
  body: { quantity?: number; isSelected?: boolean },
  accessToken?: string,
): Promise<ApiCartDetail> =>
  parseCart(
    await apiRequest(`/cart/items/${encodeURIComponent(itemId)}`, {
      accessToken,
      body,
      method: 'PATCH',
    }),
  );
export const removeCartItem = async (
  itemId: string,
  accessToken?: string,
): Promise<ApiCartDetail> =>
  parseCart(
    await apiRequest(`/cart/items/${encodeURIComponent(itemId)}`, {
      accessToken,
      method: 'DELETE',
    }),
  );
export const toggleCartSelection = async (
  isSelected: boolean,
  accessToken?: string,
  vendorId?: string,
): Promise<ApiCartDetail> =>
  parseCart(
    await apiRequest('/cart/selection', {
      accessToken,
      body:
        vendorId === undefined
          ? { scope: 'ALL', isSelected }
          : { scope: 'VENDOR', vendorId, isSelected },
      method: 'PATCH',
    }),
  );
