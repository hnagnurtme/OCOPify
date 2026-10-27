import type { components } from '@repo/api-contract';

export type PlaceOrderDto = components['schemas']['PlaceOrderDto'];
export type OrderDetailResponse = components['schemas']['OrderDetailResponseDto'];
export type OrderListItemResponse = components['schemas']['OrderListItemResponseDto'];
export type SwitchPaymentMethodDto = components['schemas']['SwitchPaymentMethodDto'];
export type CancelOrderDto = components['schemas']['CancelOrderDto'];
export type OrderStatementDisputeResponse =
  components['schemas']['OrderStatementDisputeResponseDto'];

export type SubOrderPackage = OrderDetailResponse['subOrders'][number];
export type SubOrderItem = SubOrderPackage['items'][number];
export type OrderTimelineItem = OrderDetailResponse['stateHistory'][number];
export type ActivePaymentInfo = NonNullable<OrderDetailResponse['activePayment']>;
export type LedgerEntryItem = OrderStatementDisputeResponse['ledgerEntries'][number];
