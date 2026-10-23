import { Module } from '@nestjs/common';

import { FinancialLedgerService } from './ledger/financial-ledger.service.js';
import { PAYMENT_GATEWAY_ADAPTERS, type PaymentGatewayPort } from './ports/payment-gateway.port.js';
import { PayosGatewayAdapter } from './providers/payos/payos-gateway.adapter.js';
import { VnpayGatewayAdapter } from './providers/vnpay/vnpay-gateway.adapter.js';
import { ZalopayGatewayAdapter } from './providers/zalopay/zalopay-gateway.adapter.js';
import { PaymentGatewayRegistry } from './registry/payment-gateway.registry.js';

@Module({
  providers: [
    PayosGatewayAdapter,
    VnpayGatewayAdapter,
    ZalopayGatewayAdapter,
    {
      provide: PAYMENT_GATEWAY_ADAPTERS,
      useFactory: (
        payos: PayosGatewayAdapter,
        vnpay: VnpayGatewayAdapter,
        zalopay: ZalopayGatewayAdapter,
      ): readonly PaymentGatewayPort[] => [payos, vnpay, zalopay],
      inject: [PayosGatewayAdapter, VnpayGatewayAdapter, ZalopayGatewayAdapter],
    },
    PaymentGatewayRegistry,
    FinancialLedgerService,
  ],
  exports: [PaymentGatewayRegistry, FinancialLedgerService],
})
export class PaymentsModule {}
