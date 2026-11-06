import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import { ApiFinanceDesk, ApiFinanceRead, ApiFinanceWrite } from './admin-finance.openapi.js';
import {
  CreateTaxExportDto,
  QueryTaxIssuesDto,
  QueryTaxQuarterDto,
  QueryTaxReportDto,
  ResolveTaxIssueDto,
  RunTaxValidationDto,
} from './dto/index.js';
import { FinanceFileResponseDto, type FinanceFile } from './finance-payouts.response.js';
import {
  TaxIssuePageResponseDto,
  TaxIssueResponseDto,
  TaxReportPageResponseDto,
  TaxReportSummaryResponseDto,
  TaxValidationRunResponseDto,
  TaxVendorDetailResponseDto,
  type TaxIssue,
  type TaxReport,
  type TaxValidationRun,
  type TaxVendorDetail,
} from './finance-tax.response.js';
import { FinanceTaxService, type TaxIssuePage, type TaxReportPage } from './finance-tax.service.js';

/**
 * Kế toán Sàn — "Kê khai thuế" (step 4e of `plan/10`, DR-0045 §8).
 * `FinanceDesk` at class level, like every finance controller.
 */
@ApiFinanceDesk()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'FinanceDesk'))
@Controller({ path: 'finance', version: '1' })
export class FinanceTaxController {
  constructor(@Inject(FinanceTaxService) private readonly service: FinanceTaxService) {}

  @Get('tax-reports')
  @ApiQuery({ type: QueryTaxReportDto })
  @ApiFinanceRead({
    summary: 'Bảng kê thuế theo gian hàng của một quý',
    description:
      'Doanh thu là `sub_order_value_minor` của đơn con giao trong quý (giờ `Asia/Ho_Chi_Minh`). Thuế khấu trừ chỉ tính cho hộ kinh doanh: 1% GTGT, 0,5% TNCN. Gồm mọi gian hàng đang hoạt động hoặc có doanh thu trong quý; doanh thu lớn trước.',
    type: TaxReportPageResponseDto,
  })
  async listReport(@Query() query: QueryTaxReportDto): Promise<TaxReportPage> {
    return this.service.listReport(query);
  }

  @Get('tax-reports/summary')
  @ApiQuery({ type: QueryTaxQuarterDto })
  @ApiFinanceRead({
    summary: 'Tổng hợp kê khai thuế của một quý',
    description: 'Tổng doanh thu, tổng thuế khấu trừ và số gian hàng còn lỗi dữ liệu.',
    type: TaxReportSummaryResponseDto,
  })
  async getReportSummary(@Query() query: QueryTaxQuarterDto): Promise<TaxReport> {
    return this.service.getReportSummary(query.quarter);
  }

  @Get('tax-reports/vendors/:vendorId')
  @ApiQuery({ type: QueryTaxQuarterDto })
  @ApiFinanceRead({
    summary: 'Hồ sơ thuế của một gian hàng trong quý',
    description:
      'Số liệu quý, thông tin định danh (CCCD và số tài khoản đã che), các vấn đề dữ liệu và nhật ký hiệu chỉnh từ `audit_logs`.',
    type: TaxVendorDetailResponseDto,
  })
  async getVendorDetail(
    @Param('vendorId', new ParseUUIDPipe()) vendorId: string,
    @Query() query: QueryTaxQuarterDto,
  ): Promise<TaxVendorDetail> {
    return this.service.getVendorDetail(vendorId, query.quarter);
  }

  @Get('tax-validation-issues')
  @ApiQuery({ type: QueryTaxIssuesDto })
  @ApiFinanceRead({
    summary: 'Danh sách vấn đề dữ liệu thuế của một quý',
    description: 'Lọc `status`, `field`. Vấn đề mở và mức lỗi lên trước.',
    type: TaxIssuePageResponseDto,
  })
  async listIssues(@Query() query: QueryTaxIssuesDto): Promise<TaxIssuePage> {
    return this.service.listIssues(query);
  }

  @Post('tax-validations')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Kiểm tra lại dữ liệu thuế của mọi gian hàng',
    description:
      'Kiểm MST, CCCD người đại diện, tài khoản nhận tiền và địa chỉ (định dạng). Mở vấn đề mới; vấn đề đang mở mà dữ liệu đã hợp lệ được đóng với người gọi là người xử lý.',
    type: TaxValidationRunResponseDto,
    body: RunTaxValidationDto,
  })
  async runValidation(
    @Body() body: RunTaxValidationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<TaxValidationRun> {
    return this.service.runValidation(body.quarter, user.id);
  }

  @Post('tax-validation-issues/:id/resolution')
  @HttpCode(HttpStatus.OK)
  @ApiFinanceWrite({
    summary: 'Đánh dấu một vấn đề dữ liệu thuế đã xử lý hoặc bỏ qua',
    description: '`IGNORED` cần ghi chú. Ghi `FINANCE_TAX_ISSUE_RESOLVED` vào nhật ký hiệu chỉnh.',
    type: TaxIssueResponseDto,
    body: ResolveTaxIssueDto,
  })
  async resolveIssue(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ResolveTaxIssueDto,
    @CurrentUser() user: AuthContext,
  ): Promise<TaxIssue> {
    return this.service.resolveIssue(id, body, user.id);
  }

  @Post('tax-exports')
  @ApiFinanceWrite({
    summary: 'Xuất tệp kê khai thuế của một quý',
    description:
      'Q54: chỉ Excel (`format` chỉ nhận `EXCEL`; XML chờ mẫu). Tệp `.xlsx` trả base64 trong JSON; lần xuất ghi vào `audit_logs` (`FINANCE_TAX_EXPORTED`). Chưa lưu `tax_exports` vì kho lưu trữ chưa có thao tác ghi phía server.',
    type: FinanceFileResponseDto,
    body: CreateTaxExportDto,
    status: 201,
  })
  async createExport(
    @Body() body: CreateTaxExportDto,
    @CurrentUser() user: AuthContext,
  ): Promise<FinanceFile> {
    return this.service.createExport(body, user.id);
  }
}
