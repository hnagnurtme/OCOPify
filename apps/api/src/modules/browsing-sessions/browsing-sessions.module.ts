import { Module } from '@nestjs/common';

import { BrowsingSessionCookieInterceptor } from './browsing-session-cookie.interceptor.js';
import { BrowsingSessionsPurgeService } from './browsing-sessions-purge.service.js';
import { BrowsingSessionsController } from './browsing-sessions.controller.js';
import { BrowsingSessionsRepository } from './browsing-sessions.repository.js';
import { BrowsingSessionsService } from './browsing-sessions.service.js';
import { BrowsingSubjectGuard } from './browsing-subject.guard.js';
import { BrowsingSubjectResolver } from './browsing-subject.resolver.js';

@Module({
  controllers: [BrowsingSessionsController],
  providers: [
    BrowsingSessionsRepository,
    BrowsingSessionsService,
    BrowsingSessionsPurgeService,
    BrowsingSessionCookieInterceptor,
    BrowsingSubjectResolver,
    BrowsingSubjectGuard,
  ],
  exports: [BrowsingSessionsService, BrowsingSubjectResolver, BrowsingSubjectGuard],
})
export class BrowsingSessionsModule {}
