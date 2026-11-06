import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';

import { AdminProductImagesController } from './admin-product-images.controller.js';
import { AdminProductImagesService } from './admin-product-images.service.js';
import { AdminProductsController } from './admin-products.controller.js';
import { AdminReviewsController } from './admin-reviews.controller.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { ApplicationProductSeeder } from './application-product.seeder.js';
import { ProductCertificationService } from './product-certification.service.js';
import { ProductImagesRepository } from './product-images.repository.js';
import { ProductPublicationService } from './product-publication.service.js';
import { ProductsPublicRepository } from './products-public.repository.js';
import { ProductsController } from './products.controller.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';
import { ReviewsRepository } from './reviews.repository.js';
import { ReviewsService } from './reviews.service.js';
import { VendorProductImagesService } from './vendor-product-images.service.js';
import { VendorProductsController } from './vendor-products.controller.js';
import { VendorProductsService } from './vendor-products.service.js';
import { VendorReviewsController } from './vendor-reviews.controller.js';
import { VendorReviewsService } from './vendor-reviews.service.js';

@Module({
  imports: [MediaModule],
  controllers: [
    ProductsController,
    AdminProductsController,
    AdminProductImagesController,
    AdminReviewsController,
    VendorProductsController,
    VendorReviewsController,
  ],
  providers: [
    ProductsRepository,
    ProductImagesRepository,
    ProductsPublicRepository,
    ProductPublicationService,
    ProductCertificationService,
    ProductsService,
    ReviewsRepository,
    ReviewsService,
    VendorProductsService,
    VendorProductImagesService,
    AdminProductImagesService,
    VendorReviewsService,
    AdminReviewsService,
    ApplicationProductSeeder,
  ],
  exports: [ProductsService, ReviewsService, ApplicationProductSeeder],
})
export class ProductsModule {}
