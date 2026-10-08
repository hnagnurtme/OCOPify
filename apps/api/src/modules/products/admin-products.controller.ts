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

import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateProductCertificationDto,
  CreateProductDto,
  CreateProductVariantDto,
  QueryAdminProductsDto,
  UpdateProductCertificationDto,
  UpdateProductImagesDto,
  UpdateProductVariantDto,
  UpdateProductDto,
} from './dto/index.js';
import { type AdminProductDetail, type ProductCard } from './product.mapper.js';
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
  async listProducts(
    @Query() query: QueryAdminProductsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<PaginatedResult<ProductCard>> {
    return this.service.getProductsForAdmin(query, user.id);
  }

  @Get('admin/products/:id')
  @ApiGetAdminProductById()
  async getProductById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.getProductByIdForAdmin(id, user.id);
    return { data };
  }

  @Post('admin/vendors/:vendorId/products')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreateProduct()
  async createProduct(
    @Param('vendorId', ParseUUIDPipe) vendorId: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.createProduct(vendorId, dto, user.id);
    return { data };
  }

  @Patch('admin/products/:id')
  @ApiUpdateProduct()
  async updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.updateProduct(id, dto, user.id);
    return { data };
  }

  @Delete('admin/products/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveProduct()
  async archiveProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.archiveProduct(id, user.id);
  }

  @Post('admin/products/:id/variants')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreateProductVariant()
  async createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductVariantDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.createVariant(id, dto, user.id);
    return { data };
  }

  @Patch('admin/product-variants/:id')
  @ApiUpdateProductVariant()
  async updateVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductVariantDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.updateVariant(id, dto, user.id);
    return { data };
  }

  @Delete('admin/product-variants/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveProductVariant()
  async archiveVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.archiveVariant(id, user.id);
  }

  @Put('admin/products/:id/images')
  @ApiUpdateProductImages()
  async updateImages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductImagesDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.updateImages(id, dto, user.id);
    return { data };
  }

  @Post('admin/products/:id/certifications')
  @HttpCode(HttpStatus.CREATED)
  @ApiCreateProductCertification()
  async createCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductCertificationDto,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.createCertification(id, dto, user.id);
    return { data };
  }

  @Patch('admin/product-certifications/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiUpdateProductCertification()
  async updateCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductCertificationDto,
  ): Promise<void> {
    await this.service.updateCertification(id, dto, user.id);
  }

  @Post('admin/product-certifications/:id/verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiVerifyProductCertification()
  async verifyCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.verifyCertification(id, user.id);
  }

  @Delete('admin/product-certifications/:id/verification')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiRevokeProductCertification()
  async revokeCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.revokeCertification(id, user.id);
  }

  @Post('admin/products/:id/publication')
  @ApiPublishProduct()
  async publishProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.publishProduct(id, user.id);
    return { data };
  }

  @Delete('admin/products/:id/publication')
  @ApiUnpublishProduct()
  async unpublishProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<{ data: AdminProductDetail }> {
    const data = await this.service.unpublishProduct(id, user.id);
    return { data };
  }
}
