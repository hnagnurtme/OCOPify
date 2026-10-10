import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';

import { AdminVendorsController } from './admin-vendors.controller.js';
import { VendorsController } from './vendors.controller.js';
import { VendorsRepository } from './vendors.repository.js';
import { VendorsService } from './vendors.service.js';

@Module({
  imports: [MediaModule],
  controllers: [VendorsController, AdminVendorsController],
  providers: [VendorsRepository, VendorsService],
  exports: [VendorsService],
})
export class VendorsModule {}
