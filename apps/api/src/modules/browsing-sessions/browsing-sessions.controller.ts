import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { Public } from '@/common/index.js';

import { BrowsingSessionCookieInterceptor } from './browsing-session-cookie.interceptor.js';
import { VisitorCookie } from './browsing-session.decorator.js';
import {
  ApiCreateOrReuseBrowsingSession,
  ApiRevokeBrowsingSession,
} from './browsing-session.openapi.js';
import type { BrowsingSessionActionResult } from './browsing-session.types.js';
import { BrowsingSessionsService } from './browsing-sessions.service.js';
import { BrowsingSubjectGuard } from './browsing-subject.guard.js';
import type { BrowsingSessionMetadataDto } from './dto/browsing-session.response.dto.js';

@ApiTags('Browsing Sessions')
@Controller('browsing-sessions')
@UseGuards(BrowsingSubjectGuard)
export class BrowsingSessionsController {
  constructor(
    @Inject(BrowsingSessionsService)
    private readonly service: BrowsingSessionsService,
  ) {}

  @Post()
  @Public()
  @UseInterceptors(BrowsingSessionCookieInterceptor)
  @ApiCreateOrReuseBrowsingSession()
  async createOrReuse(
    @VisitorCookie() rawToken?: string,
  ): Promise<BrowsingSessionActionResult<BrowsingSessionMetadataDto>> {
    return this.service.resolveOrCreateSession(rawToken);
  }

  @Delete('current')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseInterceptors(BrowsingSessionCookieInterceptor)
  @ApiRevokeBrowsingSession()
  async revokeCurrent(
    @VisitorCookie() rawToken?: string,
  ): Promise<BrowsingSessionActionResult<void>> {
    return this.service.revokeCurrentSession(rawToken);
  }
}
