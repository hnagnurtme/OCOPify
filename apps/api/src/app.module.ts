import { Module } from '@nestjs/common';

import { CoreModule } from './core/core.module.js';
import { StorageModule } from './integrations/storage/storage.module.js';
import { AdminFinanceModule } from './modules/admin-finance/index.js';
import { AdminInsightsModule } from './modules/admin-insights/index.js';
import { AiAssistantModule } from './modules/ai-assistant/index.js';
import { AuthModule } from './modules/auth/index.js';
import { BrowsingSessionsModule } from './modules/browsing-sessions/index.js';
import { CartModule } from './modules/cart/index.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ChatModule } from './modules/chat/index.js';
import { CheckoutModule } from './modules/checkout/index.js';
import { ContentModule } from './modules/contents/index.js';
import { DisputesModule } from './modules/disputes/index.js';
import { HealthModule } from './modules/health/index.js';
import { LogisticsModule } from './modules/logistics/index.js';
import { MediaModule } from './modules/media/media.module.js';
import { PaymentsModule } from './modules/payments/index.js';
import { ProductsModule } from './modules/products/products.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { RealtimeModule } from './modules/realtime/index.js';
import { RecommendationsModule } from './modules/recommendations/index.js';
import { UserProfileModule } from './modules/user-profile/index.js';
import { UsersModule } from './modules/users/index.js';
import { VendorApplicationsModule } from './modules/vendor-applications/vendor-applications.module.js';
import { VendorFinanceModule } from './modules/vendor-finance/index.js';
import { VendorInsightsModule } from './modules/vendor-insights/index.js';
import { VendorOrdersModule } from './modules/vendor-orders/index.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';

@Module({
  imports: [
    AiAssistantModule,
    BrowsingSessionsModule,
    CoreModule,
    HealthModule,
    StorageModule,
    AdminFinanceModule,
    AdminInsightsModule,
    AuthModule,
    CartModule,
    CatalogModule,
    ChatModule,
    CheckoutModule,
    ContentModule,
    DisputesModule,
    LogisticsModule,
    MediaModule,
    PaymentsModule,
    ProductsModule,
    PromotionsModule,
    RealtimeModule,
    RecommendationsModule,
    UserProfileModule,
    VendorApplicationsModule,
    VendorFinanceModule,
    VendorInsightsModule,
    VendorOrdersModule,
    VendorsModule,
    UsersModule,
  ],
})
export class AppModule {}
