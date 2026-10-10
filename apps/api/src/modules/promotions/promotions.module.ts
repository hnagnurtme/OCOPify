import { Module } from '@nestjs/common';

import { ProductsModule } from '@/modules/products/index.js';

import { AdminPromotionsController } from './admin-promotions.controller.js';
import { PromotionsController } from './promotions.controller.js';
import { PromotionsRepository } from './promotions.repository.js';
import { PromotionsService } from './promotions.service.js';

@Module({
  imports: [ProductsModule],
  controllers: [PromotionsController, AdminPromotionsController],
  providers: [PromotionsRepository, PromotionsService],
  exports: [PromotionsService],
})
export class PromotionsModule {}
