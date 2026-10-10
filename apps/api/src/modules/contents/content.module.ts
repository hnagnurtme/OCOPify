import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';

import { AdminBannersController } from './admin-banners.controller.js';
import { AdminStoriesController } from './admin-stories.controller.js';
import { BannersController } from './banners.controller.js';
import { BannersRepository } from './banners.repository.js';
import { BannersService } from './banners.service.js';
import { StoriesController } from './stories.controller.js';
import { StoriesRepository } from './stories.repository.js';
import { StoriesService } from './stories.service.js';

@Module({
  imports: [MediaModule],
  controllers: [
    BannersController,
    AdminBannersController,
    StoriesController,
    AdminStoriesController,
  ],
  providers: [BannersRepository, BannersService, StoriesRepository, StoriesService],
  exports: [BannersService, StoriesService],
})
export class ContentModule {}
