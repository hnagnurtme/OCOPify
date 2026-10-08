import { Module } from '@nestjs/common';

import { AdminProductsController } from './admin-products.controller.js';
import { ProductCertificationService } from './product-certification.service.js';
import { ProductPublicationService } from './product-publication.service.js';
import { ProductsController } from './products.controller.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';

@Module({
  controllers: [ProductsController, AdminProductsController],
  providers: [
    ProductsRepository,
    ProductPublicationService,
    ProductCertificationService,
    ProductsService,
  ],
  exports: [ProductsService],
})
export class ProductsModule {}
