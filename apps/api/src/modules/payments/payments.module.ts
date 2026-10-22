import { Module } from '@nestjs/common';

import { FinancialLedgerService } from './ledger/financial-ledger.service.js';
import { PAYMENT_GATEWAY_ADAPTERS, type PaymentGatewayPort } from './ports/payment-gateway.port.js';
import { MomoGatewayAdapter } from './providers/momo/momo-gateway.adapter.js';
import { PayosGatewayAdapter } from './providers/payos/payos-gateway.adapter.js';
import { VnpayGatewayAdapter } from './providers/vnpay/vnpay-gateway.adapter.js';
import { PaymentGatewayRegistry } from './registry/payment-gateway.registry.js';

@Module({
  providers: [
    PayosGatewayAdapter,
    VnpayGatewayAdapter,
    MomoGatewayAdapter,
    {
      provide: PAYMENT_GATEWAY_ADAPTERS,
      useFactory: (
        payos: PayosGatewayAdapter,
        vnpay: VnpayGatewayAdapter,
        momo: MomoGatewayAdapter,
      ): readonly PaymentGatewayPort[] => [payos, vnpay, momo],
      inject: [PayosGatewayAdapter, VnpayGatewayAdapter, MomoGatewayAdapter],
    },
    PaymentGatewayRegistry,
    FinancialLedgerService,
  ],
  exports: [PaymentGatewayRegistry, FinancialLedgerService],
})
export class PaymentsModule {}
