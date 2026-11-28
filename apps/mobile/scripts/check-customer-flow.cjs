const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadTs(relativePath, apiRequest) {
  const filename = path.join(__dirname, '..', relativePath);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(
    compiled,
    {
      exports,
      require: (name) =>
        name.includes('api-client')
          ? {
              apiRequest,
              ApiError: Error,
              isRecord: (v) => typeof v === 'object' && v !== null && !Array.isArray(v),
            }
          : require(name),
    },
    { filename },
  );
  return exports;
}

function cartFixture() {
  const item = (id) => ({
    id,
    variantId: `variant-${id}`,
    productName: 'Tên sản phẩm rất dài',
    variantName: 'Hộp 200g',
    unitPriceMinor: 20000,
    originalUnitPriceMinor: 25000,
    thumbnailUrl: null,
    quantity: 2,
    isSelected: true,
    stockQuantity: 3,
    availabilityStatus: 'AVAILABLE',
    sku: `SKU-${id}`,
    productSummary: 'Mô tả từ backend',
  });
  return {
    id: 'cart',
    totalDistinctItems: 2,
    deliveryAddress: null,
    allSelected: true,
    vendorGroups: ['a', 'b'].map((id) => ({
      vendor: { id, name: 'Hai HTX trùng tên', slug: id },
      allVendorItemsSelected: true,
      items: [item(id)],
      subOrderQuote: { estimatedShippingFeeMinor: 12345, appliedVendorVoucher: null },
    })),
    summary: {
      rawMerchandiseSubtotalMinor: 80000,
      totalShippingFeeMinor: 24690,
      totalDiscountMinor: 12000,
      totalPayableMinor: 92690,
      canCheckout: true,
    },
  };
}

async function main() {
  let server = cartFixture();
  let failure;
  const calls = [];
  let deferred;
  const { useCartStore: store } = loadTs('src/entities/cart/store.ts', async (url, options) => {
    calls.push({ url, options });
    if (failure) throw failure;
    if (deferred) return deferred;
    return { data: server };
  });
  await store.getState().fetchCart();
  assert.equal(store.getState().items[0].vendorName, 'Hai HTX trùng tên');
  assert.equal(store.getState().items[0].vendorId, 'a');
  assert.equal(store.getState().items[0].description, 'Mô tả từ backend');
  assert.equal(store.getState().detail.summary.totalPayableMinor, 92690);

  await store.getState().toggleVendorSelect('b');
  assert.equal(calls.at(-1).url, '/cart/selection');
  assert.equal(calls.at(-1).options.body.vendorId, 'b');
  assert.equal(calls.at(-1).options.body.scope, 'VENDOR');
  assert.equal(calls.at(-1).options.body.isSelected, false);

  await store.getState().applyVoucher(' VALID ', 'a');
  assert.equal(calls.at(-1).url, '/cart/vendors/a/voucher');
  assert.equal(calls.at(-1).options.body.code, 'VALID');
  await store.getState().applyVoucher('');
  assert.equal(calls.at(-1).options.body.code, null);

  failure = new Error('Số lượng vượt tồn kho');
  assert.equal(await store.getState().setQuantity('a', 1), false);
  assert.equal(
    store.getState().items[0].quantity,
    2,
    'Rejected mutation cannot change displayed quantity',
  );
  assert.equal(store.getState().toast.type, 'error');
  assert.equal(await store.getState().removeItem('a'), false);
  assert.equal(
    store.getState().items.length,
    2,
    'Network failure must retain server-confirmed items',
  );
  assert.equal(await store.getState().applyVoucher('BAD'), false);
  assert.equal(store.getState().detail.summary.totalPayableMinor, 92690);
  failure = undefined;

  server = { ...cartFixture(), totalDistinctItems: 0, vendorGroups: [] };
  await store.getState().fetchCart();
  assert.equal(store.getState().items.length, 0, 'Empty response clears stale products');
  assert.equal(store.getState().totalQuantity, 0);
  await store.getState().removeSelectedItems();
  assert.equal(calls.at(-1).url, '/cart/items');
  assert.equal(calls.at(-1).options.method, 'DELETE');

  server = cartFixture();
  await store.getState().addItem({ variantId: 'variant-a', quantity: 1, buyNow: true });
  assert.equal(calls.at(-1).options.body.buyNow, true);
  assert.equal(
    store.getState().items[0].quantity,
    2,
    'Do not add twice to the authoritative POST response',
  );
  let resolve;
  deferred = new Promise((done) => {
    resolve = done;
  });
  const pending = store.getState().fetchCart();
  await Promise.resolve();
  store.getState().reset();
  resolve({ data: cartFixture() });
  await pending;
  assert.equal(
    store.getState().items.length,
    0,
    'Previous session response must not leak into the new session',
  );

  const orderCalls = [];
  const orders = loadTs('src/services/orders.ts', async (url, options) => {
    orderCalls.push({ url, options });
    return { data: { orderCode: 'ORDER-1' } };
  });
  const input = {
    addressId: 'address-1',
    paymentMethod: 'VIETQR',
    idempotencyKey: 'stable-retry-key',
  };
  await orders.placeOrder(input);
  await orders.placeOrder(input);
  assert.equal(
    orderCalls[0].options.headers['Idempotency-Key'],
    orderCalls[1].options.headers['Idempotency-Key'],
  );
  assert.equal(orderCalls[0].options.body.idempotencyKey, input.idempotencyKey);
  const baseOrder = { subOrders: [], stateHistory: [] };
  assert.equal(orders.orderPackages(baseOrder).length, 0, 'No sample packages for an empty order');
  const packages = orders.orderPackages({
    ...baseOrder,
    subOrders: [
      {
        id: 'sub',
        vendorName: 'Vendor thật',
        status: 'CANCELLED',
        escrowStatus: 'REFUNDED',
        shipment: null,
        items: [{ productNameSnapshot: 'Tên snapshot', quantity: 3, thumbnailUrlSnapshot: null }],
      },
    ],
    stateHistory: [
      { id: 'event', subOrderId: 'sub', toStatus: 'CANCELLED', createdAt: '2026-11-06T00:00:00Z' },
    ],
  });
  assert.equal(packages[0].productName, 'Tên snapshot (x3)');
  assert.equal(packages[0].status, 'Đã hủy');
  assert.equal(packages[0].img, null);
  assert.equal(packages[0].history[0].label, 'Đã hủy');
  console.log(
    'PASS: cart API mapping, authoritative empty/POST responses, vendor IDs, vouchers, stock/network failures, session isolation, checkout idempotency header and real order snapshots.',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
