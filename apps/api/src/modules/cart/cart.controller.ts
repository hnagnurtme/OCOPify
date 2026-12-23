import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { CurrentUser, Public, type AuthContext } from '@/common/index.js';
import { AppConfig } from '@/config/index.js';

import {
  CartCountResponseDto,
  CartDetailResponseDto,
  PlatformVoucherItemResponseDto,
  VendorVoucherItemResponseDto,
} from './cart.response.js';
import { CartService } from './cart.service.js';
import {
  AddToCartDto,
  ApplyVoucherDto,
  SetDeliveryAddressDto,
  ToggleCartSelectionDto,
  UpdateCartItemDto,
} from './dto/index.js';

@ApiTags('Shopping Cart')
@Public() // Hỗ trợ cả khách đã đăng nhập (JWT) và khách vãng lai (visitor_session cookie)
@Controller('cart')
export class CartController {
  constructor(
    private readonly cartService: CartService,
    private readonly config: AppConfig,
  ) {}

  private getGuestCookieToken(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    return cookies?.[this.config.cookie.browsingSessionName];
  }

  @Get()
  @ApiOperation({
    summary: 'Lấy chi tiết giỏ hàng đầy đủ (đã gom nhóm HTX, tính ship & phân bổ voucher)',
  })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async getCart(
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.getCartDetail(user, this.getGuestCookieToken(req));
  }

  @Get('count')
  @ApiOperation({ summary: 'Lấy số lượng hiển thị badge trên Header' })
  @ApiResponse({ status: 200, type: CartCountResponseDto })
  async getCount(
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartCountResponseDto> {
    return this.cartService.getCartCount(user, this.getGuestCookieToken(req));
  }

  @Get('platform-vouchers')
  @ApiOperation({ summary: 'Lấy danh sách mã ưu đãi sàn khả dụng cho giỏ hàng' })
  @ApiResponse({ status: 200, type: [PlatformVoucherItemResponseDto] })
  async getAvailablePlatformVouchers(
    @CurrentUser() user: AuthContext | undefined,
  ): Promise<PlatformVoucherItemResponseDto[]> {
    return this.cartService.getAvailablePlatformVouchers(user?.id);
  }

  @Post('items')
  @ApiOperation({ summary: 'Thêm sản phẩm vào giỏ hàng hoặc Mua ngay' })
  @ApiBody({ type: AddToCartDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async addItem(
    @Body() dto: AddToCartDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.addItem(dto, user, this.getGuestCookieToken(req));
  }

  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Cập nhật số lượng hoặc trạng thái chọn của 1 dòng sản phẩm' })
  @ApiBody({ type: UpdateCartItemDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async updateItem(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateCartItemDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.updateItem(itemId, dto, user, this.getGuestCookieToken(req));
  }

  @Patch('selection')
  @ApiOperation({ summary: 'Chọn hoặc bỏ chọn hàng loạt (toàn giỏ hàng hoặc theo HTX)' })
  @ApiBody({ type: ToggleCartSelectionDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async toggleSelection(
    @Body() dto: ToggleCartSelectionDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.toggleSelection(dto, user, this.getGuestCookieToken(req));
  }

  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Xóa 1 dòng sản phẩm khỏi giỏ hàng' })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async removeItem(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.removeItem(itemId, user, this.getGuestCookieToken(req));
  }

  @Delete('items')
  @ApiOperation({ summary: 'Xóa toàn bộ các sản phẩm đang được tick chọn' })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async clearSelectedItems(
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.clearSelectedItems(user, this.getGuestCookieToken(req));
  }

  @Get('vendors/:vendorId/vouchers')
  @ApiOperation({ summary: 'Lấy danh sách mã giảm giá khả dụng của một Hợp tác xã/Shop' })
  @ApiResponse({ status: 200, type: [VendorVoucherItemResponseDto] })
  async getAvailableVendorVouchers(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
  ): Promise<VendorVoucherItemResponseDto[]> {
    return this.cartService.getAvailableVendorVouchers(vendorId);
  }

  @Put('vendors/:vendorId/voucher')
  @ApiOperation({ summary: 'Áp dụng hoặc gỡ bỏ (code: null) mã giảm giá của Hợp tác xã' })
  @ApiBody({ type: ApplyVoucherDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async applyVendorVoucher(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @Body() dto: ApplyVoucherDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.applyVendorVoucher(vendorId, dto, user, this.getGuestCookieToken(req));
  }

  @Put('platform-voucher')
  @ApiOperation({
    summary: 'Áp dụng hoặc gỡ bỏ (code: null) mã giảm giá Toàn sàn (FREESHIP_OCOP, OCOP50K)',
  })
  @ApiBody({ type: ApplyVoucherDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async applyPlatformVoucher(
    @Body() dto: ApplyVoucherDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.applyPlatformVoucher(dto, user, this.getGuestCookieToken(req));
  }

  @Put('delivery-address')
  @ApiOperation({
    summary: 'Gắn địa chỉ giao hàng vào giỏ hàng để cập nhật phí vận chuyển từng HTX',
  })
  @ApiBody({ type: SetDeliveryAddressDto })
  @ApiResponse({ status: 200, type: CartDetailResponseDto })
  async setDeliveryAddress(
    @Body() dto: SetDeliveryAddressDto,
    @CurrentUser() user: AuthContext | undefined,
    @Req() req: Request,
  ): Promise<CartDetailResponseDto> {
    return this.cartService.setDeliveryAddress(dto.addressId, user, this.getGuestCookieToken(req));
  }
}
