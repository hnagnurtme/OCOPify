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
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';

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
import {
  ApiApplicationResponse,
  ApiDocumentResponse,
  ApiPresignedUploadResponse,
  ApiProductResponse,
  ApiSuccessResponse,
} from './vendor-applications.openapi.js';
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
  @ApiApplicationResponse('Hồ sơ nháp của người dùng', HttpStatus.CREATED)
  @ApiBody({ type: CreateVendorApplicationDto })
  getOrCreateDraft(
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.service.getOrCreateDraft(user.id, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'Lấy thông tin hồ sơ hiện tại của tài khoản đang đăng nhập' })
  @ApiApplicationResponse('Hồ sơ hiện tại')
  getMyApplication(@CurrentUser() user: AuthContext): Promise<MappedApplication> {
    return this.service.getMyApplication(user.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Cập nhật thông tin bản nháp hồ sơ' })
  @ApiApplicationResponse('Hồ sơ sau khi cập nhật')
  @ApiBody({ type: UpdateVendorApplicationDto })
  updateDraft(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateVendorApplicationDto,
  ): Promise<MappedApplication> {
    return this.service.updateDraft(id, user.id, dto);
  }

  @Post(':id/documents/presigned-url')
  @ApiOperation({ summary: 'Lấy Cloudflare R2 Presigned URL để upload file trực tiếp' })
  @ApiPresignedUploadResponse('URL tải lên có thời hạn')
  @ApiBody({ type: GetDocumentUploadUrlDto })
  getPresignedUploadUrl(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: GetDocumentUploadUrlDto,
  ): Promise<StorageUploadResult> {
    return this.service.getPresignedUploadUrl(id, user.id, dto);
  }

  @Post(':id/documents/confirm')
  @ApiOperation({ summary: 'Xác nhận file đã upload lên R2 và lưu metadata' })
  @ApiDocumentResponse('Tài liệu đã được ghi nhận')
  @ApiBody({ type: ConfirmDocumentUploadDto })
  confirmDocumentUpload(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: ConfirmDocumentUploadDto,
  ): Promise<VendorApplicationDocument> {
    return this.service.confirmDocumentUpload(id, user.id, dto);
  }

  @Delete(':id/documents/:docId')
  @ApiOperation({ summary: 'Xóa tài liệu đính kèm' })
  @ApiSuccessResponse('Tài liệu đã được xoá')
  deleteDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ success: boolean }> {
    return this.service.deleteDocument(id, docId, user.id);
  }

  @Post(':id/products')
  @ApiOperation({ summary: 'Thêm sản phẩm OCOP đăng ký sơ bộ' })
  @ApiProductResponse('Chứng nhận đã được thêm')
  @ApiBody({ type: AddProductDeclarationDto })
  addProduct(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: AddProductDeclarationDto,
  ): Promise<VendorApplicationProduct> {
    return this.service.addProduct(id, user.id, dto);
  }

  @Put(':id/products/:productId')
  @ApiOperation({ summary: 'Cập nhật thông tin sản phẩm sơ bộ' })
  @ApiProductResponse('Chứng nhận sau khi cập nhật', HttpStatus.OK)
  @ApiBody({ type: UpdateProductDeclarationDto })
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
  @ApiSuccessResponse('Chứng nhận đã được xoá')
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
  @ApiApplicationResponse('Hồ sơ đã được nộp')
  submitApplication(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MappedApplication> {
    return this.service.submitApplication(id, user.id);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rút hồ sơ xét duyệt' })
  @ApiApplicationResponse('Hồ sơ đã được rút')
  withdrawApplication(
    @Param('id') id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<MappedApplication> {
    return this.service.withdrawApplication(id, user.id);
  }
}
