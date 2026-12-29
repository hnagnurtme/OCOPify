/**
 * Prefix `CheckoutService.cancelOrder` writes into `sub_orders.cancel_reason`
 * while a buyer's cancellation request waits for the shop. It is the only
 * marker of a pending request, so nothing else may write it.
 */
export const BUYER_CANCEL_REQUEST_PREFIX = '[YÊU CẦU HỦY]';
