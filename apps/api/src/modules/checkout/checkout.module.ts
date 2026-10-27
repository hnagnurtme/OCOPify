import { Module } from '@nestjs/common';

import { CartModule } from '@/modules/cart/index.js';
import { PaymentsModule } from '@/modules/payments/index.js';

import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { OrderExpirationWorker } from './order-expiration.worker.js';
import { OutboxWorkerService } from './outbox-worker.service.js';
import { PaymentWebhookController } from './payment-webhook.controller.js';
import { PaymentWebhookService } from './payment-webhook.service.js';

@Module({
  imports: [CartModule, PaymentsModule],
  controllers: [CheckoutController, PaymentWebhookController],
  providers: [OutboxWorkerService, PaymentWebhookService, OrderExpirationWorker, CheckoutService],
  exports: [CheckoutService, PaymentWebhookService, OutboxWorkerService],
})
export class CheckoutModule {}
