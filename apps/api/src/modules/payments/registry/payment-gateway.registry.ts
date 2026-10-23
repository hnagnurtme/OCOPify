import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import type {
  CheckoutPaymentMethodCode,
  PaymentProviderCode,
} from '@/core/database/schema/index.js';
import {
  PAYMENT_GATEWAY_ADAPTERS,
  type PaymentGatewayPort,
} from '@/modules/payments/ports/payment-gateway.port.js';

const METHOD_TO_PROVIDER_MAP: Readonly<Record<CheckoutPaymentMethodCode, PaymentProviderCode>> = {
  VIETQR: 'PAYOS',
  VNPAY: 'VNPAY',
  MOMO: 'MOMO',
  ZALOPAY: 'ZALOPAY',
};

@Injectable()
export class PaymentGatewayRegistry {
  private readonly byProvider = new Map<PaymentProviderCode, PaymentGatewayPort>();
  private readonly byMethod = new Map<CheckoutPaymentMethodCode, PaymentGatewayPort>();

  constructor(
    @Inject(PAYMENT_GATEWAY_ADAPTERS)
    adapters: readonly PaymentGatewayPort[],
  ) {
    for (const adapter of adapters) {
      this.byProvider.set(adapter.providerCode, adapter);
      for (const method of adapter.supportedMethods) {
        this.byMethod.set(method, adapter);
      }
    }
  }

  resolveProviderCode(method: CheckoutPaymentMethodCode): PaymentProviderCode {
    return METHOD_TO_PROVIDER_MAP[method];
  }

  getAdapterByMethod(method: CheckoutPaymentMethodCode): PaymentGatewayPort {
    const adapter = this.byMethod.get(method);
    if (!adapter) {
      throw new BadRequestException(
        `Phương thức thanh toán "${method}" hiện đang được bảo trì hoặc chưa kích hoạt. Vui lòng chọn phương thức Quét mã VietQR (PayOS).`,
      );
    }
    return adapter;
  }

  getAdapterByProvider(provider: PaymentProviderCode): PaymentGatewayPort {
    const adapter = this.byProvider.get(provider);
    if (!adapter) {
      throw new BadRequestException(
        `Không tìm thấy cổng thanh toán tương ứng với nhà cung cấp "${provider}".`,
      );
    }
    return adapter;
  }

  getSupportedMethodCodes(): CheckoutPaymentMethodCode[] {
    return Array.from(this.byMethod.keys());
  }
}
