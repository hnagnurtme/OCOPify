import { Module } from '@nestjs/common';

import { CoreModule } from './core/core.module.js';
import { StorageModule } from './integrations/storage/storage.module.js';
import { AuthModule } from './modules/auth/index.js';
import { BrowsingSessionsModule } from './modules/browsing-sessions/index.js';
import { CartModule } from './modules/cart/cart.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ContentModule } from './modules/contents/index.js';
import { HealthModule } from './modules/health/index.js';
import { MediaModule } from './modules/media/media.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { RecommendationsModule } from './modules/recommendations/index.js';
import { UserProfileModule } from './modules/user-profile/index.js';
import { VendorApplicationsModule } from './modules/vendor-applications/vendor-applications.module.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';

@Module({
  imports: [
    BrowsingSessionsModule,
    CoreModule,
    HealthModule,
    StorageModule,
    AuthModule,
    CartModule,
    CatalogModule,
    ContentModule,
    MediaModule,
    ProductsModule,
    PromotionsModule,
    RecommendationsModule,
    UserProfileModule,
    VendorApplicationsModule,
    VendorsModule,
  ],
})
export class AppModule {}
