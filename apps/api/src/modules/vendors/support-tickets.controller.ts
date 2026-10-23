import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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

import { ApiProblemResponses } from '@/common/decorators/api-problem.decorator.js';
import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateSupportTicketDto,
  CreateSupportTicketMessageDto,
  QuerySupportTicketsDto,
  UpdateSupportTicketStatusDto,
} from './dto/support-ticket.dto.js';
import {
  type SupportTicketDetail,
  type SupportTicketMessageView,
} from './support-tickets.mapper.js';
import {
  SupportTicketDetailResponseDto,
  SupportTicketMessageResponseDto,
  SupportTicketPageResponseDto,
} from './support-tickets.response.js';
import { SupportTicketsService, type SupportTicketListResult } from './support-tickets.service.js';

const PROBLEMS = [
  HttpStatus.BAD_REQUEST,
  HttpStatus.UNAUTHORIZED,
  HttpStatus.FORBIDDEN,
  HttpStatus.NOT_FOUND,
  HttpStatus.CONFLICT,
  HttpStatus.UNPROCESSABLE_ENTITY,
  HttpStatus.TOO_MANY_REQUESTS,
  HttpStatus.INTERNAL_SERVER_ERROR,
] as const;

/**
 * The shop's after-sales desk.
 *
 * `manage Product`, which every ACTIVE member holds: answering a complaint is
 * daily work, the same reasoning that put replying to reviews there rather
 * than behind `update Vendor` (plan/07 §4.3).
 */
@ApiTags('Vendor Support Tickets')
@ApiBearerAuth('access-token')
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Product'))
@Controller({ path: 'vendor/support-tickets', version: '1' })
export class VendorSupportTicketsController {
  constructor(@Inject(SupportTicketsService) private readonly service: SupportTicketsService) {}

  @Get()
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng tra cứu phiếu hỗ trợ của chính mình' })
  @ApiResponse({
    type: SupportTicketPageResponseDto,
    status: 200,
    description: 'Danh sách phiếu hỗ trợ kèm số đếm theo loại',
  })
  @ApiQuery({ type: QuerySupportTicketsDto })
  async listTickets(
    @Query() query: QuerySupportTicketsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketListResult> {
    return this.service.listForVendor(query, user);
  }

  @Get(':id')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng xem một phiếu hỗ trợ kèm hội thoại' })
  @ApiResponse({
    type: SupportTicketDetailResponseDto,
    status: 200,
    description: 'Chi tiết phiếu hỗ trợ',
  })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketDetail> {
    return this.service.getForVendor(id, user);
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Gian hàng gửi tin nhắn trong một phiếu hỗ trợ' })
  @ApiResponse({
    type: SupportTicketMessageResponseDto,
    status: 201,
    description: 'Tin nhắn vừa gửi',
  })
  @ApiBody({ type: CreateSupportTicketMessageDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async replyToTicket(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSupportTicketMessageDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketMessageView> {
    return this.service.replyAsVendor(id, dto, user);
  }

  @Patch(':id/status')
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({
    summary: 'Gian hàng chuyển trạng thái phiếu hỗ trợ',
    description:
      'Chuyển sai bảng trạng thái trả về 409. Phiếu ESCALATED chỉ sàn mới chuyển ra khỏi được.',
  })
  @ApiResponse({
    type: SupportTicketDetailResponseDto,
    status: 200,
    description: 'Phiếu sau khi chuyển trạng thái',
  })
  @ApiBody({ type: UpdateSupportTicketStatusDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateTicketStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupportTicketStatusDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketDetail> {
    return this.service.updateStatusAsVendor(id, dto, user);
  }
}

/**
 * The shopper's half of the same table.
 *
 * No policy decorator: the route only needs a signed-in person, and which
 * rows they see is `support_tickets_access_policy` matching `app.user_id`.
 * An anonymous visitor cannot open a ticket at all (DR-0025 Q30) — the
 * authentication guard refuses before any of this runs.
 */
@ApiTags('Support Tickets')
@ApiBearerAuth('access-token')
@Controller({ path: 'support-tickets', version: '1' })
export class SupportTicketsController {
  constructor(@Inject(SupportTicketsService) private readonly service: SupportTicketsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/support-tickets' })
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Người mua mở một phiếu hỗ trợ với gian hàng' })
  @ApiResponse({
    type: SupportTicketDetailResponseDto,
    status: 201,
    description: 'Phiếu vừa mở',
  })
  @ApiBody({ type: CreateSupportTicketDto })
  async createTicket(
    @Body() dto: CreateSupportTicketDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketDetail> {
    return this.service.createAsCustomer(dto, user);
  }

  @Get()
  @ApiProblemResponses(...PROBLEMS)
  @ApiOperation({ summary: 'Người mua tra cứu phiếu hỗ trợ của chính mình' })
  @ApiResponse({
    type: SupportTicketPageResponseDto,
    status: 200,
    description: 'Danh sách phiếu của người mua',
  })
  @ApiQuery({ type: QuerySupportTicketsDto })
  async listMyTickets(
    @Query() query: QuerySupportTicketsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<SupportTicketListResult> {
    return this.service.listForCustomer(query, user);
  }
}
