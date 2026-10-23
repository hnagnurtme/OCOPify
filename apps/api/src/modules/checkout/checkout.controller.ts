import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { ClientInfoParam, CurrentUser, type AuthContext, type ClientInfo } from '@/common/index.js';

import { CheckoutService } from './checkout.service.js';
import {
  CancelOrderDto,
  OrderDetailResponseDto,
  OrderListItemResponseDto,
  OrderStatementDisputeResponseDto,
  PlaceOrderDto,
  SwitchPaymentMethodDto,
} from './dto/index.js';

@ApiTags('Checkout & Orders')
@Controller()
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  private requireUserId(user: AuthContext | undefined): string {
    if (!user?.id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để thực hiện giao dịch.');
    }
    return user.id;
  }

  @Post('checkout')
  @ApiOperation({
    summary:
      'Đặt hàng nguyên tử (Atomic Transaction), tách đơn đa HTX, giữ kho 15 phút & tạo mã QR PayOS',
  })
  @ApiBody({ type: PlaceOrderDto })
  @ApiResponse({ status: 201, type: OrderDetailResponseDto })
  async placeOrder(
    @Body() dto: PlaceOrderDto,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.placeOrder(this.requireUserId(user), dto, clientInfo);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Lấy danh sách đơn hàng của tôi' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['ALL', 'PENDING_PAYMENT', 'PROCESSING', 'COMPLETED', 'CANCELLED'],
    description: 'Lọc danh sách đơn mua theo trạng thái',
  })
  @ApiResponse({ status: 200, type: [OrderListItemResponseDto] })
  async listMyOrders(
    @CurrentUser() user: AuthContext | undefined,
    @Query('status') status?: string,
  ): Promise<OrderListItemResponseDto[]> {
    return this.checkoutService.listMyOrders(this.requireUserId(user), status);
  }

  @Get('orders/:orderCode')
  @ApiOperation({
    summary: 'Lấy chi tiết đơn hàng tổng, danh sách kiện hàng HTX, mã QR & lịch sử trạng thái',
  })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async getOrderDetail(
    @Param('orderCode') orderCode: string,
    @CurrentUser() user: AuthContext | undefined,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.getOrderDetail(this.requireUserId(user), orderCode);
  }

  @Post('orders/:orderCode/verify-payment')
  @ApiOperation({
    summary:
      'Đối soát chủ động trạng thái thanh toán với PayOS (Hỗ trợ quét QR thật ngay trên localhost không cần Ngrok)',
  })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async verifyPaymentActively(
    @Param('orderCode') orderCode: string,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.verifyPaymentActively(
      this.requireUserId(user),
      orderCode,
      clientInfo,
    );
  }

  @Post('orders/:orderCode/dev-confirm-payment')
  @ApiOperation({
    summary: '[Dev/Test] Xác nhận thanh toán nhanh thông qua gói tin Webhook ký chuẩn HMAC-SHA256',
  })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async confirmTransferInDev(
    @Param('orderCode') orderCode: string,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.confirmTransferInDev(
      this.requireUserId(user),
      orderCode,
      clientInfo,
    );
  }

  @Post('orders/:orderCode/switch-payment-method')
  @ApiOperation({
    summary: 'Đổi phương thức thanh toán khi đơn hàng đang trong thời gian giữ kho 15 phút',
  })
  @ApiBody({ type: SwitchPaymentMethodDto })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async switchPaymentMethod(
    @Param('orderCode') orderCode: string,
    @Body() dto: SwitchPaymentMethodDto,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.switchPaymentMethod(
      this.requireUserId(user),
      orderCode,
      dto,
      clientInfo,
    );
  }

  @Post('orders/:orderCode/cancel')
  @ApiOperation({
    summary: 'Hủy đơn hàng đang chờ thanh toán & hoàn trả tồn kho ngay lập tức',
  })
  @ApiBody({ type: CancelOrderDto })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async cancelOrder(
    @Param('orderCode') orderCode: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.cancelOrder(this.requireUserId(user), orderCode, dto, clientInfo);
  }

  @Post('orders/sub-orders/:subOrderId/confirm-delivery')
  @ApiOperation({
    summary:
      'Khách hàng xác nhận đã nhận kiện hàng HTX -> Giải ngân quỹ Escrow & ghi bút toán kép Sổ cái',
  })
  @ApiResponse({ status: 200, type: OrderDetailResponseDto })
  async confirmDeliveryAndReleaseEscrow(
    @Param('subOrderId', ParseUUIDPipe) subOrderId: string,
    @CurrentUser() user: AuthContext | undefined,
    @ClientInfoParam() clientInfo: ClientInfo,
  ): Promise<OrderDetailResponseDto> {
    return this.checkoutService.confirmDeliveryAndReleaseEscrow(
      this.requireUserId(user),
      subOrderId,
      clientInfo,
    );
  }

  @Get('orders/:orderCode/statement')
  @ApiOperation({
    summary:
      'Trích xuất Sao kê Sổ cái bất biến (Append-Only Ledger) & Kiểm tra tính toàn vẹn chuỗi băm SHA-256',
  })
  @ApiResponse({ status: 200, type: OrderStatementDisputeResponseDto })
  async getStatementAndDisputeEvidence(
    @Param('orderCode') orderCode: string,
    @CurrentUser() user: AuthContext | undefined,
  ): Promise<OrderStatementDisputeResponseDto> {
    return this.checkoutService.getStatementAndDisputeEvidence(this.requireUserId(user), orderCode);
  }
}
