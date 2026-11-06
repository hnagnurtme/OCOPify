import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiParam, ApiBody, ApiQuery } from '@nestjs/swagger';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateProductCertificationDto,
  CreateProductDto,
  CreateProductVariantDto,
  QueryAdminProductsDto,
  RejectProductDto,
  UpdateProductCertificationDto,
  UpdateProductImagesDto,
  UpdateProductVariantDto,
  UpdateProductDto,
} from './dto/index.js';
import { type AdminProductDetail, type AdminProductSummary } from './product.mapper.js';
import {
  ApiAdminProducts,
  ApiArchiveProduct,
  ApiArchiveProductVariant,
  ApiCreateProduct,
  ApiCreateProductCertification,
  ApiCreateProductVariant,
  ApiGetAdminProductById,
  ApiGetAdminProducts,
  ApiPublishProduct,
  ApiRejectProduct,
  ApiRevokeProductCertification,
  ApiUnpublishProduct,
  ApiUpdateProduct,
  ApiUpdateProductCertification,
  ApiUpdateProductImages,
  ApiUpdateProductVariant,
  ApiVerifyProductCertification,
} from './products.openapi.js';
import { type PaginatedResult, ProductsService } from './products.service.js';

@ApiAdminProducts()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ version: '1' })
export class AdminProductsController {
  constructor(@Inject(ProductsService) private readonly service: ProductsService) {}

  @Get('admin/products')
  @ApiGetAdminProducts()
  @ApiQuery({ type: QueryAdminProductsDto })
  async listProducts(
    @Query() query: QueryAdminProductsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<AdminProductSummary>> {
    return this.service.getProductsForAdmin(query, user.id);
  }

  @Get('admin/products/:id')
  @ApiGetAdminProductById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getProductById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    const data = await this.service.getProductByIdForAdmin(id, user.id);
    return data;
  }

  @Post('admin/vendors/:vendorId/products')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/products' })
  @ApiCreateProduct()
  @ApiBody({ type: CreateProductDto })
  @ApiParam({ name: 'vendorId', type: String, required: true, format: 'uuid' })
  async createProduct(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.createProduct(vendorId, dto, user.id);
    return data;
  }

  @Patch('admin/products/:id')
  @ApiUpdateProduct()
  @ApiBody({ type: UpdateProductDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.updateProduct(id, dto, user.id);
    return data;
  }

  @Delete('admin/products/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveProduct()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.archiveProduct(id, user.id);
  }

  @Post('admin/products/:id/variants')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/products' })
  @ApiCreateProductVariant()
  @ApiBody({ type: CreateProductVariantDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductVariantDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.createVariant(id, dto, user.id);
    return data;
  }

  @Patch('admin/product-variants/:id')
  @ApiUpdateProductVariant()
  @ApiBody({ type: UpdateProductVariantDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductVariantDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.updateVariant(id, dto, user.id);
    return data;
  }

  @Delete('admin/product-variants/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveProductVariant()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.archiveVariant(id, user.id);
  }

  @Put('admin/products/:id/images')
  @ApiUpdateProductImages()
  @ApiBody({ type: UpdateProductImagesDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateImages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductImagesDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.updateImages(id, dto, user.id);
    return data;
  }

  @Post('admin/products/:id/certifications')
  // Certificate review belongs to the compliance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/admin/products' })
  @ApiCreateProductCertification()
  @ApiBody({ type: CreateProductCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async createCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductCertificationDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.createCertification(id, dto, user.id);
    return data;
  }

  @Patch('admin/product-certifications/:id')
  // Certificate review belongs to the compliance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiUpdateProductCertification()
  @ApiBody({ type: UpdateProductCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductCertificationDto,
  ): Promise<void> {
    await this.service.updateCertification(id, dto, user.id);
  }

  @Post('admin/product-certifications/:id/verification')
  // Certificate review belongs to the compliance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiVerifyProductCertification()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async verifyCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.verifyCertification(id, user.id);
  }

  @Delete('admin/product-certifications/:id/verification')
  // Certificate review belongs to the compliance desk (DR-0043); overrides the class policy.
  @CheckPolicies((ability) => ability.can('manage', 'ComplianceDesk'))
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiRevokeProductCertification()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async revokeCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.revokeCertification(id, user.id);
  }

  @Post('admin/products/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiPublishProduct()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async publishProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    const data = await this.service.publishProduct(id, user.id);
    return data;
  }

  @Post('admin/products/:id/rejection')
  @HttpCode(HttpStatus.OK)
  @ApiRejectProduct()
  @ApiBody({ type: RejectProductDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async rejectProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: RejectProductDto,
  ): Promise<AdminProductDetail> {
    const data = await this.service.rejectProduct(id, dto, user.id);
    return data;
  }

  @Delete('admin/products/:id/publication')
  @ApiUnpublishProduct()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async unpublishProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    const data = await this.service.unpublishProduct(id, user.id);
    return data;
  }
}
