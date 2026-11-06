import { Module } from '@nestjs/common';

import { ProductsModule } from '@/modules/products/index.js';

import { AdminPlatformVoucherBudgetsController } from './admin-platform-voucher-budgets.controller.js';
import { AdminPlatformVouchersController } from './admin-platform-vouchers.controller.js';
import { AdminPromotionsController } from './admin-promotions.controller.js';
import { PlatformVouchersRepository } from './platform-vouchers.repository.js';
import { PlatformVouchersService } from './platform-vouchers.service.js';
import { PromotionsController } from './promotions.controller.js';
import { PromotionsRepository } from './promotions.repository.js';
import { PromotionsService } from './promotions.service.js';

@Module({
  imports: [ProductsModule],
  controllers: [
    PromotionsController,
    AdminPromotionsController,
    AdminPlatformVouchersController,
    AdminPlatformVoucherBudgetsController,
  ],
  providers: [
    PromotionsRepository,
    PromotionsService,
    PlatformVouchersRepository,
    PlatformVouchersService,
  ],
  exports: [PromotionsService],
})
export class PromotionsModule {}
