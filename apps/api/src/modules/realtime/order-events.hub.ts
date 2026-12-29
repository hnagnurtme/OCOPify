import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Subject, finalize, type Observable } from 'rxjs';

import {
  isRecipient,
  type OrderEvent,
  type OrderStreamMessage,
  type RealtimeViewer,
} from './order-event.js';

export interface OrderStream {
  /** Completes when the stream is closed; unsubscribing from it closes the stream. */
  messages$: Observable<OrderStreamMessage>;
  close(): void;
}

interface Subscriber {
  viewer: RealtimeViewer;
  subject: Subject<OrderStreamMessage>;
}

/** The open streams of this process. Each API instance serves only its own. */
@Injectable()
export class OrderEventsHub implements OnModuleDestroy {
  private readonly subscribers = new Set<Subscriber>();
  private isShuttingDown = false;

  get streamCount(): number {
    return this.subscribers.size;
  }

  subscribe(viewer: RealtimeViewer): OrderStream {
    const subscriber: Subscriber = { viewer, subject: new Subject() };
    const close = (): void => {
      this.subscribers.delete(subscriber);
      subscriber.subject.complete();
    };

    if (this.isShuttingDown) close();
    else this.subscribers.add(subscriber);

    return { messages$: subscriber.subject.pipe(finalize(close)), close };
  }

  publish(event: OrderEvent): void {
    const message: OrderStreamMessage = {
      type: 'order.changed',
      orderId: event.orderId,
      subOrderId: event.subOrderId,
    };
    for (const { viewer, subject } of this.subscribers) {
      if (isRecipient(event, viewer)) subject.next(message);
    }
  }

  /** Signals may have been lost: every viewer refetches. */
  broadcastResync(): void {
    for (const { subject } of this.subscribers) subject.next({ type: 'resync' });
  }

  closeAll(): void {
    const open = [...this.subscribers];
    this.subscribers.clear();
    for (const { subject } of open) subject.complete();
  }

  /** Runs before the HTTP server closes, so open streams do not stall a deploy. */
  onModuleDestroy(): void {
    this.isShuttingDown = true;
    this.closeAll();
  }
}
