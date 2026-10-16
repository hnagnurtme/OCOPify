import { Module } from '@nestjs/common';

import { BrowsingSessionsModule } from '@/modules/browsing-sessions/index.js';

import { CartController } from './cart.controller.js';
import { CartRepository } from './cart.repository.js';
import { CartService } from './cart.service.js';
import { UserAddressesController } from './user-addresses.controller.js';
import { UserAddressesService } from './user-addresses.service.js';

@Module({
  imports: [BrowsingSessionsModule],
  controllers: [CartController, UserAddressesController],
  providers: [CartRepository, CartService, UserAddressesService],
  exports: [CartService, UserAddressesService, CartRepository],
})
export class CartModule {}
