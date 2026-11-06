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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';

import { ResourceLocation } from '@/common/decorators/resource-location.decorator.js';
import { CurrentUser, type AuthContext } from '@/common/index.js';
import { CheckPolicies, PoliciesGuard } from '@/core/guards/index.js';

import {
  CreateProductDto,
  CreateProductVariantDto,
  RenewProductCertificationDto,
  QueryVendorCertificationsDto,
  QueryVendorProductsDto,
  UpdateProductVariantDto,
  UpdateVariantStockDto,
  UpdateVendorProductDto,
} from './dto/index.js';
import {
  type AdminProductDetail,
  type AdminProductVariant,
  type VendorProductCertification,
} from './product.mapper.js';
import {
  ApiArchiveVendorProductVariant,
  ApiCreateVendorProduct,
  ApiCreateVendorProductVariant,
  ApiGetVendorProductById,
  ApiGetVendorProductCertifications,
  ApiGetVendorProducts,
  ApiRenewVendorProductCertification,
  ApiResubmitVendorProductCertificationRenewal,
  ApiSubmitVendorProduct,
  ApiUpdateVendorProduct,
  ApiUpdateVendorProductVariant,
  ApiUpdateVendorVariantStock,
  ApiVendorProducts,
  ApiWithdrawVendorProduct,
} from './products.openapi.js';
import {
  VendorProductsService,
  type VendorCertificationListResult,
  type VendorProductListResult,
} from './vendor-products.service.js';

/**
 * The vendor-facing surface of the product module, alongside — never replacing
 * — `AdminProductsController`.
 *
 * `can('manage', 'Product')` asked without a subject is a type-level question:
 * true for every ACTIVE shop membership (`ability.ts:79`), false for a
 * `CUSTOMER`, who only holds `read Product { isPublished: true }`. A
 * `PLATFORM_ADMIN` passes too through `manage all`; the service still refuses
 * the request unless the session carries an active shop, so this is not a side
 * door into another cooperative's catalogue.
 *
 * Two endpoints of plan/02-vendor-catalog.md §6 are deliberately absent:
 *
 * - `PUT vendor/products/:id/images` (9) — `media` is an admin-only surface and
 *   belongs to no lane (plan §2.4).
 * - `POST vendor/products/:id/certifications` (13) — the required
 *   `documentAssetId` must be a `PRIVATE`, `VERIFIED` media asset, and a
 *   vendor-mode transaction can neither create nor read one. TODO(Q18) in
 *   `docs/ai/LANES.md` §3.
 */
@ApiVendorProducts()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'Product'))
@Controller({ version: '1' })
export class VendorProductsController {
  constructor(@Inject(VendorProductsService) private readonly service: VendorProductsService) {}

  @Get('vendor/products')
  @ApiGetVendorProducts()
  @ApiQuery({ type: QueryVendorProductsDto })
  async listProducts(
    @Query() query: QueryVendorProductsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorProductListResult> {
    return this.service.listProducts(query, user);
  }

  @Get('vendor/products/:id')
  @ApiGetVendorProductById()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async getProductById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    return this.service.getProduct(id, user);
  }

  @Post('vendor/products')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/vendor/products' })
  @ApiCreateVendorProduct()
  @ApiBody({ type: CreateProductDto })
  async createProduct(
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductDto,
  ): Promise<AdminProductDetail> {
    return this.service.createProduct(dto, user);
  }

  @Patch('vendor/products/:id')
  @ApiUpdateVendorProduct()
  @ApiBody({ type: UpdateVendorProductDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateVendorProductDto,
  ): Promise<AdminProductDetail> {
    return this.service.updateProduct(id, dto, user);
  }

  @Post('vendor/products/:id/variants')
  @HttpCode(HttpStatus.CREATED)
  @ResourceLocation({ path: '/api/v1/vendor/products' })
  @ApiCreateVendorProductVariant()
  @ApiBody({ type: CreateProductVariantDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: CreateProductVariantDto,
  ): Promise<AdminProductDetail> {
    return this.service.createVariant(id, dto, user);
  }

  @Patch('vendor/product-variants/:id')
  @ApiUpdateVendorProductVariant()
  @ApiBody({ type: UpdateProductVariantDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateProductVariantDto,
  ): Promise<AdminProductDetail> {
    return this.service.updateVariant(id, dto, user);
  }

  @Patch('vendor/product-variants/:id/stock')
  @ApiUpdateVendorVariantStock()
  @ApiBody({ type: UpdateVariantStockDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async updateVariantStock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
    @Body() dto: UpdateVariantStockDto,
  ): Promise<AdminProductVariant> {
    return this.service.updateVariantStock(id, dto, user);
  }

  @Delete('vendor/product-variants/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiArchiveVendorProductVariant()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async archiveVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<void> {
    await this.service.archiveVariant(id, user);
  }

  @Post('vendor/products/:id/submission')
  @HttpCode(HttpStatus.OK)
  @ApiSubmitVendorProduct()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async submitForReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    return this.service.submitForReview(id, user);
  }

  @Delete('vendor/products/:id/publication')
  @HttpCode(HttpStatus.OK)
  @ApiWithdrawVendorProduct()
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async withdrawFromSale(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthContext,
  ): Promise<AdminProductDetail> {
    return this.service.withdrawFromSale(id, user);
  }

  @Post('vendor/product-certifications/:id/renewal')
  @HttpCode(HttpStatus.CREATED)
  @ApiRenewVendorProductCertification()
  @ApiBody({ type: RenewProductCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async renewCertification(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenewProductCertificationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorProductCertification> {
    return this.service.renewCertification(id, dto, user);
  }

  @Post('vendor/product-certifications/:id/resubmission')
  @HttpCode(HttpStatus.OK)
  @ApiResubmitVendorProductCertificationRenewal()
  @ApiBody({ type: RenewProductCertificationDto })
  @ApiParam({ name: 'id', type: String, required: true, format: 'uuid' })
  async resubmitRenewal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenewProductCertificationDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorProductCertification> {
    return this.service.resubmitRenewal(id, dto, user);
  }

  @Get('vendor/product-certifications')
  @ApiGetVendorProductCertifications()
  @ApiQuery({ type: QueryVendorCertificationsDto })
  async listCertifications(
    @Query() query: QueryVendorCertificationsDto,
    @CurrentUser() user: AuthContext,
  ): Promise<VendorCertificationListResult> {
    return this.service.listCertifications(query, user);
  }
}
