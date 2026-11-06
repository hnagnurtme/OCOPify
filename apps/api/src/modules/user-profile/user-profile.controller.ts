import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import type { PaginationMeta } from '@repo/shared-types';

import { CurrentUser, type AuthContext } from '@/common/index.js';

import {
  CreateBankAccountDto,
  CreatePaymentCardDto,
  GetAvatarUploadUrlDto,
  UpdateProfileDto,
} from './dto/index.js';
import {
  AvatarPresignedUploadResponseDto,
  MarkAllNotificationsReadResponseDto,
  MarkNotificationReadResponseDto,
  UnreadNotificationCountResponseDto,
  UserBankAccountResponseDto,
  UserBanksResponseDto,
  UserNotificationItemDto,
  UserOrderItemDto,
  UserOrdersPageResponseDto,
  UserPaymentCardResponseDto,
  UserProfileResponseDto,
  UserVoucherItemDto,
  UserVouchersPageResponseDto,
} from './user-profile.response.js';
import { UserProfileService } from './user-profile.service.js';

@ApiTags('User Profile')
@ApiBearerAuth()
@Controller({ path: 'user-profile', version: '1' })
export class UserProfileController {
  constructor(private readonly profileService: UserProfileService) {}

  private checkAuth(user?: AuthContext): string {
    if (!user?.id) throw new UnauthorizedException('Vui lòng đăng nhập để tiếp tục');
    return user.id;
  }

  @Get()
  @ApiOperation({ summary: 'Lấy thông tin hồ sơ tài khoản' })
  @ApiResponse({ status: 200, type: UserProfileResponseDto })
  async getProfile(@CurrentUser() user?: AuthContext): Promise<UserProfileResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.getProfile(userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Cập nhật thông tin hồ sơ tài khoản' })
  @ApiBody({ type: UpdateProfileDto })
  @ApiResponse({ status: 200, type: UserProfileResponseDto })
  async updateProfile(
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<UserProfileResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.updateProfile(userId, dto);
  }

  @Post('avatar/presigned-url')
  @ApiOperation({ summary: 'Lấy Cloudflare R2 Presigned URL để upload ảnh đại diện' })
  @ApiBody({ type: GetAvatarUploadUrlDto })
  @ApiResponse({ status: 200, type: AvatarPresignedUploadResponseDto })
  async getAvatarPresignedUrl(
    @Body() dto: GetAvatarUploadUrlDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<AvatarPresignedUploadResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.getAvatarPresignedUrl(userId, dto);
  }

  @Post('refund-evidence/presigned-url')
  @ApiOperation({ summary: 'Lấy Presigned URL để upload ảnh minh chứng cho yêu cầu hoàn tiền' })
  @ApiBody({ type: GetAvatarUploadUrlDto })
  @ApiResponse({ status: 201, type: AvatarPresignedUploadResponseDto })
  async getRefundEvidencePresignedUrl(
    @Body() dto: GetAvatarUploadUrlDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<AvatarPresignedUploadResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.getRefundEvidencePresignedUrl(userId, dto);
  }

  @Get('banks')
  @ApiOperation({ summary: 'Lấy danh sách ngân hàng và thẻ đã liên kết' })
  @ApiResponse({ status: 200, type: UserBanksResponseDto })
  async getBanks(@CurrentUser() user?: AuthContext): Promise<UserBanksResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.getBanks(userId);
  }

  @Post('bank-accounts')
  @ApiOperation({ summary: 'Thêm tài khoản ngân hàng' })
  @ApiBody({ type: CreateBankAccountDto })
  @ApiResponse({ status: 201, type: UserBankAccountResponseDto })
  async addBankAccount(
    @Body() dto: CreateBankAccountDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<UserBankAccountResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.addBankAccount(userId, dto);
  }

  @Put('bank-accounts/:id/default')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt tài khoản ngân hàng làm mặc định' })
  @ApiResponse({ status: 204 })
  async setDefaultBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthContext,
  ): Promise<void> {
    const userId = this.checkAuth(user);
    await this.profileService.setDefaultBankAccount(userId, id);
  }

  @Delete('bank-accounts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa tài khoản ngân hàng' })
  @ApiResponse({ status: 204 })
  async deleteBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthContext,
  ): Promise<void> {
    const userId = this.checkAuth(user);
    await this.profileService.deleteBankAccount(userId, id);
  }

  @Post('cards')
  @ApiOperation({ summary: 'Thêm thẻ tín dụng/ghi nợ' })
  @ApiBody({ type: CreatePaymentCardDto })
  @ApiResponse({ status: 201, type: UserPaymentCardResponseDto })
  async addPaymentCard(
    @Body() dto: CreatePaymentCardDto,
    @CurrentUser() user?: AuthContext,
  ): Promise<UserPaymentCardResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.addPaymentCard(userId, dto);
  }

  @Delete('cards/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa thẻ tín dụng/ghi nợ' })
  @ApiResponse({ status: 204 })
  async deletePaymentCard(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: AuthContext,
  ): Promise<void> {
    const userId = this.checkAuth(user);
    await this.profileService.deletePaymentCard(userId, id);
  }

  @Get('vouchers')
  @ApiOperation({ summary: 'Lấy danh sách mã ưu đãi trong Kho Voucher' })
  @ApiQuery({ name: 'type', required: false, enum: ['ALL', 'PLATFORM', 'VENDOR'] })
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, type: UserVouchersPageResponseDto })
  async getVouchers(
    @CurrentUser() user?: AuthContext,
    @Query('type') type?: 'ALL' | 'PLATFORM' | 'VENDOR',
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: UserVoucherItemDto[]; meta: PaginationMeta }> {
    const userId = this.checkAuth(user);
    const parsedPage = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const parsedLimit = Math.max(1, Math.min(100, parseInt(limit ?? '6', 10) || 6));
    return this.profileService.getVouchers(userId, type, q, parsedPage, parsedLimit);
  }

  @Get('orders')
  @ApiOperation({ summary: 'Lấy danh sách đơn mua của tôi' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: [
      'ALL',
      'PENDING_PAYMENT',
      'PROCESSING',
      'SHIPPING',
      'DELIVERING',
      'DELIVERED',
      'COMPLETED',
      'CANCELLED',
      'RETURN_REFUND',
    ],
  })
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, type: UserOrdersPageResponseDto })
  async getOrders(
    @CurrentUser() user?: AuthContext,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<{ items: UserOrderItemDto[]; meta: PaginationMeta }> {
    const userId = this.checkAuth(user);
    const parsedPage = Math.max(1, parseInt(page ?? '1', 10) || 1);
    const parsedLimit = Math.max(1, Math.min(100, parseInt(limit ?? '10', 10) || 10));
    return this.profileService.getOrders(userId, status, q, parsedPage, parsedLimit);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'Lấy danh sách thông báo' })
  @ApiQuery({ name: 'category', required: false, enum: ['ALL', 'ORDER', 'PROMOTION', 'SYSTEM'] })
  @ApiResponse({ status: 200, type: [UserNotificationItemDto] })
  async getNotifications(
    @CurrentUser() user?: AuthContext,
    @Query('category') category?: 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM',
  ): Promise<UserNotificationItemDto[]> {
    const userId = this.checkAuth(user);
    return this.profileService.getNotifications(userId, category);
  }

  @Get('notifications/unread-count')
  @ApiOperation({ summary: 'Đếm số lượng thông báo chưa đọc của người dùng' })
  @ApiResponse({ status: 200, type: UnreadNotificationCountResponseDto })
  async getUnreadNotificationCount(
    @CurrentUser() user?: AuthContext,
  ): Promise<UnreadNotificationCountResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.getUnreadNotificationCount(userId);
  }

  @Patch('notifications/read-all')
  @ApiOperation({ summary: 'Đánh dấu tất cả thông báo là đã đọc' })
  @ApiResponse({ status: 200, type: MarkAllNotificationsReadResponseDto })
  async markAllNotificationsRead(
    @CurrentUser() user?: AuthContext,
  ): Promise<MarkAllNotificationsReadResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.markAllNotificationsRead(userId);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Đánh dấu một thông báo là đã đọc' })
  @ApiResponse({ status: 200, type: MarkNotificationReadResponseDto })
  async markNotificationRead(
    @CurrentUser() user: AuthContext | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MarkNotificationReadResponseDto> {
    const userId = this.checkAuth(user);
    return this.profileService.markNotificationRead(userId, id);
  }
}
