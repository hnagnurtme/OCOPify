import { Module } from '@nestjs/common';

import { MediaModule } from '@/modules/media/index.js';

import { AdminVendorCertificationsController } from './admin-vendor-certifications.controller.js';
import { AdminVendorSuspensionsController } from './admin-vendor-suspensions.controller.js';
import { AdminVendorsController } from './admin-vendors.controller.js';
import {
  SupportTicketsController,
  VendorSupportTicketsController,
} from './support-tickets.controller.js';
import { SupportTicketsRepository } from './support-tickets.repository.js';
import { SupportTicketsService } from './support-tickets.service.js';
import { VendorCertificationsController } from './vendor-certifications.controller.js';
import { VendorCertificationsRepository } from './vendor-certifications.repository.js';
import { VendorCertificationsService } from './vendor-certifications.service.js';
import { VendorProfileController } from './vendor-profile.controller.js';
import { VendorProfileRepository } from './vendor-profile.repository.js';
import { VendorProfileService } from './vendor-profile.service.js';
import { VendorSuspensionsRepository } from './vendor-suspensions.repository.js';
import { VendorSuspensionsService } from './vendor-suspensions.service.js';
import { VendorVouchersController } from './vendor-vouchers.controller.js';
import { VendorVouchersRepository } from './vendor-vouchers.repository.js';
import { VendorVouchersService } from './vendor-vouchers.service.js';
import { VendorsController } from './vendors.controller.js';
import { VendorsRepository } from './vendors.repository.js';
import { VendorsService } from './vendors.service.js';

/**
 * The convergence point of two lanes: `contract` owns the six files of the
 * platform-facing half, `vendor-ops` owns the self-serve surface added in wave
 * four (`docs/ai/00-orchestration.md` §6). `admin-operations` adds the shop
 * suspension (plan/09 §5) as files of its own.
 */
@Module({
  imports: [MediaModule],
  controllers: [
    VendorsController,
    AdminVendorsController,
    VendorVouchersController,
    VendorProfileController,
    VendorCertificationsController,
    AdminVendorCertificationsController,
    AdminVendorSuspensionsController,
    VendorSupportTicketsController,
    SupportTicketsController,
  ],
  providers: [
    VendorsRepository,
    VendorsService,
    VendorVouchersRepository,
    VendorVouchersService,
    VendorProfileRepository,
    VendorProfileService,
    VendorCertificationsRepository,
    VendorCertificationsService,
    SupportTicketsRepository,
    SupportTicketsService,
    VendorSuspensionsRepository,
    VendorSuspensionsService,
  ],
  exports: [VendorsService],
})
export class VendorsModule {}
