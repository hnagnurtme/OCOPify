/// <reference types="node" />

import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';

import { useCartStore } from '@/entities/cart/store';
import { guestSession } from '@/lib/storage/guest-session';
import { ApiError } from '@/services/api-client';

const variantId = '22222222-2222-4222-8222-222222222222';
const previousBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;

function cartResponse(quantity = 2, price = 95000) {
  return {
    data: {
      vendorGroups: [
        {
          vendor: { id: 'vendor-1', name: 'HTX từ API' },
          items: [
            {
              id: 'cart-product-1',
              variantId,
              productName: 'Sản phẩm từ API',
              variantName: 'Túi 1kg',
              unitPriceMinor: price,
              originalUnitPriceMinor: null,
              quantity,
              thumbnailUrl: null,
              isSelected: true,
            },
          ],
        },
      ],
      selectedTotalQuantity: quantity,
      deliveryAddress: null,
      summary: {
        totalShippingFeeMinor: 28000,
        totalDiscountMinor: 0,
        totalPayableMinor: price * quantity + 28000,
      },
    },
  };
}

beforeEach(() => {
  mock.method(guestSession, 'getId', async () => '11111111-1111-4111-8111-111111111111');
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test/api/v1';
  useCartStore.setState(useCartStore.getInitialState(), true);
});

afterEach(() => {
  mock.restoreAll();
  if (previousBaseUrl === undefined) delete process.env.EXPO_PUBLIC_API_BASE_URL;
  else process.env.EXPO_PUBLIC_API_BASE_URL = previousBaseUrl;
});

test('thêm giỏ POST đúng biến thể, số lượng và JWT; state lấy giá/số lượng từ server', async () => {
  const request = mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'http://api.test/api/v1/cart/items');
    assert.equal(options.method, 'POST');
    assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer test-access-token');
    assert.equal(new Headers(options.headers).get('x-client-type'), 'mobile');
    assert.equal(
      new Headers(options.headers).get('X-Session-Id'),
      '11111111-1111-4111-8111-111111111111',
    );
    assert.deepEqual(JSON.parse(String(options.body)), { variantId, quantity: 2, buyNow: false });
    return Response.json(cartResponse(3, 90000));
  });

  await useCartStore.getState().addVariant(variantId, 2, 'test-access-token');
  const state = useCartStore.getState();
  assert.equal(request.mock.callCount(), 1);
  assert.equal(state.items[0]?.quantity, 3);
  assert.equal(state.items[0]?.price, 90000);
  assert.equal(state.totalPayable, 298000);
  assert.equal(state.isLoading, false);
  assert.equal(state.errorMessage, null);
});

test('mua ngay gửi buyNow và giữ nguyên lựa chọn do Backend trả về', async () => {
  mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.deepEqual(JSON.parse(String(options.body)), { variantId, quantity: 2, buyNow: true });
    const response = cartResponse();
    response.data.vendorGroups[0]?.items.push({
      id: 'previous-product',
      variantId: 'another-variant',
      productName: 'Sản phẩm đã có',
      variantName: 'Túi 500g',
      unitPriceMinor: 10000,
      originalUnitPriceMinor: null,
      quantity: 4,
      thumbnailUrl: null,
      isSelected: false,
    });
    return Response.json(response);
  });
  await useCartStore.getState().addVariant(variantId, 2, 'test-access-token', true);
  assert.deepEqual(
    useCartStore
      .getState()
      .items.filter((item) => item.isSelected)
      .map((item) => item.variantId),
    [variantId],
  );
  assert.equal(useCartStore.getState().items.length, 2);
});

test('không cập nhật lạc quan hoặc resolve trước khi API trả về', async () => {
  const response = Promise.withResolvers<Response>();
  mock.method(globalThis, 'fetch', () => response.promise);
  const purchase = useCartStore.getState().addVariant(variantId, 2);
  assert.equal(useCartStore.getState().isLoading, true);
  assert.deepEqual(useCartStore.getState().items, []);
  response.resolve(Response.json(cartResponse()));
  await purchase;
  assert.equal(useCartStore.getState().items[0]?.variantId, variantId);
  assert.equal(useCartStore.getState().isLoading, false);
});

test('lỗi API được reject để màn hình không điều hướng; giữ giỏ trước đó', async () => {
  mock.method(globalThis, 'fetch', async () => Response.json(cartResponse()));
  await useCartStore.getState().addVariant(variantId, 2);
  const itemsBefore = useCartStore.getState().items;
  mock.restoreAll();
  mock.method(guestSession, 'getId', async () => '11111111-1111-4111-8111-111111111111');
  mock.method(globalThis, 'fetch', async () =>
    Response.json({ detail: 'Sản phẩm đã hết hàng' }, { status: 400 }),
  );

  await assert.rejects(
    useCartStore.getState().addVariant(variantId, 2, undefined, true),
    (error: unknown) => error instanceof ApiError && error.status === 400,
  );
  assert.equal(useCartStore.getState().items, itemsBefore);
  assert.equal(useCartStore.getState().errorMessage, 'Sản phẩm đã hết hàng');
  assert.equal(useCartStore.getState().isLoading, false);
});

test('phản hồi 200 nhưng giỏ rỗng không được coi là mua ngay thành công', async () => {
  const response = cartResponse();
  response.data.vendorGroups = [];
  mock.method(globalThis, 'fetch', async () => Response.json(response));
  await assert.rejects(
    useCartStore.getState().addVariant(variantId, 2, undefined, true),
    /chưa xác nhận sản phẩm/,
  );
  assert.deepEqual(useCartStore.getState().items, []);
  assert.equal(useCartStore.getState().isLoading, false);
});

test('mất mạng không thêm dữ liệu cục bộ và có thể thử lại', async () => {
  mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Network request failed');
  });
  await assert.rejects(
    useCartStore.getState().addVariant(variantId, 2),
    /Không thể kết nối máy chủ/,
  );
  assert.deepEqual(useCartStore.getState().items, []);
  assert.equal(useCartStore.getState().isLoading, false);
  mock.restoreAll();
  mock.method(guestSession, 'getId', async () => '11111111-1111-4111-8111-111111111111');
  mock.method(globalThis, 'fetch', async () => Response.json(cartResponse()));
  await useCartStore.getState().addVariant(variantId, 2);
  assert.equal(useCartStore.getState().errorMessage, null);
  assert.equal(useCartStore.getState().items.length, 1);
});
