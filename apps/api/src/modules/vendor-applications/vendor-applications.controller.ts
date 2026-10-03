import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser, type AuthContext } from '@/common/index.js';
import type {
  VendorApplicationDocument,
  VendorApplicationProduct,
} from '@/core/database/schema/index.js';
import type { StorageUploadResult } from '@/integrations/storage/index.js';

import {
  AddProductDeclarationDto,
  ConfirmDocumentUploadDto,
  CreateVendorApplicationDto,
  GetDocumentUploadUrlDto,
  UpdateProductDeclarationDto,
  UpdateVendorApplicationDto,
} from './dto/index.js';
import type { MappedApplication } from './vendor-application.mapper.js';
import { VendorApplicationsService } from './vendor-applications.service.js';

@ApiTags('vendor-applications')
@ApiBearerAuth()
@Controller({ path: 'vendor-applications', version: '1' })
export class VendorApplicationsController {
  constructor(
    @Inject(VendorApplicationsService)
    private readonly service: VendorApplicationsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Khởi tạo hoặc lấy hồ sơ nháp DRAFT của người dùng' })
  getOrCreateDraft(
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.service.getOrCreateDraft(user.id, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'Lấy thông tin hồ sơ hiện tại của tài khoản đang đăng nhập' })
  getMyApplication(@CurrentUser() user: AuthContext): Promise<MappedApplication> {
    return this.service.getMyApplication(user.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin bản nháp hồ sơ' })
  updateDraft(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.service.updateDraft(id, user.id, dto);
  }

  @Post(':id/documents/presigned-url')
  @ApiOperation({ summary: 'Lấy Cloudflare R2 Presigned URL để upload file trực tiếp' })
  getPresignedUploadUrl(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: GetDocumentUploadUrlDto,
  ): Promise<StorageUploadResult> {
    return this.service.getPresignedUploadUrl(id, user.id, dto);
  }

  @Post(':id/documents/confirm')
  @ApiOperation({ summary: 'Xác nhận file đã upload lên R2 và lưu metadata' })
  confirmDocumentUpload(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: ConfirmDocumentUploadDto,
  ): Promise<VendorApplicationDocument> {
    return this.service.confirmDocumentUpload(id, user.id, dto);
  }

  @Delete(':id/documents/:docId')
  @ApiOperation({ summary: 'Xóa tài liệu đính kèm' })
  deleteDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ success: boolean }> {
    return this.service.deleteDocument(id, docId, user.id);
  }

  @Post(':id/products')
  @ApiOperation({ summary: 'Thêm sản phẩm OCOP đăng ký sơ bộ' })
  addProduct(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: AddProductDeclarationDto,
  ): Promise<VendorApplicationProduct> {
    return this.service.addProduct(id, user.id, dto);
  }

  @Put(':id/products/:productId')
  @ApiOperation({ summary: 'Cập nhật thông tin sản phẩm sơ bộ' })
  updateProduct(
    @Param('id') id: string,
    @Param('productId') productId: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductDeclarationDto,
  ): Promise<VendorApplicationProduct> {
    return this.service.updateProduct(id, productId, user.id, dto);
  }

  @Delete(':id/products/:productId')
  @ApiOperation({ summary: 'Xóa sản phẩm sơ bộ khỏi hồ sơ' })
  deleteProduct(
    @Param('id') id: string,
    @Param('productId') productId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ success: boolean }> {
    return this.service.deleteProduct(id, productId, user.id);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nộp hồ sơ xét duyệt chính thức' })
  submitApplication(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MappedApplication> {
    return this.service.submitApplication(id, user.id);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rút hồ sơ xét duyệt' })
  withdrawApplication(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MappedApplication> {
    return this.service.withdrawApplication(id, user.id);
  }
}
