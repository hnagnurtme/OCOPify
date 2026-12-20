import { create } from 'zustand';

import {
  addCartItem,
  getCart,
  removeCartItem,
  toggleCartSelection,
  updateCartItem,
} from '@/services/cart';

export interface CartItem {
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

export interface CartVendorGroup {
  vendorId: string;
  vendorName: string;
  items: CartItem[];
}

interface CartState {
  items: CartItem[];
  shippingFee: number;
  discount: number;
  totalPayable: number;
  deliveryAddress: {
    recipientName: string;
    recipientPhone: string;
    fullAddressText: string;
  } | null;
  isLoading: boolean;
  errorMessage: string | null;
  hydrate: (accessToken?: string) => Promise<void>;
  addVariant: (
    variantId: string,
    quantity: number,
    accessToken?: string,
    buyNow?: boolean,
  ) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number, accessToken?: string) => Promise<void>;
  removeItem: (itemId: string, accessToken?: string) => Promise<void>;
  toggleItem: (itemId: string, accessToken?: string) => Promise<void>;
  toggleAll: (isSelected: boolean, accessToken?: string) => Promise<void>;
  toggleVendor: (vendorId: string, isSelected: boolean, accessToken?: string) => Promise<void>;
}

export const useCartStore = create<CartState>((set, get) => {
  const applyCart = (detail: {
    items: CartItem[];
    shippingFee: number;
    discount: number;
    totalPayable: number;
    deliveryAddress: CartState['deliveryAddress'];
  }): void =>
    set({
      items: detail.items,
      shippingFee: detail.shippingFee,
      discount: detail.discount,
      totalPayable: detail.totalPayable,
      deliveryAddress: detail.deliveryAddress,
      errorMessage: null,
      isLoading: false,
    });
  const fail = (error: unknown, fallback: string): void =>
    set({ isLoading: false, errorMessage: error instanceof Error ? error.message : fallback });
  return {
    items: [],
    shippingFee: 0,
    discount: 0,
    totalPayable: 0,
    deliveryAddress: null,
    isLoading: false,
    errorMessage: null,
    hydrate: async (accessToken) => {
      set({ isLoading: true, errorMessage: null });
      try {
        applyCart(await getCart(accessToken));
      } catch (error: unknown) {
        fail(error, 'Không thể tải giỏ hàng.');
      }
    },
    addVariant: async (variantId, quantity, accessToken, buyNow = false) => {
      set({ isLoading: true, errorMessage: null });
      try {
        applyCart(await addCartItem(variantId, quantity, accessToken, buyNow));
      } catch (error: unknown) {
        fail(error, 'Không thể thêm sản phẩm.');
        throw error;
      }
    },
    updateQuantity: async (itemId, quantity, accessToken) => {
      if (quantity < 1) return get().removeItem(itemId, accessToken);
      try {
        applyCart(await updateCartItem(itemId, { quantity }, accessToken));
      } catch (error: unknown) {
        fail(error, 'Không thể cập nhật số lượng.');
      }
    },
    removeItem: async (itemId, accessToken) => {
      try {
        applyCart(await removeCartItem(itemId, accessToken));
      } catch (error: unknown) {
        fail(error, 'Không thể xóa sản phẩm.');
      }
    },
    toggleItem: async (itemId, accessToken) => {
      const item = get().items.find((entry) => entry.id === itemId);
      if (item === undefined) return;
      try {
        applyCart(await updateCartItem(itemId, { isSelected: !item.isSelected }, accessToken));
      } catch (error: unknown) {
        fail(error, 'Không thể cập nhật lựa chọn.');
      }
    },
    toggleAll: async (isSelected, accessToken) => {
      try {
        applyCart(await toggleCartSelection(isSelected, accessToken));
      } catch (error: unknown) {
        fail(error, 'Không thể cập nhật lựa chọn.');
      }
    },
    toggleVendor: async (vendorId, isSelected, accessToken) => {
      try {
        applyCart(await toggleCartSelection(isSelected, accessToken, vendorId));
      } catch (error: unknown) {
        fail(error, 'Không thể cập nhật lựa chọn.');
      }
    },
  };
});

export function selectCartTotal(items: CartItem[]): number {
  return items.reduce(
    (total, item) => (item.isSelected ? total + item.price * item.quantity : total),
    0,
  );
}

export function selectCartCount(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.quantity, 0);
}

export function groupCartItems(items: CartItem[]): CartVendorGroup[] {
  return items.reduce<CartVendorGroup[]>((groups, item) => {
    const groupIndex = groups.findIndex((entry) => entry.vendorId === item.vendorId);
    if (groupIndex >= 0)
      return groups.map((group, index) =>
        index === groupIndex ? { ...group, items: [...group.items, item] } : group,
      );
    return [...groups, { vendorId: item.vendorId, vendorName: item.vendorName, items: [item] }];
  }, []);
}
