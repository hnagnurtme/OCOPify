import { Module } from '@nestjs/common';

import { BrowsingSessionsModule } from '@/modules/browsing-sessions/index.js';
import { ProductsModule } from '@/modules/products/index.js';

import { RecommendationsController } from './recommendations.controller.js';
import { RecommendationsRepository } from './recommendations.repository.js';
import { RecommendationsService } from './recommendations.service.js';

@Module({
  imports: [ProductsModule, BrowsingSessionsModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsRepository, RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
