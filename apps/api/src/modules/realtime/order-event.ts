import { z } from 'zod';

/** Channel the triggers of migration 0054 notify on. */
export const ORDER_EVENTS_CHANNEL = 'order_events';

const id = z.string().uuid().nullable();

const orderEventSchema = z.object({
  table: z.enum(['orders', 'sub_orders', 'shipments', 'disputes']),
  orderId: id,
  subOrderId: id,
  buyerId: id,
  vendorId: id,
});

/** What a trigger sends. `null` is a column the changed table does not have. */
export type OrderEventPayload = z.infer<typeof orderEventSchema>;

/** A payload with its order resolved, ready to be matched against viewers. */
export type OrderEvent = OrderEventPayload & { orderId: string };

/** One open stream's identity. Built from the verified `AuthContext`, never from a query. */
export interface RealtimeViewer {
  userId: string;
  /** The shop the session is acting for. */
  vendorId?: string | undefined;
  /** An admin whose CASL ability covers every order or dispute. */
  seesAll: boolean;
}

/**
 * Everything a browser is told: a signal to refetch over REST, where RLS decides
 * what it may read. No status, money, names or owner ids.
 */
export type OrderStreamMessage =
  { type: 'order.changed'; orderId: string; subOrderId: string | null } | { type: 'resync' };

export function parseOrderEvent(raw: string | undefined): OrderEventPayload | undefined {
  if (raw === undefined) return undefined;
  try {
    const result = orderEventSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

export function isRecipient(event: OrderEvent, viewer: RealtimeViewer): boolean {
  if (viewer.seesAll) return true;
  if (event.buyerId === viewer.userId) return true;
  return event.vendorId !== null && event.vendorId === viewer.vendorId;
}
