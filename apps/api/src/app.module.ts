import { Module } from '@nestjs/common';

import { CoreModule } from './core/core.module.js';
import { StorageModule } from './integrations/storage/storage.module.js';
import { AiAssistantModule } from './modules/ai-assistant/index.js';
import { AuthModule } from './modules/auth/index.js';
import { BrowsingSessionsModule } from './modules/browsing-sessions/index.js';
import { CartModule } from './modules/cart/index.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ChatModule } from './modules/chat/index.js';
import { CheckoutModule } from './modules/checkout/index.js';
import { ContentModule } from './modules/contents/index.js';
import { HealthModule } from './modules/health/index.js';
import { LogisticsModule } from './modules/logistics/index.js';
import { MediaModule } from './modules/media/media.module.js';
import { PaymentsModule } from './modules/payments/index.js';
import { ProductsModule } from './modules/products/products.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { RecommendationsModule } from './modules/recommendations/index.js';
import { UserProfileModule } from './modules/user-profile/index.js';
import { VendorApplicationsModule } from './modules/vendor-applications/vendor-applications.module.js';
import { VendorFinanceModule } from './modules/vendor-finance/index.js';
import { VendorOrdersModule } from './modules/vendor-orders/index.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';

@Module({
  imports: [
    AiAssistantModule,
    BrowsingSessionsModule,
    CoreModule,
    HealthModule,
    StorageModule,
    AuthModule,
    CartModule,
    CatalogModule,
    ChatModule,
    CheckoutModule,
    ContentModule,
    LogisticsModule,
    MediaModule,
    PaymentsModule,
    ProductsModule,
    PromotionsModule,
    RecommendationsModule,
    UserProfileModule,
    VendorApplicationsModule,
    VendorFinanceModule,
    VendorOrdersModule,
    VendorsModule,
  ],
})
export class AppModule {}
