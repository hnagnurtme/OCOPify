import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';
import { ProductsModule } from '@/modules/products/index.js';
import { PromotionsModule } from '@/modules/promotions/index.js';
import { VendorsModule } from '@/modules/vendors/index.js';

import { AdminBannersController } from './admin-banners.controller.js';
import { AdminHomeSectionsController } from './admin-home-sections.controller.js';
import { AdminStoriesController } from './admin-stories.controller.js';
import { BannersController } from './banners.controller.js';
import { BannersRepository } from './banners.repository.js';
import { BannersService } from './banners.service.js';
import { HomeSectionsController } from './home-sections.controller.js';
import { HomeSectionsRepository } from './home-sections.repository.js';
import { HomeSectionsService } from './home-sections.service.js';
import { StoriesController } from './stories.controller.js';
import { StoriesRepository } from './stories.repository.js';
import { StoriesService } from './stories.service.js';

@Module({
  imports: [MediaModule, ProductsModule, PromotionsModule, VendorsModule],
  controllers: [
    BannersController,
    AdminBannersController,
    StoriesController,
    AdminStoriesController,
    HomeSectionsController,
    AdminHomeSectionsController,
  ],
  providers: [
    BannersRepository,
    BannersService,
    StoriesRepository,
    StoriesService,
    HomeSectionsRepository,
    HomeSectionsService,
  ],
  exports: [BannersService, StoriesService],
})
export class ContentModule {}
