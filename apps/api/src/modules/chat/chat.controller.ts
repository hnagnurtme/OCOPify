import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import * as schema from '@/core/database/schema/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ChatService, type EnrichedConversationItem } from './chat.service.js';
import {
  ListConversationsQueryDto,
  PresignedChatMediaDto,
  PresignedChatMediaResponseDto,
  SendChatMessageDto,
  StartConversationDto,
  ToggleMessageReactionDto,
} from './dto/chat.dto.js';

@ApiTags('Chat Tư Vấn (Customer ↔ Vendor)')
@ApiBearerAuth()
@Controller({ path: 'chat', version: '1' })
export class ChatController {
  constructor(@Inject(ChatService) private readonly chatService: ChatService) {}

  private requireUserId(user?: AuthContext): string {
    if (!user?.id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để sử dụng tính năng Chat');
    }
    return user.id;
  }

  private requireVendorId(user?: AuthContext): string {
    this.requireUserId(user);
    const vendorId = user?.activeVendorId;
    if (!vendorId) {
      throw new ForbiddenException('Tài khoản chưa chọn hoặc không có quyền quản lý Cửa hàng');
    }
    return vendorId;
  }

  // ==========================================
  // CUSTOMER ENDPOINTS
  // ==========================================

  @Get('conversations')
  @ApiOperation({ summary: 'Khách hàng: Lấy danh sách cuộc hội thoại với các Cửa hàng' })
  @ApiResponse({ status: 200, description: 'Danh sách cuộc hội thoại và tổng số tin chưa đọc' })
  async listCustomerConversations(@CurrentUser() user: AuthContext): Promise<{
    conversations: EnrichedConversationItem[];
    totalUnreadCount: number;
  }> {
    const customerId = this.requireUserId(user);
    return this.chatService.listCustomerConversations(customerId);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Khách hàng: Bắt đầu hoặc mở lại cuộc trò chuyện với Cửa hàng' })
  @ApiBody({ type: StartConversationDto })
  @ApiResponse({ status: 200, description: 'Thông tin cuộc trò chuyện tìm thấy hoặc mới tạo' })
  async startConversation(
    @CurrentUser() user: AuthContext,
    @Body() dto: StartConversationDto,
  ): Promise<EnrichedConversationItem> {
    const customerId = this.requireUserId(user);
    return this.chatService.startOrGetConversation(customerId, dto);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Khách hàng: Xem chi tiết tin nhắn trong cuộc hội thoại' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Danh sách tin nhắn của cuộc hội thoại' })
  async getCustomerMessages(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) conversationId: string,
  ): Promise<schema.ChatMessage[]> {
    const customerId = this.requireUserId(user);
    return this.chatService.getCustomerMessages(customerId, conversationId);
  }

  @Post('conversations/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Khách hàng: Gửi tin nhắn mới đến Cửa hàng (kèm sản phẩm/ảnh/sticker)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: SendChatMessageDto })
  @ApiResponse({ status: 201, description: 'Tin nhắn vừa được gửi' })
  async sendCustomerMessage(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() dto: SendChatMessageDto,
  ): Promise<schema.ChatMessage> {
    const customerId = this.requireUserId(user);
    return this.chatService.sendCustomerMessage(customerId, conversationId, dto);
  }

  // ==========================================
  // VENDOR ENDPOINTS
  // ==========================================

  @Get('vendor/conversations')
  @UseGuards(PoliciesGuard)
  @CheckPolicies((ability) => ability.can('manage', 'Product'))
  @ApiOperation({ summary: 'Cửa hàng: Lấy danh sách khách hàng đang nhắn tin tư vấn' })
  @ApiQuery({ type: ListConversationsQueryDto })
  @ApiResponse({ status: 200, description: 'Danh sách hội thoại của Cửa hàng' })
  async listVendorConversations(
    @CurrentUser() user: AuthContext,
    @Query() query: ListConversationsQueryDto,
  ): Promise<{
    conversations: EnrichedConversationItem[];
    totalUnreadCount: number;
  }> {
    const vendorId = this.requireVendorId(user);
    return this.chatService.listVendorConversations(vendorId, query);
  }

  @Get('vendor/conversations/:id/messages')
  @UseGuards(PoliciesGuard)
  @CheckPolicies((ability) => ability.can('manage', 'Product'))
  @ApiOperation({ summary: 'Cửa hàng: Xem chi tiết tin nhắn với khách hàng và đánh dấu đã đọc' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Danh sách tin nhắn' })
  async getVendorMessages(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) conversationId: string,
  ): Promise<schema.ChatMessage[]> {
    const vendorId = this.requireVendorId(user);
    return this.chatService.getVendorMessages(vendorId, conversationId);
  }

  @Post('vendor/conversations/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(PoliciesGuard)
  @CheckPolicies((ability) => ability.can('manage', 'Product'))
  @ApiOperation({ summary: 'Cửa hàng: Gửi tin nhắn phản hồi cho khách hàng' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: SendChatMessageDto })
  @ApiResponse({ status: 201, description: 'Tin nhắn vừa được gửi' })
  async sendVendorMessage(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) conversationId: string,
    @Body() dto: SendChatMessageDto,
  ): Promise<schema.ChatMessage> {
    const vendorId = this.requireVendorId(user);
    const userId = this.requireUserId(user);
    return this.chatService.sendVendorMessage(vendorId, userId, conversationId, dto);
  }

  // ==========================================
  // MEDIA UPLOAD PRESIGNED URL
  // ==========================================

  @Post('media/presigned-url')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lấy Presigned URL để upload ảnh trong chat' })
  @ApiBody({ type: PresignedChatMediaDto })
  @ApiResponse({ status: 200, type: PresignedChatMediaResponseDto })
  async getChatMediaPresignedUrl(
    @CurrentUser() user: AuthContext,
    @Body() dto: PresignedChatMediaDto,
  ): Promise<PresignedChatMediaResponseDto> {
    const userId = this.requireUserId(user);
    return this.chatService.getChatMediaPresignedUrl(userId, dto);
  }

  // ==========================================
  // MESSAGE REACTIONS (Messenger Style)
  // ==========================================

  @Post('messages/:id/reactions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Thả hoặc hủy cảm xúc tin nhắn (Messenger style)' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: ToggleMessageReactionDto })
  @ApiResponse({ status: 200, description: 'Tin nhắn sau khi cập nhật cảm xúc' })
  async toggleMessageReaction(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body() dto: ToggleMessageReactionDto,
  ): Promise<schema.ChatMessage> {
    const userId = this.requireUserId(user);
    return this.chatService.toggleMessageReaction(userId, messageId, dto.emoji);
  }
}
