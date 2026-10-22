import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { ClientInfoParam, NoEnvelope, Public, type ClientInfo } from '@/common/index.js';

import { PaymentWebhookService } from './payment-webhook.service.js';

export interface GatewayRawWebhookAck {
  RspCode?: string;
  Message?: string;
  resultCode?: number;
  message?: string;
  code: string;
  desc: string;
  success: boolean;
  status: string;
  orderCode: string | null;
}

@ApiTags('Payment Webhooks')
@Public()
@Controller('webhooks/payments')
export class PaymentWebhookController {
  private readonly logger = new Logger(PaymentWebhookController.name);

  constructor(private readonly webhookService: PaymentWebhookService) {}

  @Get(':provider')
  @HttpCode(HttpStatus.OK)
  @NoEnvelope()
  @ApiOperation({
    summary: 'Endpoint nhận Webhook IPN GET từ VNPay / MoMo (Trả JSON phẳng chuẩn RspCode)',
  })
  async receiveWebhookGet(
    @Param('provider') provider: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | undefined>,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<GatewayRawWebhookAck> {
    return this.processWebhookRequest(provider, headers, query, {}, clientInfo);
  }

  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  @NoEnvelope()
  @ApiOperation({
    summary:
      'Endpoint nhận Webhook IPN POST từ PayOS / VNPay / MoMo / ZaloPay (Trả JSON phẳng không bọc envelope để tương thích chuẩn PayOS)',
  })
  async receiveWebhookPost(
    @Param('provider') provider: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Query() query: Record<string, string | undefined>,
    @Body() body: Record<string, unknown>,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<GatewayRawWebhookAck> {
    return this.processWebhookRequest(provider, headers, query, body, clientInfo);
  }

  private async processWebhookRequest(
    provider: string,
    headers: Record<string, string | string[] | undefined>,
    query: Record<string, string | undefined>,
    body: Record<string, unknown>,
    clientInfo: ClientInfo,
  ): Promise<GatewayRawWebhookAck> {
    const normalized = provider.trim().toLowerCase();
    const isVnpay = normalized === 'vnpay';
    const isMomo = normalized === 'momo';

    try {
      const result = await this.webhookService.handleIncomingWebhook(
        provider,
        {
          headers,
          query,
          body,
        },
        clientInfo.ipAddress,
        clientInfo.userAgent,
      );

      return {
        RspCode: '00',
        Message: 'Confirm Success',
        resultCode: 0,
        message: 'Thành công',
        code: '00',
        desc: 'success',
        success: result.acknowledged,
        status: result.status,
        orderCode: result.orderCode,
      };
    } catch (err) {
      if (isMomo) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`MoMo Webhook processing error: ${errorMsg}`);

        if (errorMsg.includes('Chữ ký') || errorMsg.includes('Signature')) {
          return {
            resultCode: 97,
            message: 'Chữ ký không hợp lệ',
            code: '97',
            desc: 'Invalid Checksum',
            success: false,
            status: 'INVALID_SIGNATURE',
            orderCode: null,
          };
        }

        return {
          resultCode: 99,
          message: errorMsg,
          code: '99',
          desc: errorMsg,
          success: false,
          status: 'ERROR',
          orderCode: null,
        };
      }

      if (isVnpay) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`VNPay Webhook processing error: ${errorMsg}`);

        if (errorMsg.includes('Code 97') || errorMsg.includes('Chữ ký')) {
          return {
            RspCode: '97',
            Message: 'Invalid Checksum',
            code: '97',
            desc: 'Invalid Checksum',
            success: false,
            status: 'INVALID_SIGNATURE',
            orderCode: null,
          };
        }
        if (errorMsg.includes('Không tìm thấy đơn hàng')) {
          return {
            RspCode: '01',
            Message: 'Order not found',
            code: '01',
            desc: 'Order not found',
            success: false,
            status: 'ORDER_NOT_FOUND',
            orderCode: null,
          };
        }
        if (errorMsg.includes('đã được ghi nhận') || errorMsg.includes('trước đó')) {
          return {
            RspCode: '02',
            Message: 'Order already confirmed',
            code: '02',
            desc: 'Order already confirmed',
            success: true,
            status: 'ALREADY_PROCESSED',
            orderCode: null,
          };
        }

        return {
          RspCode: '99',
          Message: 'Unknown error',
          code: '99',
          desc: 'Unknown error',
          success: false,
          status: 'ERROR',
          orderCode: null,
        };
      }

      // Re-throw for PayOS or other gateways
      throw err;
    }
  }
}
