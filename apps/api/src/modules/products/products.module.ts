import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';

import { AdminProductsController } from './admin-products.controller.js';
import { AdminReviewsController } from './admin-reviews.controller.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { ProductCertificationService } from './product-certification.service.js';
import { ProductPublicationService } from './product-publication.service.js';
import { ProductsPublicRepository } from './products-public.repository.js';
import { ProductsController } from './products.controller.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';
import { ReviewsRepository } from './reviews.repository.js';
import { ReviewsService } from './reviews.service.js';
import { VendorProductsController } from './vendor-products.controller.js';
import { VendorProductsService } from './vendor-products.service.js';
import { VendorReviewsController } from './vendor-reviews.controller.js';
import { VendorReviewsService } from './vendor-reviews.service.js';

@Module({
  imports: [MediaModule],
  controllers: [
    ProductsController,
    AdminProductsController,
    AdminReviewsController,
    VendorProductsController,
    VendorReviewsController,
  ],
  providers: [
    ProductsRepository,
    ProductsPublicRepository,
    ProductPublicationService,
    ProductCertificationService,
    ProductsService,
    ReviewsRepository,
    ReviewsService,
    VendorProductsService,
    VendorReviewsService,
    AdminReviewsService,
  ],
  exports: [ProductsService, ReviewsService],
})
export class ProductsModule {}
