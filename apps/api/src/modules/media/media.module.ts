import { Module } from '@nestjs/common';

import { AdminMediaController } from './admin-media.controller.js';
import { MediaRepository } from './media.repository.js';
import { MediaService } from './media.service.js';
import { VendorMediaController } from './vendor-media.controller.js';
import { VendorMediaService } from './vendor-media.service.js';

@Module({
  controllers: [AdminMediaController, VendorMediaController],
  providers: [MediaRepository, MediaService, VendorMediaService],
  exports: [MediaService],
})
export class MediaModule {}
