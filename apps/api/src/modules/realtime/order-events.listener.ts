import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { PinoLogger } from 'nestjs-pino';

import { AppConfig } from '@/config/index.js';
import { subOrders } from '@/core/database/schema/sub-orders.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  LISTEN_CLIENT_FACTORY,
  type ListenClient,
  type ListenClientFactory,
} from './listen-client.js';
import {
  ORDER_EVENTS_CHANNEL,
  parseOrderEvent,
  type OrderEvent,
  type OrderEventPayload,
} from './order-event.js';
import { OrderEventsHub } from './order-events.hub.js';

export const RECONNECT_BASE_DELAY_MS = 1_000;
export const RECONNECT_MAX_DELAY_MS = 30_000;
/** How often the stream figures are logged (docs/feature/order-lifecycle.md §15). */
export const REPORT_INTERVAL_MS = 60_000;
/** `msg` of that line; `infra/alloy/rules/ocopify-logs.rules.yaml` matches on it. */
export const REPORT_MESSAGE = 'Order stream metrics';

const LOOKUP_REASON = 'realtime:resolve-recipients';

/** Feeds the hub from Postgres `NOTIFY`, reconnecting for as long as the app runs. */
@Injectable()
export class OrderEventsListener implements OnModuleInit, OnModuleDestroy {
  private client: ListenClient | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private hasMissedEvents = false;
  private isStopped = false;
  private reportTimer: ReturnType<typeof setInterval> | null = null;
  /** When the LISTEN session was lost; `null` while it is up. */
  private downSince: number | null = null;
  private events = 0;
  private reconnects = 0;

  constructor(
    @Inject(LISTEN_CLIENT_FACTORY) private readonly createClient: ListenClientFactory,
    @Inject(OrderEventsHub) private readonly hub: OrderEventsHub,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(AppConfig) private readonly config: AppConfig,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OrderEventsListener.name);
  }

  /** Not awaited: a database that is down must not stop the API from starting. */
  onModuleInit(): void {
    if (!this.config.realtimeEnabled) return;
    // Down until the first LISTEN succeeds, so a database that never answers alerts too.
    this.downSince = Date.now();
    this.reportTimer = setInterval(() => {
      this.report();
    }, REPORT_INTERVAL_MS);
    this.reportTimer.unref();
    void this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    this.isStopped = true;
    if (this.reportTimer !== null) clearInterval(this.reportTimer);
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const client = this.client;
    this.client = null;
    if (client !== null) await this.discard(client);
  }

  private async connect(): Promise<void> {
    const client = this.createClient();
    this.client = client;
    // Without an 'error' listener a dropped connection would kill the process.
    client.on('error', (error) => {
      this.handleDrop(client, error);
    });
    client.on('end', () => {
      this.handleDrop(client);
    });
    client.on('notification', (message) => {
      void this.handleNotification(message.payload);
    });

    try {
      await client.connect();
      await client.query(`LISTEN ${ORDER_EVENTS_CHANNEL}`);
    } catch (error) {
      this.handleDrop(client, error);
      return;
    }

    if (this.client !== client) return;
    this.failures = 0;
    this.downSince = null;
    if (this.hasMissedEvents) {
      this.reconnects += 1;
      this.hub.broadcastResync();
    }
    this.hasMissedEvents = false;
  }

  /**
   * The API has no metrics pipeline (DR-0059: metrics come from spans), so the
   * figures go to the log and Loki rules alert on them.
   */
  private report(): void {
    const realtime = {
      openStreams: this.hub.streamCount,
      eventsPerMinute: this.events,
      listenerReconnects: this.reconnects,
      listenerDownSeconds:
        this.downSince === null ? 0 : Math.round((Date.now() - this.downSince) / 1000),
    };
    this.events = 0;
    // `warn` while down, so a raised LOG_LEVEL cannot silence the alert.
    if (this.downSince === null) this.logger.info({ realtime }, REPORT_MESSAGE);
    else this.logger.warn({ realtime }, REPORT_MESSAGE);
  }

  private handleDrop(client: ListenClient, error?: unknown): void {
    // 'error', 'end' and a rejected connect can all report the same loss.
    if (this.isStopped || this.client !== client) return;
    this.client = null;
    this.hasMissedEvents = true;
    this.downSince ??= Date.now();
    void this.discard(client);

    const delayMs = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** this.failures, RECONNECT_MAX_DELAY_MS);
    this.failures += 1;
    this.logger.warn({ err: error, delayMs }, 'Order event listener disconnected');
    this.retryTimer = setTimeout(() => {
      void this.connect();
    }, delayMs);
    this.retryTimer.unref();
  }

  private async discard(client: ListenClient): Promise<void> {
    try {
      await client.end();
    } catch (error) {
      this.logger.debug({ err: error }, 'Closing the order event connection failed');
    }
  }

  private async handleNotification(raw: string | undefined): Promise<void> {
    const payload = parseOrderEvent(raw);
    if (payload === undefined) {
      this.logger.warn('Dropped a malformed order event');
      return;
    }

    this.events += 1;
    try {
      const event = await this.resolve(payload);
      if (event !== undefined) this.hub.publish(event);
    } catch (error) {
      // The web app's fallback polling covers a signal lost here.
      this.logger.error({ err: error, table: payload.table }, 'Could not deliver an order event');
    }
  }

  /**
   * Fills in what the changed table does not carry (`shipments` has no buyer,
   * `disputes` no order). Read here and not in the trigger, which would run
   * under the writer's RLS.
   */
  private async resolve(payload: OrderEventPayload): Promise<OrderEvent | undefined> {
    const { orderId, buyerId, subOrderId } = payload;
    if (orderId !== null && buyerId !== null) return { ...payload, orderId };
    // An `orders` row has both ids, so only the child tables reach the lookup.
    if (subOrderId === null) return undefined;

    const [row] = await this.txManager.runAsAdmin(LOOKUP_REASON, (tx) =>
      tx
        .select({ orderId: subOrders.orderId, buyerId: subOrders.buyerId })
        .from(subOrders)
        .where(eq(subOrders.id, subOrderId))
        .limit(1),
    );

    return row === undefined ? undefined : { ...payload, ...row };
  }
}
