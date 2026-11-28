import { create } from 'zustand';

import type { components } from '@repo/api-contract';

import { ApiError, apiRequest, isRecord } from '@/services/api-client';

export interface CartProduct {
  id: string;
  variantId: string;
  name: string;
  variant: string;
  priceMinor: number;
  oldPriceMinor?: number | null | undefined;
  thumbnailUrl: string | null;
  quantity: number;
  selected: boolean;
  vendorName?: string;
  vendorId?: string;
  stockQuantity?: number;
  availabilityStatus?: string;
  sku?: string;
  description?: string;
}

export interface CartItemFallback {
  id?: string;
  variantId: string;
  name: string;
  variant?: string;
  priceMinor: number;
  oldPriceMinor?: number | null | undefined;
  thumbnailUrl?: string | null;
  vendorName?: string;
  sku?: string;
  description?: string;
}

export interface AddCartItemInput {
  variantId: string;
  quantity?: number;
  buyNow?: boolean;
  productFallback?: CartItemFallback;
}

export interface CartToastState {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export interface DeliveryAddressItem {
  id: string;
  recipientName: string;
  recipientPhone: string;
  streetAddress: string;
  wardName: string;
  districtName: string;
  provinceName: string;
  wardDistrictProvince: string;
  fullAddressText: string;
  isDefault: boolean;
  isPickup: boolean;
}

export function parseDeliveryAddresses(payload: unknown): DeliveryAddressItem[] {
  const root = isRecord(payload) && 'data' in payload ? payload['data'] : payload;
  const rawList = Array.isArray(root)
    ? root.filter(isRecord)
    : isRecord(root) && Array.isArray(root['items'])
      ? root['items'].filter(isRecord)
      : isRecord(root) && Array.isArray(root['addresses'])
        ? root['addresses'].filter(isRecord)
        : [];

  return rawList
    .filter((raw) => typeof raw['id'] === 'string')
    .map((raw) => {
      const streetAddress = readString(
        raw['streetAddress'] ?? raw['addressLine1'] ?? raw['addressLine'],
      );
      const wardName = readString(raw['wardName'] ?? raw['ward']);
      const districtName = readString(raw['districtName'] ?? raw['district']);
      const provinceName = readString(raw['provinceName'] ?? raw['province']);
      const wardDistrictProvince = [wardName, districtName, provinceName]
        .filter((part) => part.length > 0)
        .join(', ');
      const fullParts = [streetAddress, wardDistrictProvince].filter((part) => part.length > 0);
      const fullAddressText = readString(raw['fullAddressText'], fullParts.join(', '));

      return {
        id: readString(raw['id']),
        recipientName: readString(raw['recipientName'] ?? raw['fullName'], 'Người nhận'),
        recipientPhone: readString(raw['recipientPhone'] ?? raw['phoneNumber'] ?? raw['phone']),
        streetAddress,
        wardName,
        districtName,
        provinceName,
        wardDistrictProvince,
        fullAddressText,
        isDefault: Boolean(raw['isDefault']),
        isPickup: Boolean(raw['isPickup']),
      };
    });
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

export type CartDetail = components['schemas']['CartDetailResponseDto'];

export function parseCartItems(payload: { data: CartDetail }): CartProduct[] {
  return payload.data.vendorGroups.flatMap(({ vendor, items }) =>
    items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      name: item.productName,
      variant: item.variantName,
      priceMinor: item.unitPriceMinor,
      oldPriceMinor:
        item.originalUnitPriceMinor > item.unitPriceMinor ? item.originalUnitPriceMinor : null,
      thumbnailUrl: item.thumbnailUrl,
      quantity: item.quantity,
      selected: item.isSelected,
      vendorName: vendor.name,
      vendorId: vendor.id,
      stockQuantity: item.stockQuantity,
      availabilityStatus: item.availabilityStatus,
      sku: item.sku,
      description: item.productSummary ?? '',
    })),
  );
}

export async function addCartItem({
  variantId,
  quantity = 1,
  buyNow = false,
}: AddCartItemInput): Promise<{ data: CartDetail }> {
  if (!variantId.trim()) throw new ApiError('Vui lòng chọn phân loại sản phẩm.');
  const body: components['schemas']['AddToCartDto'] = { variantId, quantity, buyNow };
  return apiRequest('/cart/items', { method: 'POST', body });
}

interface CartStoreState {
  items: CartProduct[];
  detail: CartDetail | null;
  totalQuantity: number;
  totalDistinctItems: number;
  selectedCheckoutVariantId: string | null;
  addresses: DeliveryAddressItem[];
  selectedAddressId: string | null;
  isLoadingAddresses: boolean;
  addressError: string | null;
  isLoading: boolean;
  isMutating: boolean;
  isAdding: boolean;
  isBuyingNow: boolean;
  error: string | null;
  toast: CartToastState | null;
  showToast: (message: string, type?: 'success' | 'error') => void;
  hideToast: () => void;
  clearError: () => void;
  reset: () => void;
  fetchCart: () => Promise<CartProduct[]>;
  fetchAddresses: () => Promise<DeliveryAddressItem[]>;
  selectAddress: (addressId: string) => Promise<boolean>;
  addItem: (input: AddCartItemInput) => Promise<CartProduct[]>;
  selectItemForCheckout: (variantId: string) => void;
  setQuantity: (id: string, delta: number) => Promise<boolean>;
  toggleSelect: (id: string) => Promise<boolean>;
  toggleSelectAll: () => Promise<boolean>;
  toggleVendorSelect: (vendorId: string) => Promise<boolean>;
  removeItem: (id: string) => Promise<boolean>;
  removeSelectedItems: () => Promise<boolean>;
  applyVoucher: (code: string, vendorId?: string) => Promise<boolean>;
}

const initialState = {
  items: [],
  detail: null,
  totalQuantity: 0,
  totalDistinctItems: 0,
  selectedCheckoutVariantId: null,
  addresses: [],
  selectedAddressId: null,
  isLoadingAddresses: false,
  addressError: null,
  isLoading: false,
  isMutating: false,
  isAdding: false,
  isBuyingNow: false,
  error: null,
  toast: null,
};
let toastCounter = 0;
let sessionGeneration = 0;
// Serialize reads and writes: an older GET must never overwrite a newer mutation.
let cartQueue: Promise<unknown> = Promise.resolve();
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const pending = cartQueue.then(work, work);
  cartQueue = pending.catch(() => undefined);
  return pending;
}
function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể cập nhật giỏ hàng. Vui lòng thử lại.';
}

export const useCartStore = create<CartStoreState>((set, get) => {
  const applyDetail = (data: CartDetail): CartProduct[] => {
    const items = parseCartItems({ data });
    set({
      detail: data,
      items,
      totalDistinctItems: data.totalDistinctItems,
      totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
      selectedAddressId: data.deliveryAddress?.id ?? null,
      error: null,
    });
    return items;
  };
  const mutate = async (
    path: string,
    method: 'PATCH' | 'PUT' | 'DELETE',
    body?: unknown,
    success?: string,
  ): Promise<boolean> => {
    if (get().isMutating || get().isAdding || get().isBuyingNow) return false;
    const generation = sessionGeneration;
    set({ isMutating: true, error: null });
    try {
      await enqueue(async () => {
        if (generation !== sessionGeneration) return;
        const response = await apiRequest<{ data: CartDetail }>(path, { method, body });
        if (generation === sessionGeneration) applyDetail(response.data);
      });
      if (generation !== sessionGeneration) return false;
      if (success) get().showToast(success);
      return true;
    } catch (error: unknown) {
      if (generation === sessionGeneration) {
        set({ error: messageFor(error) });
        get().showToast(messageFor(error), 'error');
      }
      return false;
    } finally {
      if (generation === sessionGeneration) set({ isMutating: false });
    }
  };
  return {
    ...initialState,
    showToast: (message, type = 'success') => {
      set({ toast: { id: ++toastCounter, message, type } });
    },
    hideToast: () => {
      set({ toast: null });
    },
    clearError: () => {
      set({ error: null });
    },
    reset: () => {
      sessionGeneration += 1;
      set(initialState);
    },
    fetchCart: async () => {
      const generation = sessionGeneration;
      set({ isLoading: true, error: null });
      try {
        return await enqueue(async () => {
          if (generation !== sessionGeneration) return [];
          const response = await apiRequest<{ data: CartDetail }>('/cart');
          return generation === sessionGeneration ? applyDetail(response.data) : [];
        });
      } catch (error: unknown) {
        if (generation === sessionGeneration) set({ error: messageFor(error) });
        throw error;
      } finally {
        if (generation === sessionGeneration) set({ isLoading: false });
      }
    },
    fetchAddresses: async () => {
      const generation = sessionGeneration;
      set({ isLoadingAddresses: true, addressError: null });
      try {
        const payload = await apiRequest<{
          data: components['schemas']['UserAddressResponseDto'][];
        }>('/user-addresses');
        const addresses = parseDeliveryAddresses(payload);
        if (generation !== sessionGeneration) return [];
        set({ addresses });
        const selectedId = get().selectedAddressId;
        const selected =
          addresses.find((address) => address.id === selectedId) ??
          addresses.find((address) => address.isDefault) ??
          addresses[0];
        if (selected && selected.id !== get().detail?.deliveryAddress?.id)
          await get().selectAddress(selected.id);
        return addresses;
      } catch (error: unknown) {
        if (generation === sessionGeneration) set({ addressError: messageFor(error) });
        throw error;
      } finally {
        if (generation === sessionGeneration) set({ isLoadingAddresses: false });
      }
    },
    selectAddress: (addressId) => mutate('/cart/delivery-address', 'PUT', { addressId }),
    addItem: async (input) => {
      if (get().isAdding || get().isBuyingNow || get().isMutating)
        throw new ApiError('Giỏ hàng đang cập nhật. Vui lòng thử lại.');
      const generation = sessionGeneration;
      set({ isAdding: !input.buyNow, isBuyingNow: Boolean(input.buyNow), error: null });
      try {
        const items = await enqueue(async () => {
          if (generation !== sessionGeneration) return [];
          const response = await addCartItem(input);
          return generation === sessionGeneration ? applyDetail(response.data) : [];
        });
        if (generation === sessionGeneration && !input.buyNow)
          get().showToast('Đã thêm sản phẩm vào giỏ hàng');
        return items;
      } catch (error: unknown) {
        if (generation === sessionGeneration) {
          set({ error: messageFor(error) });
          get().showToast(messageFor(error), 'error');
        }
        throw error;
      } finally {
        if (generation === sessionGeneration) set({ isAdding: false, isBuyingNow: false });
      }
    },
    // buyNow is applied by POST /cart/items, including selection of other rows.
    selectItemForCheckout: (variantId) => {
      set({ selectedCheckoutVariantId: variantId });
    },
    setQuantity: (id, delta) => {
      const target = get().items.find((item) => item.id === id);
      if (!target || target.quantity + delta < 1) return Promise.resolve(false);
      return mutate(`/cart/items/${encodeURIComponent(id)}`, 'PATCH', {
        quantity: target.quantity + delta,
      });
    },
    toggleSelect: (id) => {
      const target = get().items.find((item) => item.id === id);
      return target
        ? mutate(`/cart/items/${encodeURIComponent(id)}`, 'PATCH', { isSelected: !target.selected })
        : Promise.resolve(false);
    },
    toggleSelectAll: () =>
      mutate('/cart/selection', 'PATCH', { scope: 'ALL', isSelected: !get().detail?.allSelected }),
    toggleVendorSelect: (vendorId) => {
      const group = get().detail?.vendorGroups.find((entry) => entry.vendor.id === vendorId);
      return group
        ? mutate('/cart/selection', 'PATCH', {
            scope: 'VENDOR',
            vendorId,
            isSelected: !group.allVendorItemsSelected,
          })
        : Promise.resolve(false);
    },
    removeItem: (id) =>
      mutate(
        `/cart/items/${encodeURIComponent(id)}`,
        'DELETE',
        undefined,
        'Đã xóa sản phẩm khỏi giỏ hàng',
      ),
    removeSelectedItems: () =>
      mutate('/cart/items', 'DELETE', undefined, 'Đã xóa các sản phẩm đã chọn'),
    applyVoucher: (code, vendorId) =>
      mutate(
        vendorId
          ? `/cart/vendors/${encodeURIComponent(vendorId)}/voucher`
          : '/cart/platform-voucher',
        'PUT',
        { code: code.trim() || null },
        code.trim() ? 'Đã áp dụng mã giảm giá' : 'Đã gỡ mã giảm giá',
      ),
  };
});
