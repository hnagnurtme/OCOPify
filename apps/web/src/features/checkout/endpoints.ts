import type { paths } from '@repo/api-contract';

export const CHECKOUT_ENDPOINTS = {
  CHECKOUT: '/api/v1/checkout',
  MY_ORDERS: '/api/v1/orders',
  ORDER_DETAIL: '/api/v1/orders/{orderCode}',
  VERIFY_PAYMENT: '/api/v1/orders/{orderCode}/verify-payment',
  DEV_CONFIRM_PAYMENT: '/api/v1/orders/{orderCode}/dev-confirm-payment',
  SWITCH_PAYMENT_METHOD: '/api/v1/orders/{orderCode}/switch-payment-method',
  CANCEL_ORDER: '/api/v1/orders/{orderCode}/cancel',
  CONFIRM_DELIVERY: '/api/v1/orders/sub-orders/{subOrderId}/confirm-delivery',
  ORDER_STATEMENT: '/api/v1/orders/{orderCode}/statement',
  PAYMENT_WEBHOOK: '/api/v1/webhooks/payments/{provider}',
} as const satisfies Record<string, keyof paths>;
